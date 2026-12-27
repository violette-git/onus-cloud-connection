// The song list on the shared clock. pull(t) gives the 20 ms of sound every listener hears at list time t (ms).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FRAME_LEN, FRAME_SAMPLES, FRAME_MS, rampSpan } from './dsp.mjs';

const AHEAD = 48000 * 4 * 2; // about 2 s decoded ahead
const NET = ['-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5', '-rw_timeout', '15000000'];

/** One song through ffmpeg from a given spot. Reads whole samples, can throw samples away to stay on the clock. */
export class Decoder {
  constructor(ffmpeg, src, startMs = 0, gainDb = 0, loop = false) {
    this.chunks = []; this.bytes = 0; this.ended = false; this.error = null; this.got = false;
    const a = ['-hide_banner', '-loglevel', 'error', '-nostdin']; if (loop) a.push('-stream_loop', '-1');
    if (/^https?:/i.test(src)) a.push(...NET);
    if (startMs > 0) a.push('-ss', (startMs / 1000).toFixed(6));
    a.push('-i', src, '-vn'); if (gainDb) a.push('-af', `volume=${Number(gainDb).toFixed(2)}dB`);
    a.push('-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1');
    const p = spawn(ffmpeg, a, { stdio: ['ignore', 'pipe', 'pipe'] }); this.proc = p; let err = '';
    p.on('error', (e) => { this.error = e.message; this.ended = true; });
    p.stderr.on('data', (d) => { if (err.length < 1000) err += d; });
    p.stdout.on('data', (d) => { this.got = true; this.chunks.push(d); this.bytes += d.length; if (this.bytes > AHEAD) p.stdout.pause(); });
    p.on('close', (c) => { this.ended = true; if (c) this.error = err.trim() || 'ffmpeg stopped with ' + c; });
  }
  get samples() { return Math.floor(this.bytes / 4); }
  take(n, out, at) { // n samples into out (Int16Array) at sample `at`, or thrown away when out is null
    let need = Math.min(n, this.samples) * 4, o = at * 4; const done = need / 4, dst = out && Buffer.from(out.buffer, out.byteOffset, out.byteLength);
    while (need > 0) { const c = this.chunks[0], k = Math.min(c.length, need); if (dst) c.copy(dst, o, 0, k); o += k; need -= k; this.bytes -= k; if (k === c.length) this.chunks.shift(); else this.chunks[0] = c.subarray(k); }
    if (this.proc && this.bytes < AHEAD / 2) this.proc.stdout.resume();
    return done;
  }
  kill() { try { this.proc?.kill('SIGKILL'); } catch { /* gone */ } this.proc = null; this.chunks = []; this.bytes = 0; this.ended = true; }
}

export class SongPlayer {
  /** schedule(fromMs, toMs) gives items { id, title, artist, starts_ms, ends_ms, file | url, gain_db? } sorted by start. */
  constructor({ schedule, ffmpeg = 'ffmpeg', fallbackFile = null, log = () => {} }) { Object.assign(this, { schedule, ffmpeg, fallbackFile, log }); this.cur = null; this.nxt = null; this.items = []; this.readAt = null; this.fallback = null; this.silentFrames = 0; this.good = false; }
  refresh(t) { try { this.items = this.schedule(t - 1000, t + 15 * 60000) || []; } catch (e) { this.log('error', 'schedule failed: ' + e.message); } this.readAt = t; }
  itemAt(t) { return this.items.find((x) => t >= x.starts_ms && t < x.ends_ms) || null; }
  nextAfter(t) { return this.items.find((x) => x.starts_ms > t) || null; }
  open(item, fromMs, tries = 0) { // fromMs: list time of the first sample we ask for
    const start = Math.max(0, fromMs - item.starts_ms);
    return { item, dec: new Decoder(this.ffmpeg, item.file || item.url, start, item.gain_db || 0), pos: Math.round(start * 48), tries, joined: start > 0 }; // pos: song sample the decoder gives next
  }
  pull(t) {
    const out = new Int16Array(FRAME_LEN);
    if (this.readAt == null || t - this.readAt > 5000 || t < this.readAt) this.refresh(t);
    const end = t + FRAME_MS; let filled = false;
    for (const item of this.items) {
      if (item.ends_ms <= t || item.starts_ms >= end) continue;
      if (!this.cur || this.cur.item.id !== item.id || this.cur.item.starts_ms !== item.starts_ms) {
        this.cur?.dec.kill();
        if (this.nxt && this.nxt.item.id === item.id && this.nxt.item.starts_ms === item.starts_ms) { this.cur = this.nxt; this.nxt = null; }
        else this.cur = this.open(item, Math.max(t, item.starts_ms) + (t > item.starts_ms ? 800 : 0)); // joining mid song: aim 0.8 s ahead so the decoder is ready
      }
      filled = this.read(this.cur, t, out) || filled;
    }
    const n = this.nextAfter(t);
    if (n && n.starts_ms - t < 6000 && !(this.nxt && this.nxt.item.id === n.id && this.nxt.item.starts_ms === n.starts_ms)) { this.nxt?.dec.kill(); this.nxt = this.open(n, n.starts_ms); }
    this.good = filled;
    if (filled) { this.silentFrames = 0; if (this.fallback) { this.fallback.kill(); this.fallback = null; } }
    else if (++this.silentFrames > 75 && this.fallbackFile) { // 1.5 s with nothing: play the station's safety file
      if (!this.fallback) { this.log('error', 'no song to play, the safety file is on'); this.fallback = new Decoder(this.ffmpeg, this.fallbackFile, 0, 0, true); }
      if (this.fallback.ended && !this.fallback.samples) { this.fallback.kill(); this.fallback = null; } else this.fallback.take(FRAME_SAMPLES, out, 0);
    }
    return out;
  }
  read(s, t, out) {
    const from = Math.round((t - s.item.starts_ms) * 48); // song sample at the first sample of this frame
    let at = 0, want = from; if (want < 0) { at = -want; want = 0; }
    const stop = Math.min(FRAME_SAMPLES, Math.round((s.item.ends_ms - t) * 48));
    if (s.pos > want) { const d = s.pos - want; if (at + d >= FRAME_SAMPLES) return false; at += d; want = s.pos; } // decoder starts later than now
    if (s.pos < want) s.pos += s.dec.take(want - s.pos, null, 0); // it was late: throw samples away until it is on the clock again
    if (s.pos < want || stop <= at) { this.retry(s, t); s.holed = true; return false; }
    const got = s.dec.take(stop - at, out, at); s.pos += got;
    if (got && (s.joined || s.holed)) { rampSpan(out, at, at + got, 0, 1); s.joined = s.holed = false; }
    if (got && (at + got >= stop && stop < FRAME_SAMPLES || got < stop - at)) rampSpan(out, Math.max(at, at + got - 240), at + got, 1, 0);
    if (!got) this.retry(s, t);
    return got > 0;
  }
  retry(s, t) { // the file broke off early or never opened
    if (!s.dec.ended || s.dec.samples || s.item.ends_ms - t < 1500) return;
    if (s.tries >= 3) return;
    if (s.dec.error || !s.dec.got) { this.log('warn', `could not read "${s.item.title}": ${s.dec.error || 'no sound in it'}, trying again`); Object.assign(s, this.open(s.item, t + 1000, s.tries + 1)); } else s.tries = 9;
  }
  stop() { this.cur?.dec.kill(); this.nxt?.dec.kill(); this.fallback?.kill(); this.cur = this.nxt = this.fallback = null; this.readAt = null; this.silentFrames = 0; this.good = false; }
}

/**
 * Schedule from a JSON file. Either { items: [{ id, title, artist, starts_ms, ends_ms, file|url }] } on wall clock times,
 * or { loop: true, epoch_ms, items: [{ id, title, artist, duration_ms, file|url }] } going round for ever. Read again when the file changes.
 */
export function fileSchedule(file) {
  let at = 0, data = { items: [] };
  return (from, to) => { try { const m = fs.statSync(file).mtimeMs; if (m !== at) { data = JSON.parse(fs.readFileSync(file, 'utf8')); at = m; } } catch (e) { if (!at) throw e; } return expand(data, from, to, path.dirname(file)); };
}
export function expand(data, from, to, dir = '.') {
  const fix = (x) => (x.file && !path.isAbsolute(x.file) ? { ...x, file: path.join(dir, x.file) } : x);
  if (!data.loop) return data.items.filter((x) => x.ends_ms > from && x.starts_ms < to).sort((a, b) => a.starts_ms - b.starts_ms).map(fix);
  const len = data.items.reduce((s, x) => s + x.duration_ms, 0); if (!(len > 0)) return [];
  const out = []; let t = (data.epoch_ms || 0) + Math.floor((from - (data.epoch_ms || 0)) / len) * len;
  while (t < to) for (const x of data.items) { if (t + x.duration_ms > from && t < to) out.push(fix({ ...x, starts_ms: t, ends_ms: t + x.duration_ms })); t += x.duration_ms; }
  return out;
}
