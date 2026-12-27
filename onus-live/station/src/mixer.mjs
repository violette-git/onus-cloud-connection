// The mixing desk. render(t) makes the 20 ms that goes on the air at wall time t.
// Two sides: the near side (what the guest and the mic do now) fills the delay line, the far side (delayMs later) is the program.
import { FRAME_LEN, FRAME_MS, FRAME_SAMPLES, addRamp, finish, measure, rampSpan, xfadeGains, Ducker, MicBus, dbToGain, toDb } from './dsp.mjs';
import { Decoder } from './songs.mjs';

const EMPTY = Object.freeze({ g: null, m: null, duck: 1, hold: false });
const GAP = 10;          // 200 ms with no guest sound counts as a hole worth covering
const LOOK = 25;         // look 0.5 s ahead in the delay line, so songs are up before the hole
const CLEAN = 50;        // 1 s of good sound ahead before the guest comes back up

export class Mixer {
  constructor({ delayMs = 10000, songs, leadMs = 0, mic = {}, dumpClip = null, ffmpeg = 'ffmpeg', log = () => {}, onEvent = () => {} }) {
    Object.assign(this, { delayMs, songs, leadMs, dumpClip, ffmpeg, log, onEvent });
    this.size = Math.max(0, Math.round(delayMs / FRAME_MS)); this.line = new Array(this.size).fill(EMPTY); this.head = 0;
    this.mic = new MicBus(mic); this.micMode = 'talkover'; this.hold = null; this.breakAt = null; this.talkback = false; this.talkGain = 0;
    this.duckNear = new Ducker(this.mic.s.attackMs, this.mic.s.releaseMs); this.nearGain = 1;
    this.queue = [];                 // { at, to, fadeMs, id } air moves waiting for their moment
    this.target = 'songs'; this.forced = false; this.x = 0; this.fadeMs = 800; this.cover = false; this.missRun = 0;
    this.duckFar = 1; this.holdGain = 1; this.rawBreak = false; this.clip = null; this.clipGain = 0;
    this.guestIn = () => null; this.micIn = () => null; // the station plugs these in
    this.monitors = new Set();       // { write(frame), live(): bool, gain }
    this.levels = { program: -120, program_rms: -120, mic: -120, songs: -120 }; this.air = 'songs'; this.micAir = false; this.rebuildUntil = 0;
  }
  at(i) { return this.line[(this.head + i) % this.size] || EMPTY; }

  /** Queue an air move for wall time `at` (now or past = next frame). A queued move with a later time stays queued. */
  airAt(at, to, fadeMs, id) { this.queue.push({ at, to, fadeMs, id }); this.queue.sort((a, b) => a.at - b.at); }
  /** This show's guest off the air now, whatever was planned. Another show already waiting in the line is left alone. */
  cutToSongs(fadeMs, id) {
    this.queue = this.queue.filter((q) => q.id !== id);
    if (this.target === 'guest' && this.targetId === id) this.target = 'songs';
    this.fadeMs = Math.max(FRAME_MS, fadeMs); this.cover = false;
    const keep = Math.ceil(this.fadeMs / FRAME_MS); // guest sound past the fade is thrown away, the owner's mic stays
    for (let i = keep; i < this.size; i++) { const f = this.at(i); if (f.g && f.id === id) this.line[(this.head + i) % this.size] = { ...f, g: null }; }
  }
  /** Throw away everything waiting. Listeners hear a clip or the songs while the delay fills again. */
  dump(t) {
    this.tail = this.size ? this.at(0) : null; this.tailGain = xfadeGains(this.x); // last 20 ms, faded to nothing
    this.line.fill(EMPTY); this.x = 0; this.cover = true; this.dumped = true; this.rebuildUntil = t + this.delayMs;
    if (this.dumpClip) { this.clip?.kill(); this.clip = new Decoder(this.ffmpeg, this.dumpClip); }
  }

  micOpen(mode) {
    if (mode) this.micMode = mode; this.mic.open = true;
    if (this.micMode === 'cutin') this.hold = 'cutin';
    else if (this.micMode === 'break') this.hold = 'break-wait';
    else this.hold = null;
  }
  micClose() { this.mic.open = false; this.hold = null; }
  setTalkback(on) { this.talkback = !!on; }

  render(t) {
    // ---- near side
    const g = this.guestIn(t), raw = this.micIn(t); let m = null;
    if (this.talkback) { this.mic.process(null); this.mic.cut(); } else m = this.mic.process(raw);
    this.levels.mic = raw ? measure(raw).peak : -120;
    const heard = this.mic.open && !this.talkback;
    if (this.hold === 'break-wait') { // the song that plays when this moment reaches the air finishes first; with a guest on it holds at once
      const airT = t + this.delayMs + this.leadMs, it = this.songs.itemAt(airT);
      if (this.nearGuest || !it) this.hold = 'break'; else if (this.breakEnd == null) this.breakEnd = it.ends_ms;
      if (this.breakEnd != null && airT >= this.breakEnd - 1) this.hold = 'break';
    }
    if (this.hold !== 'break-wait') this.breakEnd = null;
    const holding = this.hold === 'break' || this.hold === 'cutin';
    this.duckNear.releaseMs = holding || this.duckNear.db < -59 ? this.mic.s.fadeInMs : this.mic.s.releaseMs; this.duckNear.attackMs = holding ? this.mic.s.fadeOutMs : this.mic.s.attackMs;
    const near = this.duckNear.step(holding ? -60 : heard ? this.mic.s.duckDb : 0);
    const frame = g || m || near !== 1 ? { g: g || null, id: this.guestId, m, duck: near } : EMPTY;

    // ---- the delay line
    let f = frame;
    if (this.size) { f = this.line[this.head]; this.line[this.head] = frame; this.head = (this.head + 1) % this.size; }

    // ---- far side
    while (this.queue.length && this.queue[0].at <= t + 1) { const q = this.queue.shift(); this.target = q.to; if (q.to === 'guest') this.targetId = q.id; this.fadeMs = Math.max(FRAME_MS, q.fadeMs); }
    this.missRun = f.g ? 0 : this.missRun + 1; this.coverCheck();
    const want = this.target === 'guest' && !this.cover && !this.forced ? 1 : 0;
    const x0 = this.x, step = FRAME_MS / (this.cover && !want ? 300 : this.forced && !want ? 500 : this.fadeMs);
    this.x = want > x0 ? Math.min(1, x0 + step) : Math.max(0, x0 - step);
    const a = xfadeGains(x0), b = xfadeGains(this.x);
    const song = this.songs.pull(t + this.leadMs); this.levels.songs = measure(song).rms;
    const d0 = this.duckFar, d1 = this.duckFar = f.duck;
    const acc = new Float32Array(FRAME_LEN);
    const c0 = this.clipGain, c1 = this.clipGain = this.clip ? 1 : Math.max(0, c0 - FRAME_MS / 400);
    let s0 = a.out, s1 = b.out; if (this.dumped) { s0 = this.tailGain.out; this.dumped = false; }
    addRamp(acc, song, s0 * d0 * (1 - c0), s1 * d1 * (1 - c1));
    if (f.g) addRamp(acc, f.g, a.inn * d0, b.inn * d1);
    if (f.m) addRamp(acc, f.m, 1, 1);
    if (this.tail) { if (this.tail.g) addRamp(acc, this.tail.g, this.tailGain.inn * d0, 0); if (this.tail.m) addRamp(acc, this.tail.m, 1, 0); this.tail = null; }
    if (this.clip) { const c = new Int16Array(FRAME_LEN), n = this.clip.take(FRAME_SAMPLES, c, 0); if (n) addRamp(acc, c, 1, 1); if (this.clip.ended && !this.clip.samples) { this.clip.kill(); this.clip = null; } }
    const out = finish(acc);
    const lv = measure(out); this.levels.program = lv.peak; this.levels.program_rms = lv.rms;
    this.sayAir(t, f, d1);
    this.near = { raw, m, song, near };
    this.renderMonitors(raw, m, song);
    return out;
  }

  /** Listeners hear the song list whenever the guest's own sound is missing, before any rule has to notice. */
  coverCheck() {
    if (this.target !== 'guest') { this.cover = false; return; }
    const look = Math.min(LOOK, Math.max(0, this.size - GAP));
    if (!this.cover) {
      let miss = 0; for (let i = look; i < look + GAP && i < this.size; i++) if (!this.at(i).g) miss++;
      if ((this.size >= GAP && miss === GAP) || this.missRun >= GAP) { this.cover = true; this.said = this.x > 0; if (this.said) this.onEvent({ type: 'cover', on: true }); } // before they are up it is only their first second on its way
    } else if (this.missRun === 0) {
      let miss = 0; const n = Math.min(CLEAN, this.size); for (let i = 0; i < n; i++) if (!this.at(i).g) miss++;
      if (miss <= 2) { this.cover = false; this.fadeMs = Math.min(this.fadeMs, 1500); if (this.said) this.onEvent({ type: 'cover', on: false }); }
    }
  }
  /** Say what is on the air, whenever that changes. */
  sayAir(t, f, duck) {
    const micNow = !!f.m; if (micNow) this.micSeen = t;
    const mic = micNow || (this.micSeen != null && t - this.micSeen < 1500);
    const air = this.x > 0.5 ? 'guest' : duck < 0.01 ? (mic ? 'mic' : 'hold') : 'songs';
    if (air !== this.air || mic !== this.micAir) { this.air = air; this.micAir = mic; this.onEvent({ type: 'air', air, mic, t }); }
  }
  /** What each guest hears: the songs unless they are on, the owner's mic, talkback. Never themselves. */
  renderMonitors(raw, m, song) {
    const tk0 = this.talkGain, tk1 = this.talkGain = this.talkback ? Math.min(1, tk0 + 0.5) : Math.max(0, tk0 - 0.5);
    for (const mon of this.monitors) {
      const g0 = mon.gain ?? 1, goal = mon.live() ? 0 : 1; const g1 = mon.gain = goal > g0 ? Math.min(1, g0 + FRAME_MS / 1500) : Math.max(0, g0 - FRAME_MS / 2500);
      const duck0 = mon.duck ?? 1, duck1 = mon.duck = Math.max(0.2, Math.min(1, duck0 + ((this.talkback || m ? 0.2 : 1) > duck0 ? 0.05 : -0.1)));
      const acc = new Float32Array(FRAME_LEN); addRamp(acc, song, g0 * duck0, g1 * duck1);
      if (m) addRamp(acc, m, 1, 1);
      if (raw && (tk0 || tk1)) addRamp(acc, raw, tk0, tk1);
      mon.write(finish(acc));
    }
  }
  /** Is there guest or mic sound anywhere in the line? */
  busy() { if (this.x > 0 || this.queue.length || this.target === 'guest' || this.mic.audible() || this.clip) return true; for (const f of this.line) if (f !== EMPTY) return true; return false; }
  /** How full the delay is, 0..1: the share of the line holding sound since the last dump or start. */
  fill() { if (!this.size) return 1; let n = 0; for (let i = this.size - 1; i >= 0 && (this.at(i).g || this.at(i).m); i--) n++; return n / this.size; }
  reset() { this.line.fill(EMPTY); this.queue = []; this.target = 'songs'; this.x = 0; this.cover = false; this.clip?.kill(); this.clip = null; this.air = 'songs'; this.micAir = false; this.micSeen = null; }
}
export { toDb, dbToGain, rampSpan };
