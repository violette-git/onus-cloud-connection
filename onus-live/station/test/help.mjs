import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { OggDemuxer } from '../src/ogg.mjs';
import { pack, unpack, T } from '../src/proto.mjs';
import { createStation } from '../src/app.mjs';

export const FF = process.env.FFMPEG || '/usr/local/bin/ffmpeg';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'station-'));
export async function until(fn, ms = 10000, what = 'it') { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('waited too long for ' + what); await sleep(20); } }
export function ff(args) { const r = spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 1 << 30 }); if (r.status !== 0) throw new Error(String(r.stderr)); return r.stdout; }

/** 20 ms pcm frames of a stereo sine. */
export function tone(hz, amp = 0.25, frames = 50) { const out = []; for (let f = 0; f < frames; f++) { const a = new Int16Array(1920); for (let i = 0; i < 960; i++) { const v = Math.round(Math.sin(2 * Math.PI * hz * (f * 960 + i) / 48000) * amp * 32767); a[2 * i] = a[2 * i + 1] = v; } out.push(Buffer.from(a.buffer)); } return out; }
export function opusPackets(hz, sec, dir, amp = 0.25) { const f = path.join(dir, `o${hz}-${sec}.opus`); ff(['-f', 'lavfi', '-i', `sine=${hz}:r=48000:d=${sec},volume=${amp * 8}`, '-ac', '2', '-c:a', 'libopus', '-b:a', '128k', '-page_duration', '20000', f]); const p = []; new OggDemuxer((x) => p.push(x)).push(fs.readFileSync(f)); return p; }

/** Level in dB of one tone in s16 stereo samples (Int16Array), left side. 0 dB = full scale sine. */
export function level(pcm, hz, from, n) { const w = 2 * Math.PI * hz / 48000, c = 2 * Math.cos(w); let a = 0, b = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); const x = (pcm[2 * (from + i)] || 0) / 32768 * h + c * a - b; b = a; a = x; } const p = Math.sqrt(Math.max(0, a * a + b * b - c * a * b)) * 4 / n; return p < 1e-6 ? -120 : 20 * Math.log10(p); }
export const asInt16 = (b) => new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));

/** Three 8 second songs, each its own tone, going round. */
export function songList(dir, tones = [300, 440, 600], sec = 8) {
  const items = tones.map((hz, i) => { const file = path.join(dir, `song${hz}.flac`); if (!fs.existsSync(file)) ff(['-f', 'lavfi', '-i', `sine=${hz}:r=48000:d=${sec},volume=2`, '-ac', '2', file]); return { id: 's' + hz, title: 'Song ' + hz, artist: 'Tone', duration_ms: sec * 1000, file, hz, i }; });
  const f = path.join(dir, 'schedule.json'); fs.writeFileSync(f, JSON.stringify({ loop: true, epoch_ms: 0, items })); return { file: f, items, toneAt: (t) => tones[Math.floor((t % (tones.length * sec * 1000)) / (sec * 1000))] };
}
export async function station(o = {}, dir = tmp()) {
  const list = o.list || songList(dir), prog = [];
  const st = await createStation({ port: 0, host: '127.0.0.1', dataDir: path.join(dir, 'data'), ffmpeg: FF, scheduleFile: list.file, adminToken: 'test-token', allowNoOrigin: true, delaySec: 2, jitterMs: 500, leadMs: 0, preRollSec: 5, tailSec: 4, windowSegments: 100, segSeconds: 2,
    log: (l, m) => { if (process.env.VERBOSE) console.log(l, m); }, onProgram: (f, t) => prog.push({ t, f }), ...o });
  await st.start(); st.dir = dir; st.list = list; st.prog = prog;
  /** Program samples between two wall times. */
  st.span = (a, b) => { const fr = prog.filter((x) => x.t >= a && x.t < b), out = new Int16Array(fr.length * 1920); fr.forEach((x, i) => out.set(x.f, i * 1920)); return out; };
  st.lev = (hz, at, ms = 100) => { const s = st.span(at, at + ms); return level(s, hz, 0, s.length / 2); };
  return st;
}
/** A made up page: guest or owner, sending real time sound. */
export class Client {
  constructor(st, o) { Object.assign(this, { st, role: 'guest', codec: 'pcm', monitor: 'none', user: 'u1', seq: 0, msgs: [], mon: [] }, o); }
  async open(key) {
    this.key = key || (await this.askKey()).key; this.ws = new WebSocket(`ws://127.0.0.1:${this.st.port}/live`); this.closed = new Promise((r) => this.ws.on('close', (c) => { this.code = c; clearInterval(this.pump); r(c); }));
    this.ws.on('error', () => {}); this.ws.on('message', (d, bin) => { if (bin) this.mon.push(unpack(d)); else { const m = JSON.parse(d); if (m.t === 'state') this.state = m; else this.msgs.push(m); } });
    await new Promise((r, n) => { this.ws.on('open', r); this.ws.on('error', n); });
    this.send({ t: 'hello', key: this.key, show: this.show, role: this.role, codec: this.codec, monitor: this.monitor }); return this;
  }
  async askKey() { const r = await fetch(`http://127.0.0.1:${this.st.port}/api/keys`, { method: 'POST', headers: { authorization: 'Bearer test-token' }, body: JSON.stringify({ show: this.show, user: this.user, role: this.role }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; }
  send(o) { this.ws.send(JSON.stringify(o)); }
  got(t, ms = 5000) { return until(() => this.msgs.find((m) => m.t === t), ms, 'message ' + t); }
  async join() { await this.open(); await this.got('welcome'); this.send({ t: 'join' }); await this.got('joined'); return this; }
  /** src(i) gives packet i or null for a lost one. */
  play(src) { this.src = src; if (this.pump) return; const t0 = Date.now() - this.seq * 20; const type = this.codec === 'pcm' ? T.PCM : T.OPUS; this.pump = setInterval(() => { while (this.seq * 20 <= Date.now() - t0) { const p = this.src(this.seq); if (p && this.ws.readyState === 1) this.ws.send(pack(type, this.seq, Date.now(), p)); this.seq++; } }, 10); }
  mute() { this.src = () => null; }
}
export const loop = (a) => (i) => a[i % a.length];
/** Decode the finished playlist. Gives { pcm, start } where start is the wall time of the first sample. */
export function readHls(dir) { const f = path.join(dir, 'data/stream/hls/hi/index.m3u8'), text = fs.readFileSync(f, 'utf8'); return { text, start: Date.parse(/PROGRAM-DATE-TIME:(.*)/.exec(text)[1]), pcm: asInt16(ff(['-i', f, '-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1'])) }; }
/** Longest run of near silence, in ms. */
export function longestGap(pcm, db = -45) { const th = 32768 * Math.pow(10, db / 20); let run = 0, max = 0; for (let i = 0; i < pcm.length; i += 2) { if (Math.abs(pcm[i]) < th) { if (++run > max) max = run; } else run = 0; } return max / 48; }
export function peak(pcm) { let p = 0; for (const x of pcm) { const a = Math.abs(x); if (a > p) p = a; } return p / 32768; }
