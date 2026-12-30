// The station: shows, sockets, the 20 ms loop and the stream. createStation(config) returns { start, stop, ... }.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { FRAME_MS } from './dsp.mjs';
import { AudioIn } from './audioin.mjs';
import { Feed } from './feed.mjs';
import { SongPlayer, fileSchedule } from './songs.mjs';
import { Mixer } from './mixer.mjs';
import { Monitor } from './monitor.mjs';
import { HlsOut, writeAtomic } from './hls.mjs';
import { FolderSink, S3Sink, WorkerSink, typeFor, cacheFor } from './sink.mjs';
import { Recorder } from './recorder.mjs';
import { NowOut } from './now.mjs';
import { Keys, FailGate, Bucket, sameSecret } from './keys.mjs';
import { unpack, T } from './proto.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
function loadRules(file) {
  const c = [file, path.join(here, '../rules/showclock.cjs'), path.join(here, '../../../public/deck-files/showclock.js'), path.join(here, '../../clickable/showclock.js')].filter(Boolean).find((f) => fs.existsSync(f));
  if (!c) throw new Error('The show rules (showclock) are missing. Copy public/deck-files/showclock.js to station/rules/showclock.cjs.');
  const m = { exports: {} }; new Function('module', fs.readFileSync(c, 'utf8'))(m); return m.exports; // a plain page script, whatever kind of package it lies in
}
export const DEFAULTS = {
  port: 8080, host: '0.0.0.0', dataDir: './station-data', ffmpeg: 'ffmpeg', opusDecoder: 'libopus', rules: null,
  schedule: null, scheduleFile: null, fallbackFile: null, dumpClip: null, channel: null,
  delaySec: 10, jitterMs: 1500, ownerJitterMs: 300, leadMs: 12000, mic: {},
  segSeconds: 4, bitrate: '192k', monitorBitrate: '96k', windowSegments: 8, preRollSec: 30, tailSec: 30, always: false,
  adminToken: null, origins: [], allowNoOrigin: false, trustProxy: false, feedProtocols: undefined, keyTtlMs: 60000, maxFails: 10, serveFiles: true, showDefaults: {},
  sink: { kind: 'folder' },
};
const OPEN = 1;

export async function createStation(config = {}) {
  const cfg = { ...DEFAULTS, ...config }; const Clock = loadRules(cfg.rules);
  const logs = []; const logTo = cfg.log || ((l, m) => console.log(`${new Date().toISOString()} ${l} ${m}`));
  const log = (level, text) => { logs.push({ at: Date.now(), level, text }); if (logs.length > 200) logs.shift(); logTo(level, text); if (level === 'error') toDesk({ t: 'notice', level, text }); };
  const streamDir = path.join(cfg.dataDir, 'stream'), recDir = path.join(cfg.dataDir, 'recordings'), showsFile = path.join(cfg.dataDir, 'shows.json');
  fs.mkdirSync(streamDir, { recursive: true });
  const J = cfg.jitterMs, D = Math.round(cfg.delaySec * 1000 / FRAME_MS) * FRAME_MS, LEAD = cfg.leadMs;
  const SHIFT = J + D + LEAD; // from the guest speaking to a listener hearing it. The show's rules run on the listener's clock.
  const schedule = cfg.schedule || (cfg.scheduleFile ? fileSchedule(cfg.scheduleFile) : () => []);
  const songs = new SongPlayer({ schedule, ffmpeg: cfg.ffmpeg, fallbackFile: cfg.fallbackFile, log });
  const mixer = new Mixer({ delayMs: D, songs, leadMs: LEAD, mic: cfg.mic, dumpClip: cfg.dumpClip, ffmpeg: cfg.ffmpeg, log, onEvent: (e) => { if (e.type === 'cover') toDesk({ t: 'notice', level: e.on ? 'warn' : 'info', text: e.on ? 'No sound from the guest. The song list is covering.' : 'The guest\'s sound is back.' }); } });
  const sink = cfg.sink.kind === 's3' ? new S3Sink({ ...cfg.sink, log }) : cfg.sink.kind === 'worker' ? new WorkerSink({ ...cfg.sink, log }) : new FolderSink();
  const hls = new HlsOut({ dir: streamDir, sink, ffmpeg: cfg.ffmpeg, segSeconds: cfg.segSeconds, bitrate: cfg.bitrate, window: cfg.windowSegments, log, onEvent: (e) => { if (e.type === 'encoder' && e.up && hls.on && tail == null && !now.onStream) { now.onStream = true; now.beat(); } } });
  const rec = new Recorder({ dir: recDir, ffmpeg: cfg.ffmpeg, log, sink });
  const now = new NowOut({ dir: streamDir, sink, leadMs: LEAD, segSeconds: cfg.segSeconds, channel: cfg.channel, log });
  const keys = new Keys({ ttlMs: cfg.keyTtlMs }), gate = new FailGate({ max: cfg.maxFails });

  const runs = new Map();   // show id -> { s, guest: conn|null, ins: [AudioIn], cap, drainTill }
  const desks = new Set();  // owner connections
  const conns = new Set();
  const laters = [];        // { at, show, what, fn } things to do when a certain frame goes on the air
  let mic = null, listeners = null, tail = null, stopping = false, loopOn = false, loopT = 0, loopAt = 0, lagMs = 0, idleSince = null, airKey = '', nowItem = null, timers = [];

  const send = (c, o) => { if (c && c.ws.readyState === OPEN && c.ws.bufferedAmount < 2e6) c.ws.send(JSON.stringify(o)); };
  function toDesk(o) { for (const c of desks) send(c, o); }
  const later = (at, show, what, fn) => { laters.push({ at, show, what, fn }); laters.sort((a, b) => a.at - b.at); };
  const forget = (show, what) => { for (let i = laters.length - 1; i >= 0; i--) if (laters[i].show === show && (!what || laters[i].what === what)) laters.splice(i, 1); };

  // ---------------------------------------------------------------- shows
  function save() { try { writeAtomic(showsFile, JSON.stringify([...runs.values()].map((r) => r.s))); } catch (e) { log('error', 'shows.json: ' + e.message); } }
  function addShow(o) {
    if (!o.guest || !Number.isFinite(o.startAt)) throw new Error('A show needs a guest and a start time.');
    const minutes = Number(o.minutes ?? 90); if (!(minutes > 0 && minutes <= 720)) throw new Error('A show can be up to 12 hours.');
    const id = String(o.id || randomBytes(6).toString('hex')); if (!/^[\w-]{1,64}$/.test(id) || id === '*') throw new Error('That show id cannot be used.');
    const old = runs.get(id); if (old && old.s.phase !== 'over' && old.s.phase !== 'booked') throw new Error('That show has already begun.');
    if (old && old.s.phase === 'over' && old.s.bookedAt === o.startAt) throw Object.assign(new Error('This show is over.'), { code: 409 }); // stopped or finished: only a new time opens it again
    const end = o.startAt + minutes * 60000;
    for (const r of runs.values()) if (r.s.id !== id && r.s.phase !== 'over' && o.startAt < Clock.endsAt(r.s) && end > r.s.startAt) throw new Error('Another show is booked at that time.');
    const s = Clock.make({ ...cfg.showDefaults, ...o, id, minutes, delaySec: cfg.delaySec, bookedAt: o.startAt });
    runs.set(id, { s, guest: null, ins: [], cap: false, drainTill: 0, feed: old?.feed || null }); step(runs.get(id), { type: 'tick' }); save(); return runs.get(id).s; // a show added late opens its door at once
  }
  /** One event into the rules, and what they say to do about it. */
  function step(r, ev) {
    const t = Date.now(), was = r.s.phase, held = r.s.holding, res = Clock.step(r.s, ev, t + SHIFT); r.s = res.show;
    let refused = null;
    for (const f of res.fx) {
      if (f.do === 'notice') { logTo('show', f.text); toDesk({ t: 'notice', level: f.level, text: f.text, show: r.s.id }); }
      else if (f.do === 'refuse') refused = f.text;
      else if (f.do === 'warn') { send(r.guest, { t: 'warn', minutes: f.minutes }); toDesk({ t: 'warn', minutes: f.minutes, show: r.s.id }); }
      else if (f.do === 'air' && f.to === 'guest') {
        if (was !== 'live') { r.cap = true; for (const i of r.ins) i.from = i.maxSeq + 1; mixer.airAt(t + J + D, 'guest', f.fadeMs, r.s.id); } // nothing said before this moment can reach the air
        else mixer.airAt(held === 'silent' ? Math.max(t, t + D - 1200) : t + J + D, 'guest', f.fadeMs, r.s.id);
      } else if (f.do === 'air') {
        if (ev.type === 'stop') cutGuest(r, f.fadeMs);
        else if (r.s.holding === 'dropped') mixer.airAt(Math.max(t, r.s.lostAt - SHIFT + J + D - 300), 'songs', f.fadeMs, r.s.id);
        else if (r.s.holding === 'silent') mixer.airAt(Math.max(t, r.s.quietAt - SHIFT - 1000 + D), 'songs', f.fadeMs, r.s.id);
        else mixer.airAt(r.s.why === 'time' ? Math.min(t + J + D, Clock.endsAt(r.s) - LEAD - f.fadeMs) : t + J + D, 'songs', f.fadeMs, r.s.id); // out of time: gone from the air on the very end, not a tick later
      } else if (f.do === 'start_recording') later(t + J + D, r.s.id, 'rec', (T0) => { rec.start(r.s, T0); if (nowItem) rec.note(nowItem, T0); });
      else if (f.do === 'finish_recording') {
        const end = () => { if (rec.cur && rec.cur.show.id === r.s.id) rec.finish(); };
        if (r.s.why === 'stopped') forget(r.s.id);
        if (r.s.startedAt) later(r.s.why === 'stopped' ? t + 1000 : t + J + D, r.s.id, 'end', end);
      } else if (f.do === 'dump') dump();
      else if (f.do === 'withdraw_key') {
        keys.withdraw({ show: r.s.id }); r.drainTill = t + J; const fd = r.feed; r.feed = null; if (fd) { fd.in?.close(); fd.in = null; fd.stop(); } const g = r.guest; r.guest = null;
        if (g) { send(g, { t: 'bye', why: r.s.why }); drop(g, 4001, 'show over'); }
      }
    }
    if (res.fx.length || r.s.phase !== was) save();
    return refused;
  }
  Object.defineProperty(mixer, 'nearGuest', { get: () => !!liveRun() });
  /** The guest's sound comes from their own streaming app and not from their page. url null: back to the page. The page stays open for the clock, the talkback and the messages. */
  function setFeed(id, url) {
    const no = (m) => { throw Object.assign(new Error(m), { code: 409 }); }, r = runs.get(id); if (!r) no('There is no such show.'); if (r.s.phase === 'over') no('This show is over.');
    if (url && !/^[a-z]+:\/\/\S+$/.test(url)) throw new Error('That is not an address.'); if ((r.feed?.url || null) === (url || null)) return;
    const old = r.feed; r.feed = null; if (old) { old.in?.close(); old.in = null; old.stop(); } const g = r.guest; if (g?.in) { g.in.close(); g.in = null; } if (r.s.connected) step(r, { type: 'leave' });
    if (!url) { if (g) { g.joined = false; send(g, { t: 'source', source: 'page' }); } return; }
    let next = 0; const f = r.feed = new Feed({ url, ffmpeg: cfg.ffmpeg, log, ...(cfg.feedProtocols ? { protocols: cfg.feedProtocols } : {}),
      onFrame: (seq, pcm) => {
        if (r.feed !== f || r.s.phase === 'over') return;
        if (!f.in) { if (Date.now() < next) return; next = Date.now() + 1000; if (step(r, { type: 'join' })) return; f.in = new AudioIn({ codec: 'pcm', jitterMs: J, log }); if (r.cap) f.in.from = 0; r.ins.push(f.in); }
        f.in.push(seq, pcm);
      },
      onDown: () => { if (r.feed !== f) return; f.in?.close(); f.in = null; if (r.s.phase !== 'over' && r.s.connected) step(r, { type: 'leave' }); } });
    if (g) send(g, { t: 'source', source: 'app' });
  }
  const inOf = (r) => (r.feed ? r.feed.in : r.guest?.in);
  function cutGuest(r, fadeMs) { r.cap = false; for (const i of r.ins) i.kill(); r.ins = []; mixer.cutToSongs(fadeMs, r.s.id); }
  function dump() {
    mixer.dump(loopT || Date.now());
    for (const r of runs.values()) if (r.cap) for (const i of r.ins) i.from = Math.max(i.from || 0, i.maxSeq + 1); // also what is still in the waiting buffer
    if (mic?.in) mic.in.from = mic.in.maxSeq + 1;
  }
  const liveRun = () => { for (const r of runs.values()) if (r.cap) return r; return null; };

  const SILENT = new Int16Array(1920); let cue = null; // the guest as they sound right now, for the owner's headphones only
  mixer.guestIn = (t) => {
    let out = null; cue = null;
    for (const r of runs.values()) {
      for (const i of r.ins) { const f = i.pull(); if (f && !cue) cue = f.pcm; if (f && r.cap && f.seq >= (i.from ?? Infinity) && !out) { out = f.pcm; mixer.guestId = r.s.id; } }
      if (r.ins.length && r.ins[0].finished) { r.ins[0].kill(); r.ins.shift(); }
      if (r.cap && r.s.phase === 'over' && t > r.drainTill) { r.cap = false; for (const i of r.ins) i.kill(); r.ins = []; }
    }
    return out;
  };
  mixer.micIn = () => {
    let out = null;
    for (const c of desks) { if (!c.in) continue; const f = c.in.pull(); if (c === mic && f && f.seq >= (c.in.from || 0)) out = f.pcm; const s = c.in.playSeq ?? -1, n = Date.now(); while (c.ops.length && (s >= c.ops[0].seq || n >= c.ops[0].till)) c.ops.shift().fn(); }
    return out;
  };
  /** Mic and talkback changes happen at the right word: when the sound sent after the press comes out of the waiting buffer. */
  function atWord(c, guardMs, fn) {
    if (!c.in || Date.now() - c.in.lastPacketAt > 500) { c.ops.splice(0).forEach((o) => o.fn()); return fn(); }
    c.ops.push({ seq: (c.in ? c.in.maxSeq : 0) + 1 + guardMs / FRAME_MS, till: Date.now() + cfg.ownerJitterMs + guardMs + 60, fn });
  }

  // ---------------------------------------------------------------- the 20 ms loop
  function startLoop() { loopOn = true; loopT = Date.now(); loopAt = loopT; mixer.reset(); airKey = ''; loop(); }
  function stopLoop() { loopOn = false; songs.stop(); mixer.reset(); }
  function loop() {
    if (!loopOn) return;
    let n = Date.now(); lagMs = n - loopT;
    if (n - loopT > 5000 || loopT - n > 1000) { log('warn', `the clock jumped ${n - loopT} ms, starting from the right time`); loopT = n; }
    for (let k = 0; loopT <= n && k < 25; k++, loopT += FRAME_MS) frame(loopT);
    setTimeout(loop, loopT <= Date.now() ? 0 : Math.max(1, Math.min(FRAME_MS, loopT - Date.now())));
  }
  function frame(t) {
    try {
      while (laters.length && laters[0].at <= t) laters.shift().fn(t);
      const out = mixer.render(t); onAir(t); hls.write(out, t); rec.write(out); for (const c of desks) if (c.ear) c.ear.write(c.earTo === 'guest' ? cue || SILENT : out);
      if (cfg.onProgram) cfg.onProgram(out, t);
    } catch (e) { log('error', 'mixer: ' + (e.stack || e.message)); }
  }
  /** Keep now.json and the recording's list in step with what is really on the air. */
  function onAir(t) {
    let it = null, key = '';
    if (mixer.air === 'guest') { const r = runs.get(mixer.targetId) || liveRun(); if (r) { key = 'g' + r.s.id; it = { kind: 'live', song_id: '', title: r.s.title || r.s.guest + ' live', artist: r.s.guest, starts_ms: t, ends_ms: Clock.endsAt(r.s) - LEAD }; } else return; }
    else if (mixer.micAir) { key = 'mic'; it = { kind: 'live', song_id: '', title: 'Live on the mic', artist: '', starts_ms: t, ends_ms: t }; }
    else if (mixer.air === 'hold') return;
    else { const s = songs.itemAt(t + LEAD); if (!s) return; key = 's' + s.id + s.starts_ms; it = { kind: 'song', song_id: s.song_id ?? s.id, title: s.title, artist: s.artist, starts_ms: s.starts_ms - LEAD, ends_ms: s.ends_ms - LEAD }; }
    if (key === airKey) return; airKey = key; nowItem = { kind: it.kind, id: it.song_id, title: it.title, artist: it.artist };
    if (hls.on) now.show(it, t); rec.note(nowItem, t);
  }
  const wantStream = () => {
    if (cfg.always || mixer.busy() || laters.length) return true;
    for (const r of runs.values()) { if (r.s.phase === 'live' || r.s.phase === 'ending') return true; if (r.s.phase === 'green' && r.s.connected && r.s.checked && Date.now() + SHIFT >= r.s.startAt - cfg.preRollSec * 1000) return true; }
    return false;
  };
  let stopJob = null;
  function control() { // four times a second
    const t = Date.now();
    for (const [id, r] of runs) { if (r.s.phase !== 'over') step(r, { type: 'tick', db: r.s.connected && r.ins.length ? r.ins[r.ins.length - 1].db : undefined }); else if (t - r.s.endedAt > 3600000) { runs.delete(id); save(); } }
    const want = wantStream(), need = want || hls.on || [...conns].some((c) => c.in || c.mon || c.ear) || [...runs.values()].some((r) => r.feed?.in);
    if (need && !loopOn && !stopping) startLoop();
    if (need) idleSince = null; else if (loopOn) { idleSince ??= t; if (t - idleSince > 3000) stopLoop(); }
    if (want) { tail = null; if (!hls.on && !stopJob && loopOn && (songs.good || t - loopAt > 3000)) { hls.start(loopT); airKey = ''; } else if (hls.on && !now.onStream && hls.segs.length) { now.onStream = true; now.beat(); } }
    else if (hls.on) {
      tail ??= t; const len = Math.max(cfg.tailSec * 1000, LEAD + 4000);
      if (now.onStream && t - tail >= LEAD + 2000) { now.onStream = false; now.beat(); } // listeners are LEAD behind, so they hear the end before they are sent back
      if (t - tail >= len) { tail = null; stopJob = hls.stop().then(() => { stopJob = null; }); }
    }
  }

  // ---------------------------------------------------------------- sockets
  const drop = (c, code, why) => { try { c.ws.close(code, why); } catch { /* gone */ } setTimeout(() => { try { c.ws.terminate(); } catch { /* gone */ } }, 1000).unref(); gone(c); };
  function gone(c) {
    if (c.gone) return; c.gone = true; conns.delete(c); desks.delete(c); clearTimeout(c.helloTimer); c.ear?.stop(); c.ear = null;
    if (c.mon) { mixer.monitors.delete(c.mon); c.mon.stop(); c.mon = null; }
    if (c.role === 'guest') { c.in?.close(); const r = c.run; if (r && r.guest === c) { r.guest = null; if (c.joined && !r.feed && r.s.phase !== 'over' && r.s.connected) step(r, { type: 'leave' }); } }
    if (c.role === 'owner') { c.in?.kill(); if (mic === c) { mic = null; if (mixer.mic.open) toDesk({ t: 'notice', level: 'warn', text: 'The mic\'s connection dropped, so the mic is closed.' }); mixer.micClose(); mixer.setTalkback(false); } }
  }
  function refuse(c, why, text, code = 4003) { send(c, { t: 'refused', why, text }); drop(c, code, why); }
  function hello(c, m) {
    const locked = gate.shut(c.ip), who = keys.use(m.key, { show: m.role === 'owner' ? '*' : m.show, role: m.role });
    if (!who) { gate.fail(c.ip); return refuse(c, locked ? 'too_many_tries' : 'bad_key', locked ? 'Too many tries. Wait a minute.' : 'This key does not work any more. Ask for a new one.'); }
    if (locked && who.role !== 'owner') return refuse(c, 'too_many_tries', 'Too many tries. Wait a minute.');
    const codec = m.codec === 'pcm' ? 'pcm' : 'opus';
    if (who.role === 'guest') {
      const r = runs.get(who.show); if (!r || r.s.phase === 'over') return refuse(c, 'no_show', 'This show is over.');
      if (r.guest) { const g = r.guest; send(g, { t: 'bye', why: 'replaced' }); drop(g, 4002, 'replaced'); } // one connection at a time: the newest
      c.run = r; r.guest = c; c.monCodec = ['opus', 'pcm', 'none'].includes(m.monitor) ? m.monitor : 'opus';
    } else { desks.add(c); c.monCodec = m.monitor; }
    clearTimeout(c.helloTimer); c.role = who.role; c.user = who.user; c.codec = codec; c.bucket = new Bucket(codec === 'pcm' ? 250000 : 64000, codec === 'pcm' ? 2500000 : 640000);
    send(c, { t: 'welcome', role: c.role, user: c.user, codec, now_ms: Date.now(), delay_ms: D, jitter_ms: c.role === 'guest' ? J : cfg.ownerJitterMs, lead_ms: LEAD, to_air_ms: SHIFT, ...(c.run ? { show: guestView(c.run) } : { shows: [...runs.values()].map((r) => r.s), log: logs.slice(-50) }) });
  }
  function guestView(r) { const t = Date.now() + SHIFT, s = r.s; return { id: s.id, title: s.title || '', guest: s.guest, phase: s.phase, checked: s.checked, on_air: s.phase === 'live' && !s.holding, holding: s.holding, starts_in_ms: Math.max(0, s.startAt - t), left_ms: Clock.left(s, t), minutes: s.minutes, talkback: mixer.talkback, source: r.feed ? 'app' : 'page', connected: s.connected, ...(r.feed ? { app: r.feed.why } : {}) }; }

  const guestDoes = {
    join(c) {
      if (c.joined) return; const r = c.run, no = r.feed ? (r.s.phase === 'booked' ? `The door opens ${r.s.openMin} minutes before the show.` : null) : step(r, { type: 'join' }); if (no) return refuse(c, 'door_shut', no);
      c.joined = true; if (!r.feed) { c.in = new AudioIn({ codec: c.codec, jitterMs: J, ffmpeg: cfg.ffmpeg, opusDecoder: cfg.opusDecoder, log }); if (r.cap) c.in.from = 0; r.ins.push(c.in); }
      if (c.monCodec !== 'none' && !c.mon) { c.mon = new Monitor({ codec: c.monCodec, bitrate: cfg.monitorBitrate, ffmpeg: cfg.ffmpeg, log, live: () => r.cap && !r.s.holding && r.s.phase === 'live', send: (b) => { if (c.ws.readyState === OPEN && c.ws.bufferedAmount < 300000) c.ws.send(b); } }); mixer.monitors.add(c.mon); }
      send(c, { t: 'joined', show: guestView(r) });
    },
    check(c) { // the station listens for itself, whatever the page says
      const i = inOf(c.run); if (!i) { if (c.run.feed) send(c, { t: 'check', ok: false, db: -120, loss: 0, text: c.run.feed.why === 'no_sound' ? 'Your app is connected but sends no sound. Turn on a sound source in it.' : 'Nothing from your app yet. Press Start streaming in it.' }); return; } const st = i.stats, loss = st.got ? (st.lost + st.late) / (st.got + st.lost) : 1;
      const ok = st.got >= 100 && i.db > -45 && i.db < -3 && loss < 0.03;
      const text = ok ? 'You sound good.' : st.got < 100 ? 'Not enough sound yet. Play or talk for a few seconds.' : i.db <= -45 ? 'Too quiet. Turn it up.' : i.db >= -3 ? 'Too loud. Turn it down.' : 'Your internet is dropping pieces of sound.';
      if (c.run.s.phase === 'green' || ok) step(c.run, { type: 'check', ok }); send(c, { t: 'check', ok, db: Math.round(i.db), loss: Number(loss.toFixed(3)), text });
    },
    leave(c, m) { if (!c.run.feed || m.done === true) step(c.run, { type: 'leave', done: m.done === true }); if (m.done !== true || c.run.s.phase !== 'ending') { send(c, { t: 'bye', why: 'left' }); drop(c, 1000, 'left'); } },
    chat(c, m) { const text = String(m.text || '').slice(0, 500); if (text && c.chat.take(1)) toDesk({ t: 'chat', show: c.run.s.id, from: c.run.s.guest, text, at: Date.now() }); },
  };
  const pick = (m) => { if (m.show) return runs.get(m.show); const o = [...runs.values()].filter((r) => r.s.phase !== 'over').sort((a, b) => a.s.startAt - b.s.startAt); return o.find((r) => r.s.phase === 'live' || r.s.phase === 'ending') || o[0]; };
  const needShow = (m) => { const r = pick(m); if (!r) throw new Error('There is no show to do that to.'); return r; };
  const ownerDoes = {
    /** The owner's own headphones: the guest before listeners get them, or the program. */
    listen(c, m) {
      if (!['guest', 'air', 'off'].includes(m.to)) throw new Error('Listen to guest, air or off.'); c.earTo = m.to; if (m.to === 'off') { c.ear?.stop(); c.ear = null; return; }
      c.ear ??= new Monitor({ codec: c.monCodec === 'pcm' ? 'pcm' : 'opus', bitrate: cfg.monitorBitrate, ffmpeg: cfg.ffmpeg, log, live: () => false, send: (b) => { if (c.ws.readyState === OPEN && c.ws.bufferedAmount < 300000) c.ws.send(b); } });
    },
    approve(c, m) { const r = needShow(m); if (m.early === true && liveRun() && liveRun() !== r) throw new Error('Another guest is on the air.'); const no = step(r, { type: 'approve', early: m.early === true }); if (no) throw new Error(no); },
    extend(c, m) { const n = Number(m.minutes); if (!Number.isFinite(n) || Math.abs(n) > 240) throw new Error('How many minutes?'); const r = needShow(m); if (r.s.phase !== 'live' && r.s.phase !== 'green') throw new Error('That show cannot be made longer now.'); step(r, { type: 'extend', minutes: n }); },
    stop(c, m) { const r = needShow(m); if (r.s.phase === 'over') { cutGuest(r, 300); return; } step(r, { type: 'stop', hard: m.hard === true }); if (r.cap) cutGuest(r, 300); },
    dump() { const r = liveRun(); if (r && r.s.phase === 'live') step(r, { type: 'dump' }); else dump(); rec.note({ kind: 'dump', id: '', title: 'Dropped before air', artist: '' }, loopT); },
    mic(c, m) {
      if (m.duckDb != null && Number.isFinite(+m.duckDb)) mixer.mic.s.duckDb = Math.max(-60, Math.min(0, +m.duckDb)); if (m.gainDb != null && Number.isFinite(+m.gainDb)) mixer.mic.s.gainDb = Math.max(-40, Math.min(20, +m.gainDb)); if (m.gateDb != null && Number.isFinite(+m.gateDb)) mixer.mic.s.gateDb = Math.max(-90, Math.min(0, +m.gateDb));
      const mode = ['talkover', 'break', 'cutin'].includes(m.mode) ? m.mode : null;
      if (m.open === true) { mic = c; atWord(c, 0, () => mixer.micOpen(mode)); } else if (m.open === false) atWord(c, 0, () => mixer.micClose()); else if (mode) { mixer.micMode = mode; if (mixer.mic.open) mixer.micOpen(mode); }
    },
    talkback(c, m) { const on = m.on === true; if (on) mic = c; atWord(c, on ? 0 : 240, () => mixer.setTalkback(on)); const r = pick({}); if (r) send(r.guest, { t: 'talkback', on }); },
    air(c, m) { if (!['songs', 'guest', 'auto'].includes(m.to)) throw new Error('Air can be songs, guest or auto.'); mixer.forced = m.to === 'songs'; if (!mixer.forced) mixer.fadeMs = 800; },
    panic() { for (const r of runs.values()) if (r.cap || r.s.phase === 'live' || r.s.phase === 'ending') { if (r.s.phase !== 'over') step(r, { type: 'stop', hard: true }); cutGuest(r, 20); } mixer.micClose(); mixer.mic.cut(); mixer.setTalkback(false); mixer.forced = false; mixer.dump(loopT); mixer.clip?.kill(); mixer.clip = null; mixer.queue = []; mixer.target = 'songs'; toDesk({ t: 'notice', level: 'warn', text: 'Everything is off. The song list is on.' }); },
    chat(c, m) { const text = String(m.text || '').slice(0, 500), r = needShow(m); if (text) { send(r.guest, { t: 'chat', from: 'station', text, at: Date.now() }); toDesk({ t: 'chat', show: r.s.id, from: 'station', text, at: Date.now() }); } },
  };
  function onMessage(c, data, bin) {
    c.seen = Date.now();
    if (bin) {
      if (!c.role || (c.role === 'guest' && !c.joined)) { if (!c.role) refuse(c, 'hello_first', 'Say hello first.'); return; }
      if (!c.bucket.take(data.length)) return refuse(c, 'too_much', 'Too much sound data.', 4008);
      const f = unpack(data); if (!f || f.type !== (c.codec === 'pcm' ? T.PCM : T.OPUS)) { c.bad++; if (c.bad > 50) refuse(c, 'bad_audio', 'That sound format is not one the station takes.'); return; }
      if (!c.in) { if (c.role !== 'owner') return; c.in = new AudioIn({ codec: c.codec, jitterMs: cfg.ownerJitterMs, ffmpeg: cfg.ffmpeg, opusDecoder: cfg.opusDecoder, log }); }
      if (!c.in.push(f.seq, f.payload)) { c.bad++; if (c.bad > 50) refuse(c, 'bad_audio', 'That sound format is not one the station takes.'); }
      return;
    }
    let m; try { m = JSON.parse(data.toString()); } catch { m = null; } if (!m || typeof m !== 'object' || typeof m.t !== 'string') return refuse(c, 'bad_message', 'Not a message the station knows.');
    if (!c.role) return m.t === 'hello' ? hello(c, m) : refuse(c, 'hello_first', 'Say hello first.');
    if (m.t === 'ping') return send(c, { t: 'pong', at: m.at, now_ms: Date.now() });
    const does = c.role === 'guest' ? guestDoes : ownerDoes, fn = Object.hasOwn(does, m.t) ? does[m.t] : null;
    if (c.role === 'guest') { if (!c.msgs.take(1)) return; if (!fn) { send(c, { t: 'refused', why: 'not_allowed', cmd: m.t.slice(0, 40), text: 'Only the station owner can do that.' }); if (++c.bad > 50) drop(c, 4003, 'not_allowed'); return; } return fn(c, m); }
    if (!fn) return send(c, { t: 'done', cmd: m.t, id: m.id, ok: false, text: 'The station does not know that.' });
    try { fn(c, m); send(c, { t: 'done', cmd: m.t, id: m.id, ok: true }); } catch (e) { send(c, { t: 'done', cmd: m.t, id: m.id, ok: false, text: e.message }); }
  }
  function deskState() {
    if (!loopOn && (songs.readAt == null || Date.now() + LEAD - songs.readAt > 5000)) songs.refresh(Date.now() + LEAD);
    const t = Date.now(), r1 = (x) => Math.round(x * 10) / 10, r = pick({}), g = r?.ins[r.ins.length - 1], at = t + LEAD, cur = songs.itemAt(at), nxt = songs.nextAfter(at), brief = (x) => x && { id: x.id, title: x.title, artist: x.artist, starts_ms: x.starts_ms, ends_ms: x.ends_ms };
    return { t: 'state', now_ms: t, air: mixer.forced ? 'songs' : mixer.air, on_air: nowItem, covering: mixer.cover, forced: mixer.forced, streaming: hls.on, on_stream: now.onStream,
      show: r ? { ...r.s, key: undefined, source: r.feed ? 'app' : 'page', ends_at: Clock.endsAt(r.s), left_ms: Clock.left(r.s, t + SHIFT), air_left_ms: Clock.left(r.s, t + LEAD) } : null,
      levels: { program: r1(mixer.levels.program), songs: r1(mixer.levels.songs), guest: r1(g ? g.db : -120), guest_peak: r1(g ? g.peak : -120), mic: r1(mixer.levels.mic) },
      delay: { sec: cfg.delaySec, fill: r1(mixer.fill()), rebuilding_ms: Math.max(0, Math.round(mixer.rebuildUntil - t)) }, guest_line: g ? { ...g.stats, buffered_ms: g.bufferedMs() } : null,
      mic: { open: mixer.mic.open, mode: mixer.micMode, hold: mixer.hold, talkback: mixer.talkback, duckDb: mixer.mic.s.duckDb, gainDb: mixer.mic.s.gainDb }, recording: !!rec.cur, listeners, last: [...runs.values()].filter((x) => x.s.phase === 'over').map((x) => ({ ...x.s, key: undefined })).sort((a, b) => b.endedAt - a.endedAt)[0] || null, now: brief(cur), next: brief(nxt) };
  }

  // ---------------------------------------------------------------- http
  const json = (res, code, o) => { const b = JSON.stringify(o); res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(b); };
  const readBody = (req) => new Promise((ok, no) => { let b = ''; req.on('data', (d) => { b += d; if (b.length > 20000) { no(new Error('too big')); req.destroy(); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch { no(new Error('That is not JSON.')); } }); });
  function health() { const up = !hls.on || (hls.lastSegAt ? Date.now() - hls.lastSegAt < 20000 : Date.now() - loopAt < 30000) || tail != null, ok = !stopping && lagMs < 2000 && up; return { ok, uptime_s: Math.round((Date.now() - born) / 1000), running: loopOn, streaming: hls.on, lag_ms: Math.max(0, lagMs), encoder_restarts: hls.restarts, last_piece_ms: hls.lastSegAt, sink: sink.status(), sockets: conns.size, feeds: [...runs.values()].filter((r) => r.feed).length, memory_mb: Math.round(process.memoryUsage().rss / 1048576) }; }
  const born = Date.now();
  async function onHttp(req, res) {
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/health') { const h = health(); return json(res, h.ok ? 200 : 503, h); }
    if (p.startsWith('/api/')) {
      const a = String(req.headers.authorization || ''); if (!cfg.adminToken || !a.startsWith('Bearer ') || !sameSecret(a.slice(7), cfg.adminToken)) return json(res, 401, { error: 'Not allowed.' });
      try {
        const b = req.method === 'POST' ? await readBody(req) : {};
        if (req.method === 'POST' && p === '/api/shows') return json(res, 200, { show: addShow({ id: b.id, guest: b.guest, user: b.user, title: b.title, startAt: Number(b.start_at), minutes: b.minutes, ...pickOpts(b) }) });
        if (req.method === 'GET' && p === '/api/shows') return json(res, 200, { shows: [...runs.values()].map((r) => r.s) });
        if (req.method === 'POST' && p === '/api/keys') return json(res, 200, issueKey(b));
        if (req.method === 'POST' && p === '/api/feed') { setFeed(String(b.show || ''), b.url ? String(b.url) : null); return json(res, 200, { ok: true }); }
        if (req.method === 'POST' && p === '/api/withdraw') { const r = runs.get(b.show); if (r) ownerDoes.stop(null, { show: b.show }); return json(res, 200, { ok: !!r }); }
        if (req.method === 'POST' && p === '/api/admin-switch') { now.admin = b.on === null ? null : b.on === true; if (hls.on) now.beat(); return json(res, 200, { ok: true }); }
        if (req.method === 'POST' && p === '/api/listeners') { listeners = Number.isFinite(b.count) ? b.count : null; return json(res, 200, { ok: true }); }
        if (req.method === 'GET' && p === '/api/state') return json(res, 200, deskState());
      } catch (e) { return json(res, e.code || 400, { error: e.message }); }
      return json(res, 404, { error: 'No such thing.' });
    }
    if (cfg.serveFiles && req.method === 'GET') { // the folder itself, for tests and small set ups; the worker does this job in real use
      res.setHeader('access-control-allow-origin', '*');
      if (p === '/now') { const beat = now.last || null, age = beat ? Date.now() - beat.updated_ms : null; return json(res, 200, { ...(now.now || {}), heartbeat_ms: beat?.updated_ms ?? null, heartbeat_age_ms: age, heartbeat_fresh: age != null && age < 60000, deck_on_stream: !!beat?.on_stream, admin_stream_enabled: now.admin === true, fresh: age != null && age < 60000 && beat.on_stream && now.admin === true, server_now_ms: Date.now() }); }
      if (/^\/hls\/(master\.m3u8|hi\/(index\.m3u8|seg_[0-9a-z]+-\d+\.ts))$/.test(p)) return fs.readFile(path.join(streamDir, p), (e, d) => { if (e) return json(res, 404, { error: 'Not found' }); res.writeHead(200, { 'content-type': typeFor(p), 'cache-control': cacheFor(p) }); res.end(d); });
    }
    json(res, 404, { error: 'Not found' });
  }
  const pickOpts = (b) => { const o = {}; for (const k of ['openMin', 'fadeSec', 'dropSec', 'silenceSec', 'silenceDb', 'giveUpMin']) if (Number.isFinite(b[k])) o[k] = b[k]; if (typeof b.autoStart === 'boolean') o.autoStart = b.autoStart; if (Array.isArray(b.warn)) o.warn = b.warn.map(Number).filter((x) => x > 0).slice(0, 10); return o; };
  /** A key for one person. The caller (the site's own server) has already checked who they are. */
  function issueKey({ show, user, role }) {
    if (!user) throw new Error('Whose key is it?');
    if (role === 'owner') return keys.issue({ show: '*', user, role });
    if (role !== 'guest') throw new Error('A key is for a guest or the owner.');
    const no = (m) => { throw Object.assign(new Error(m), { code: 409 }); }, r = runs.get(show); if (!r) no('There is no such show.'); if (r.s.phase === 'over') no('This show is over.');
    if (r.s.user && r.s.user !== user) throw Object.assign(new Error('This show belongs to someone else.'), { code: 403 });
    if (r.s.phase === 'booked') no(`The door opens ${r.s.openMin} minutes before the show.`);
    return keys.issue({ show, user, role });
  }

  const server = http.createServer((q, s) => { onHttp(q, s).catch((e) => { log('error', 'http: ' + e.message); try { json(s, 500, { error: 'Something broke.' }); } catch { /* sent */ } }); });
  server.requestTimeout = 15000;
  const wss = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false });
  const ipOf = (q) => (cfg.trustProxy && (q.headers['cf-connecting-ip'] || String(q.headers['x-forwarded-for'] || '').split(',')[0].trim())) || q.socket.remoteAddress || '?';
  server.on('upgrade', (q, sock, head) => {
    const no = (code, why) => { sock.end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); }, ip = ipOf(q), o = q.headers.origin;
    sock.on('error', () => {});
    if (q.url !== '/live' || stopping) return no(404, 'Not Found');
    if (o ? !cfg.origins.includes(o) : !cfg.allowNoOrigin) return no(403, 'Forbidden');
    if ([...conns].filter((c) => !c.role && c.ip === ip).length >= 5) return no(429, 'Too Many Requests');
    wss.handleUpgrade(q, sock, head, (ws) => {
      const c = { ws, ip, role: null, in: null, ops: [], bad: 0, seen: Date.now(), chat: new Bucket(1, 5), msgs: new Bucket(10, 40) }; conns.add(c);
      c.helloTimer = setTimeout(() => refuse(c, 'hello_first', 'Say hello first.'), 5000);
      ws.on('message', (d, bin) => { if (!c.gone) try { onMessage(c, d, bin); } catch (e) { log('error', 'message: ' + (e.stack || e.message)); } });
      ws.on('pong', () => { c.seen = Date.now(); }); ws.on('close', () => gone(c)); ws.on('error', () => gone(c));
    });
  });

  async function start() {
    let old = []; try { old = JSON.parse(fs.readFileSync(showsFile, 'utf8')); } catch { /* first start */ }
    for (const s of old) if (s.phase !== 'over') { // the station was started again in the middle of something
      const r = { s: { ...s, connected: false, lostAt: s.phase === 'live' ? Date.now() + SHIFT : null }, guest: null, ins: [], cap: s.phase === 'live' || s.phase === 'ending', drainTill: 0 }; runs.set(s.id, r);
      if (r.cap) later(Date.now() + 500, s.id, 'rec', (t) => { mixer.target = 'guest'; mixer.targetId = r.s.id; mixer.cover = true; rec.start(r.s, t); });
    }
    await new Promise((ok, no) => { server.once('error', no); server.listen(cfg.port, cfg.host, ok); });
    timers = [setInterval(control, 250), setInterval(() => { if (desks.size) toDesk(deskState()); }, 100), setInterval(() => { for (const r of runs.values()) if (r.guest?.joined) send(r.guest, { t: 'state', ...guestView(r), db: Math.round(inOf(r)?.db ?? -120), buffered_ms: inOf(r)?.bufferedMs() ?? 0 }); }, 500),
      setInterval(() => { if (hls.on) now.beat(); }, 5000), setInterval(() => { for (const c of conns) { if (!c.role) continue; if (Date.now() - c.seen > 5000) { c.ws.terminate(); gone(c); } else try { c.ws.ping(); } catch { /* gone */ } } }, 1000)];
    log('info', `station on port ${server.address().port}`); return api;
  }
  async function stop() {
    if (stopping) return; stopping = true; timers.forEach(clearInterval); for (const c of [...conns]) { send(c, { t: 'bye', why: 'station_restart' }); drop(c, 1012, 'station restart'); }
    save(); if (stopJob) await stopJob; const was = hls.on; await hls.stop(); stopLoop(); await rec.finish(); if (was || now.onStream) { now.onStream = false; now.beat(); }
    for (const r of runs.values()) { const f = r.feed; r.feed = null; f?.stop(); r.ins.forEach((i) => i.kill()); }
    await Promise.race([sink.idle(), new Promise((r) => setTimeout(r, 5000))]); wss.close(); server.closeAllConnections(); await new Promise((r) => server.close(r));
  }
  const api = { cfg, start, stop, addShow, issueKey, setFeed, health, deskState, mixer, hls, rec, now, runs, keys, logs, sink, songs, get port() { return server.address()?.port; }, SHIFT, J, D };
  return api;
}
