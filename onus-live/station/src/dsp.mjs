// Pure sound maths, ported from the Windows deck (mixer.ts, mic.ts). 20 ms frames, 48 kHz stereo, Int16 interleaved.
export const RATE = 48000;
export const FRAME_MS = 20;
export const FRAME_SAMPLES = 960;
export const FRAME_LEN = 1920; // Int16 values in one frame
export const FRAME_BYTES = 3840;

/** Equal power crossfade gains for progress t in 0..1. */
export function xfadeGains(t) {
  const x = Math.min(1, Math.max(0, t));
  return { out: x === 1 ? 0 : Math.cos(x * Math.PI / 2), inn: Math.sin(x * Math.PI / 2) };
}
const CEIL = Math.pow(10, -1 / 20); // -1 dBFS
const KNEE = CEIL * 0.8, ROOM = CEIL - KNEE;
/** Soft limiter: leaves quiet sound alone, rounds loud peaks off below -1 dBFS. */
export function softLimit(x) {
  const a = x < 0 ? -x : x;
  if (a <= KNEE) return x;
  const y = KNEE + ROOM * Math.tanh((a - KNEE) / ROOM);
  return x < 0 ? -y : y;
}
export const toDb = (v) => (v <= 1e-6 ? -120 : 20 * Math.log10(v));
export const dbToGain = (db) => (db <= -120 ? 0 : Math.pow(10, db / 20));

/** { rms, peak } in dBFS over both channels, plus the raw mean square (for longer windows). */
export function measure(frame) {
  let s = 0, p = 0;
  for (let i = 0; i < frame.length; i++) { const a = frame[i] / 32768; s += a * a; const b = a < 0 ? -a : a; if (b > p) p = b; }
  const ms = s / frame.length;
  return { rms: toDb(Math.sqrt(ms)), peak: toDb(p), ms };
}
/** acc += buf * gain, gain moving straight from g0 to g1 over the frame, so gain changes never step. */
export function addRamp(acc, buf, g0, g1) {
  if (g0 === 0 && g1 === 0) return;
  const k = 1 / 32768;
  if (g0 === g1) { const g = g0 * k; for (let i = 0; i < acc.length; i++) acc[i] += buf[i] * g; return; }
  const n = acc.length / 2, d = (g1 - g0) / n;
  for (let i = 0, g = g0; i < n; i++) { g += d; const q = g * k; acc[2 * i] += buf[2 * i] * q; acc[2 * i + 1] += buf[2 * i + 1] * q; }
}
/** Float bus to Int16 through the limiter. */
export function finish(acc, out = new Int16Array(acc.length)) {
  for (let i = 0; i < acc.length; i++) out[i] = Math.round(softLimit(acc[i]) * 32767);
  return out;
}
/** Fade part of a frame in place: samples from..to go from gain a to gain b. */
export function rampSpan(frame, from, to, a, b) {
  const n = Math.max(1, to - from);
  for (let i = from; i < to; i++) { const g = a + (b - a) * ((i - from + 1) / n); frame[2 * i] = Math.round(frame[2 * i] * g); frame[2 * i + 1] = Math.round(frame[2 * i + 1] * g); }
}

/** Gain follower in dB: down in about attackMs, back up in about releaseMs. */
export class Ducker {
  db = 0; depth = 12;
  constructor(attackMs = 150, releaseMs = 600) { this.attackMs = attackMs; this.releaseMs = releaseMs; }
  step(targetDb) {
    const t = Math.max(-60, Math.min(0, targetDb));
    if (this.db > t) { this.depth = Math.max(6, Math.min(60, Math.abs(t))); this.db = Math.max(t, this.db - this.depth * FRAME_MS / Math.max(FRAME_MS, this.attackMs)); }
    else if (this.db < t) this.db = Math.min(t, this.db + this.depth * FRAME_MS / Math.max(FRAME_MS, this.releaseMs));
    return this.db <= -60 ? 0 : dbToGain(this.db);
  }
}

export const MIC_DEFAULTS = { gainDb: 0, gateDb: -50, duckDb: -12, attackMs: 150, releaseMs: 600, fadeInMs: 200, fadeOutMs: 400 };
/** Mic gain, noise gate and open and close fades. The waiting buffer lives in AudioIn. */
export class MicBus {
  open = false; fader = 0; gate = 0; last = 0; level = -120;
  constructor(s = {}) { this.s = { ...MIC_DEFAULTS, ...s }; }
  /** raw frame (or null) in, processed frame out, or null when nothing can be heard. */
  process(raw) {
    this.level = raw ? measure(raw).peak : -120;
    const len = Math.max(1, (this.open ? this.s.fadeInMs : this.s.fadeOutMs) / FRAME_MS);
    this.fader = this.open ? Math.min(1, this.fader + 1 / len) : Math.max(0, this.fader - 1 / len);
    this.gate = this.level >= this.s.gateDb ? Math.min(1, this.gate + 0.5) : Math.max(0, this.gate - 0.1);
    const g0 = this.last, g1 = dbToGain(this.s.gainDb) * this.fader * this.gate; this.last = g1;
    if (!raw || (g0 === 0 && g1 === 0)) return null;
    const acc = new Float32Array(raw.length); addRamp(acc, raw, g0, g1);
    return finish(acc);
  }
  /** Shut now, this frame (talkback must never leak into the program). */
  cut() { this.fader = 0; this.gate = 0; this.last = 0; }
  audible() { return this.open || this.fader > 0; }
}
