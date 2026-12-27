// Program sound to HLS: ffmpeg makes the 4 s AAC pieces, this file writes the playlists, so the time stamp on every
// piece is exact to the sample, and a dead encoder picks up again from the last whole piece with nothing missing.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FRAME_BYTES, FRAME_MS } from './dsp.mjs';

export const SEG_RE = /seg_(?:[0-9a-z]+-)?(\d+)\.ts/; // the same names as the deck
const KEEP_FRAMES = 1000; // 20 s of sound kept for a restart
export function writeAtomic(file, text) { const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); }

export class HlsOut {
  constructor({ dir, sink, ffmpeg = 'ffmpeg', segSeconds = 4, bitrate = '192k', window = 8, log = () => {}, onEvent = () => {} }) {
    Object.assign(this, { dir, sink, ffmpeg, segSeconds, bitrate, window, log, onEvent });
    this.hi = path.join(dir, 'hls', 'hi'); this.on = false; this.segs = []; this.ring = []; this.run = null; this.seq = null; this.dseq = 0; this.lastSegAt = null; this.restarts = 0; this.old = [];
  }
  start(t) {
    fs.mkdirSync(this.hi, { recursive: true });
    for (const f of fs.readdirSync(this.hi)) if (/^(seg_.*\.ts|\.raw_.*|index\.m3u8)(\.tmp)?$/.test(f)) fs.rmSync(path.join(this.hi, f), { force: true });
    this.on = true; this.segs = []; this.ring = []; this.old = []; this.dseq = 0; this.seenRun = false; this.backoff = 100;
    this.seq = Math.floor(t / 1000 / this.segSeconds); // always rises, also after the station itself was started again
    const master = `#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-STREAM-INF:BANDWIDTH=${Math.round(parseInt(this.bitrate) * 1100)},CODECS="mp4a.40.2"\nhi/index.m3u8\n`;
    writeAtomic(path.join(this.dir, 'hls', 'master.m3u8'), master); this.sink.put('hls/master.m3u8', master);
    this.timer = setInterval(() => this.poll(), 200); this.next = t; this.spawn(t);
  }
  spawn(startT) {
    const tag = Math.max(Date.now(), (this.lastTag || 0) + 1); this.lastTag = tag; const run = { tag: tag.toString(36), startT, samples: 0, n: 0, err: '' };
    const raw = `.raw_${run.tag}.m3u8`; run.raw = path.join(this.hi, raw);
    const p = spawn(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-probesize', '32', '-analyzeduration', '0', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0',
      '-c:a', 'aac', '-b:a', this.bitrate, '-flush_packets', '1', '-f', 'hls', '-hls_time', String(this.segSeconds), '-hls_list_size', '12', '-hls_flags', 'independent_segments+temp_file',
      '-hls_segment_filename', `seg_${run.tag}-%05d.ts`, raw], { cwd: this.hi, stdio: ['pipe', 'ignore', 'pipe'] });
    run.proc = p; this.run = run;
    p.stdin.on('error', () => {}); p.on('error', (e) => { run.err = e.message; }); p.stderr.on('data', (d) => { run.err = (run.err + d).slice(-500); });
    run.done = new Promise((r) => p.on('close', (code) => { run.closed = true; r(); if (this.on && this.run === run && !run.ending) this.died(run, code); }));
  }
  died(run, code) {
    this.restarts++; this.collect(run); this.log('error', `the stream encoder stopped (${run.err.trim() || code}), starting it again`); this.onEvent({ type: 'encoder', up: false });
    this.run = null; this.again = setTimeout(() => {
      if (!this.on) return;
      const from = run.startT + run.samples / 48; // first moment that is not in a finished piece
      const first = this.ring.length ? Math.max(from, this.ring[0].t) : this.next;
      this.spawn(first);
      for (const f of this.ring) { const skip = Math.round((first - f.t) * 48); if (skip >= 960) continue; this.run.proc.stdin.write(skip > 0 ? f.b.subarray(skip * 4) : f.b); }
    }, this.backoff); this.backoff = Math.min(this.backoff * 2, 5000);
  }
  /** One 20 ms frame that belongs to wall time t. */
  write(frame, t) {
    if (!this.on) return;
    if (Math.abs(t - this.next) > 1) { this.log('warn', `stream clock moved ${Math.round(t - this.next)} ms`); const r = this.run; if (r) { r.ending = true; r.proc.stdin.end(); r.done.then(() => this.collect(r)); } this.ring = []; this.run = null; clearTimeout(this.again); this.spawn(t); }
    this.next = t + FRAME_MS;
    const b = Buffer.from(frame.buffer, frame.byteOffset, FRAME_BYTES); this.ring.push({ t, b }); if (this.ring.length > KEEP_FRAMES) this.ring.shift();
    const p = this.run?.proc; if (!p || this.run.closed) return;
    if (p.stdin.writableLength > FRAME_BYTES * 50 * 5) { this.run.err = 'it stopped taking sound'; p.kill('SIGKILL'); return; }
    p.stdin.write(b);
  }
  poll() {
    const r = this.run; if (r) this.collect(r);
    const now = Date.now(); while (this.old.length && now - this.old[0].at > 60000) { const o = this.old.shift(); fs.rmSync(path.join(this.hi, o.name), { force: true }); this.sink.del('hls/hi/' + o.name); }
  }
  /** Take in the pieces ffmpeg has finished since last time. */
  collect(run) {
    let text; try { text = fs.readFileSync(run.raw, 'utf8'); } catch { return; }
    let dur = 0, fresh = false;
    for (const line of text.split('\n')) {
      if (line.startsWith('#EXTINF:')) dur = parseFloat(line.slice(8));
      else if (line.startsWith('seg_')) {
        const n = Number(SEG_RE.exec(line)[1]); if (n < run.n) continue;
        const samples = Math.round(dur * 48000); this.segs.push({ name: line.trim(), dur, t: run.startT + run.samples / 48, disc: n === 0 && this.seenRun, seq: this.seq + this.segs.length });
        if (n === 0) this.seenRun = true; run.samples += samples; run.n = n + 1; fresh = true;
        if (!this.sink.local) this.sink.put('hls/hi/' + line.trim(), fs.readFileSync(path.join(this.hi, line.trim())));
      }
    }
    if (!fresh) return;
    this.backoff = 100; this.lastSegAt = Date.now(); this.onEvent({ type: 'encoder', up: true });
    while (this.segs.length > this.window) { const s = this.segs.shift(); this.seq++; if (s.disc) this.dseq++; this.old.push({ name: s.name, at: Date.now() }); }
    this.playlist(false);
  }
  playlist(end) {
    const top = Math.max(this.segSeconds, ...this.segs.map((s) => Math.ceil(s.dur - 0.5)));
    const l = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${top}`, `#EXT-X-MEDIA-SEQUENCE:${this.seq}`]; if (this.dseq) l.push(`#EXT-X-DISCONTINUITY-SEQUENCE:${this.dseq}`); l.push('#EXT-X-INDEPENDENT-SEGMENTS');
    for (const s of this.segs) { if (s.disc) l.push('#EXT-X-DISCONTINUITY'); l.push(`#EXT-X-PROGRAM-DATE-TIME:${new Date(Math.round(s.t)).toISOString()}`, `#EXTINF:${s.dur.toFixed(6)},`, s.name); }
    if (end) l.push('#EXT-X-ENDLIST');
    const text = l.join('\n') + '\n'; writeAtomic(path.join(this.hi, 'index.m3u8'), text); this.sink.put('hls/hi/index.m3u8', text);
  }
  async stop() {
    if (!this.on) return; this.on = false; clearTimeout(this.again); clearInterval(this.timer); const r = this.run;
    if (r && !r.closed) { r.ending = true; r.proc.stdin.end(); const k = setTimeout(() => r.proc.kill('SIGKILL'), 3000); await r.done; clearTimeout(k); }
    if (r) this.collect(r); if (this.segs.length) this.playlist(true);
    this.run = null; this.ring = [];
  }
}
