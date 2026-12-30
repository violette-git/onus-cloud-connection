// The show as it went out: an MP3 at 320k and a JSON list of what played. It hears only the program, so nothing that was dropped is in it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { FRAME_BYTES } from './dsp.mjs';
import { writeAtomic } from './hls.mjs';

export class Recorder {
  constructor({ dir, ffmpeg = 'ffmpeg', log = () => {}, sink = null }) { Object.assign(this, { dir, ffmpeg, log, sink: sink && !sink.local ? sink : null }); this.cur = null; }
  start(show, t) {
    if (this.cur) this.finish(); fs.mkdirSync(this.dir, { recursive: true });
    const base = `${new Date(t).toISOString().slice(0, 19).replace(/[:T]/g, '-')}-${String(show.id).replace(/[^\w-]/g, '')}`;
    this.cur = { base, show: { id: show.id, title: show.title || '', guest: show.guest }, started_ms: t, frames: 0, part: 0, parts: [], items: [], sent: {}, chunks: 0 }; this.open();
    if (this.sink) { const c = this.cur; c.timer = setInterval(() => this.ship(c), 10000); }
  }
  open() {
    const c = this.cur; c.part++; const name = c.part === 1 ? `${c.base}.mp3` : `${c.base}-part${c.part}.mp3`; c.parts.push({ file: name, from_ms: Math.round(c.frames * 20) });
    const p = spawn(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0', '-c:a', 'libmp3lame', '-b:a', '320k', path.join(this.dir, name)], { stdio: ['pipe', 'ignore', 'ignore'] });
    c.proc = p; p.stdin.on('error', () => {}); p.on('error', () => {}); c.done = new Promise((r) => p.on('close', () => { r(); if (this.cur === c && c.proc === p) { this.log('error', 'the recorder stopped, it goes on in a new file'); if (c.part < 20) this.open(); } }));
  }
  write(frame) { const c = this.cur; if (!c) return; c.frames++; if (c.proc.stdin.writable && c.proc.stdin.writableLength < FRAME_BYTES * 500) c.proc.stdin.write(Buffer.from(frame.buffer, frame.byteOffset, FRAME_BYTES)); }
  /** Send the recording on in pieces as it grows, so a machine that goes away loses seconds, not the show. An MP3 can be joined by putting the pieces end to end. */
  ship(c, last = false) {
    for (const p of c.parts) { let fd; try { fd = fs.openSync(path.join(this.dir, p.file), 'r'); for (;;) { const at = c.sent[p.file] || 0, n = Math.min(4 << 20, fs.fstatSync(fd).size - at); if (n <= 0 || (n < 1 << 20 && !last)) break; const b = Buffer.alloc(n), got = fs.readSync(fd, b, 0, n, at); c.sent[p.file] = at + got; this.sink.put(`recordings/${c.base}/${String(++c.chunks).padStart(5, '0')}.mp3`, b.subarray(0, got)); } } catch { /* not there yet */ } finally { if (fd !== undefined) fs.closeSync(fd); } }
  }
  /** Something new is on the air: { kind, id, title, artist }. */
  note(item, t) { const c = this.cur; if (!c) return; c.items.push({ at_ms: Math.max(0, Math.round(t - c.started_ms)), started_at: Math.round(t), ...item }); this.save(c); }
  save(c) { const { base, show, started_ms, parts, items, frames } = c; try { writeAtomic(path.join(this.dir, base + '.json'), JSON.stringify({ show, started_ms, length_ms: frames * 20, files: parts, items }, null, 1)); this.sink?.put(`recordings/${base}/show.json`, JSON.stringify({ show, started_ms, length_ms: frames * 20, chunks: c.chunks, finished: !!c.finished, items })); } catch (e) { this.log('error', 'recording list: ' + e.message); } }
  async finish() { const c = this.cur; if (!c) return null; this.cur = null; this.save(c); c.proc.stdin.end(); await c.done; c.finished = true; clearInterval(c.timer); if (this.sink) this.ship(c, true); this.save(c); return path.join(this.dir, c.parts[0].file); }
}
