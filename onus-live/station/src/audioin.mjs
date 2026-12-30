// One live connection's sound: packets in (opus or pcm, any order, some late or lost), steady 20 ms frames out.
// packets -> put back in order -> decode (one ffmpeg per opus connection) -> short fades round holes -> pull() once per 20 ms
import { spawn } from 'node:child_process';
import { FRAME_BYTES, FRAME_LEN, FRAME_SAMPLES, FRAME_MS, rampSpan, measure, toDb } from './dsp.mjs';
import { OggOpusMuxer, opusSamples } from './ogg.mjs';

const DECODE_LEAD_MS = 400;  // a hole is given up on this long before it is due, so the decoder has time
const FADE = 240;            // 5 ms fade on each side of a hole
const SILENCE_PCM = Buffer.alloc(FRAME_BYTES);

export class AudioIn {
  constructor({ codec, jitterMs = 1500, ffmpeg = 'ffmpeg', opusDecoder = 'libopus', log = () => {}, now = Date.now }) {
    Object.assign(this, { codec, jitterMs, ffmpeg, opusDecoder, log, now });
    this.wait = new Map();      // seq -> payload, not yet decoded
    this.info = [];             // { seq, lost } for each frame handed to the decoder, in order
    this.fifo = [];             // { seq, pcm, lost } ready to play
    this.held = null;           // the newest decoded frame, kept back until we know if a hole follows it
    this.nextSeq = null; this.maxSeq = -1; this.playSeq = null; this.offset = 0; this.startAt = null;
    this.lastPacketAt = 0; this.lateRun = 0; this.closed = false; this.dead = false;
    this.stats = { got: 0, lost: 0, late: 0, slips: 0, rebuilds: 0, decoderRestarts: 0 };
    this.win = []; this.depthTarget = null; this.depthMax = -1e9; this.depthN = 0; this.fix = 0;
    this.lastPayload = null; this.sq = new Float64Array(50); this.sqi = 0; this.db = -120; this.peak = -120;
    if (codec === 'opus') this.startDecoder();
  }

  startDecoder() {
    this.mux = new OggOpusMuxer(2); this.rest = Buffer.alloc(0);
    const p = spawn(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-fflags', 'nobuffer', '-flags', 'low_delay', '-probesize', '32', '-analyzeduration', '0', '-f', 'ogg',
      '-c:a', this.opusDecoder, '-i', 'pipe:0', '-f', 's16le', '-ar', '48000', '-ac', '2', '-flush_packets', '1', 'pipe:1'], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = p; let err = '';
    p.stdin.on('error', () => {}); p.stderr.on('data', (d) => { err = (err + d).slice(-400); }); p.on('error', (e) => { err = e.message; });
    p.stdout.on('data', (d) => { if (this.proc === p) this.decoded(d); });
    p.on('close', () => {
      if (this.proc !== p) return; this.proc = null; if (this.closed || this.dead) return;
      this.stats.decoderRestarts++; this.log('warn', 'guest decoder stopped, starting it again: ' + err.trim());
      for (const f of this.info.splice(0)) this.enqueue({ seq: f.seq, pcm: new Int16Array(FRAME_LEN), lost: true }); // what it still held is a hole
      setTimeout(() => { if (!this.dead && !this.closed) this.startDecoder(); }, 200);
    });
    p.stdin.write(this.mux.header());
  }
  decoded(d) {
    let b = this.rest.length ? Buffer.concat([this.rest, d]) : d, o = 0;
    for (; b.length - o >= FRAME_BYTES; o += FRAME_BYTES) {
      const f = this.info.shift(); if (!f) continue;
      const pcm = new Int16Array(FRAME_LEN); Buffer.from(pcm.buffer).set(b.subarray(o, o + FRAME_BYTES));
      this.enqueue({ seq: f.seq, pcm, lost: f.lost });
    }
    this.rest = Buffer.from(b.subarray(o));
  }
  /** Fades round holes need to know the next frame, so one frame is always kept back. */
  enqueue(f) {
    const h = this.held;
    if (f.lost) { f.pcm.fill(0); if (h && !h.lost) rampSpan(h.pcm, FRAME_SAMPLES - FADE, FRAME_SAMPLES, 1, 0); }
    else if (!h || h.lost) rampSpan(f.pcm, 0, FADE, 0, 1);
    if (h) this.fifo.push(h);
    this.held = f;
  }

  /** One packet from the socket. False when the packet is not acceptable. */
  push(seq, payload) {
    if (this.closed || this.dead) return false;
    if (this.codec === 'pcm' ? payload.length !== FRAME_BYTES : (payload.length > 1500 || opusSamples(payload) !== FRAME_SAMPLES)) return false;
    const now = this.now(); this.lastPacketAt = now; this.stats.got++;
    if (this.startAt == null) { this.startAt = now + this.jitterMs; this.nextSeq = this.playSeq = seq; this.maxSeq = seq - 1; }
    const horizon = this.nextSeq;
    if (seq < horizon || seq > horizon + 1500) { // too late, or nonsense far ahead
      this.stats.late++;
      if (++this.lateRun >= 25) this.rebuild(seq, now); else return true;
    } else this.lateRun = 0;
    if (this.wait.has(seq)) return true;
    this.wait.set(seq, Buffer.from(payload)); if (seq > this.maxSeq) this.maxSeq = seq;
    this.drain();
    return true;
  }
  /** Their clock moved (a sleeping laptop, say): start the wait again from this packet. */
  rebuild(seq, now) {
    this.stats.rebuilds++; this.lateRun = 0; this.wait.clear(); this.nextSeq = seq; this.maxSeq = seq - 1;
    this.pendingPlay = { seq, at: now + this.jitterMs }; this.win = []; this.depthTarget = null; this.depthMax = -1e9; this.depthN = 0;
  }
  drain() { while (this.wait.has(this.nextSeq)) { const p = this.wait.get(this.nextSeq); this.wait.delete(this.nextSeq); this.feed(this.nextSeq++, p); } }
  feed(seq, payload) {
    const lost = !payload; if (lost) this.stats.lost++;
    if (this.codec === 'pcm') { const pcm = new Int16Array(FRAME_LEN); if (!lost) Buffer.from(pcm.buffer).set(payload); this.enqueue({ seq, pcm, lost }); return; }
    const body = payload || this.lastPayload; // a hole repeats the last packet to keep the decoder counting; its sound is thrown away
    if (!lost) this.lastPayload = payload;
    if (!this.proc || !body || this.proc.stdin.writableLength > 1e6) { this.enqueue({ seq, pcm: new Int16Array(FRAME_LEN), lost: true }); return; }
    this.info.push({ seq, lost }); this.proc.stdin.write(this.mux.packet(body));
  }

  /** Next 20 ms. { pcm, seq } or null when there is no sound to give (not started, a hole, or the line stalled). */
  pull() {
    const now = this.now();
    if (this.pendingPlay && now >= this.pendingPlay.at) { this.playSeq = this.pendingPlay.seq; this.offset = 0; this.pendingPlay = null; }
    if (this.startAt == null || now < this.startAt || this.playSeq == null) { this.meter(null); return null; }
    if (!this.pendingPlay) {
      const giveUp = this.playSeq + Math.ceil(Math.min(DECODE_LEAD_MS, this.jitterMs / 2) / FRAME_MS); // holes due soon are given up on
      while (this.nextSeq <= giveUp && this.nextSeq <= this.maxSeq) { const p = this.wait.get(this.nextSeq); this.wait.delete(this.nextSeq); this.feed(this.nextSeq++, p || null); }
      while (this.nextSeq < this.playSeq) this.nextSeq++;
      this.drain();
      if (this.held && this.held.seq <= this.playSeq + 1 && this.nextSeq > this.maxSeq) { // nothing follows it: fade it out and let it go
        if (!this.held.lost) rampSpan(this.held.pcm, FRAME_SAMPLES - FADE, FRAME_SAMPLES, 1, 0);
        this.fifo.push(this.held); this.held = null;
      }
    }
    while (this.fifo.length && this.fifo[0].seq < this.playSeq) this.fifo.shift();
    // hold the buffer depth steady against the two sound cards' clocks: one sample more or less in a frame, never audible
    const depth = (this.maxSeq + 1 - this.playSeq) * FRAME_SAMPLES - this.offset;
    if (depth > this.depthMax) this.depthMax = depth;
    if (++this.depthN >= 500) { if (this.depthTarget == null) this.depthTarget = this.depthMax; else { const d = this.depthMax - this.depthTarget; this.fix = Math.abs(d) > 480 ? Math.max(-500, Math.min(500, d)) : 0; } this.depthMax = -1e9; this.depthN = 0; }
    let step = FRAME_SAMPLES; if (this.fix >= 1 && this.fifo.length > 2) { step++; this.fix--; this.stats.slips++; } else if (this.fix <= -1) { step--; this.fix++; this.stats.slips++; }
    const out = this.take(step);
    this.offset += step; while (this.offset >= FRAME_SAMPLES) { this.offset -= FRAME_SAMPLES; this.playSeq++; }
    this.meter(out && out.pcm);
    return out;
  }
  take(step) {
    const a = this.fifo[0], seq = this.playSeq, off = this.offset;
    const at = (s) => (a && a.seq === s ? a : this.fifo[1] && this.fifo[1].seq === s ? this.fifo[1] : null);
    const f0 = at(seq), f1 = at(seq + 1), f2 = step > FRAME_SAMPLES || off ? f1 : null;
    if (!f0 && !f2) return null;
    if (off === 0 && step === FRAME_SAMPLES) return f0 && !f0.lost ? { pcm: f0.pcm, seq } : null;
    if ((!f0 || f0.lost) && (!f2 || f2.lost)) return null;
    const pcm = new Int16Array(FRAME_LEN), rate = step / FRAME_SAMPLES;
    const get = (i, c) => { const f = i < FRAME_SAMPLES ? f0 : f1; return f ? f.pcm[2 * (i % FRAME_SAMPLES) + c] : 0; };
    for (let i = 0; i < FRAME_SAMPLES; i++) { const x = i * rate, k = Math.floor(x), fr = x - k; for (let c = 0; c < 2; c++) { const v = get(off + k, c); pcm[2 * i + c] = fr ? Math.round(v + (get(off + k + 1, c) - v) * fr) : v; } }
    return { pcm, seq };
  }
  meter(pcm) {
    const m = pcm ? measure(pcm) : null; this.peak = m ? m.peak : -120;
    this.sq[this.sqi++ % 50] = m ? m.ms : 0; let s = 0; for (const x of this.sq) s += x; this.db = toDb(Math.sqrt(s / 50));
  }
  /** Milliseconds of sound waiting here. */
  bufferedMs() { return this.playSeq == null ? 0 : Math.max(0, (this.maxSeq + 1 - this.playSeq) * FRAME_MS); }
  /** No more packets will come; pull() may still give what is waiting. */
  close() { this.closed = true; this.drain(); try { this.proc?.stdin.end(); } catch { /* gone */ } }
  get finished() { return this.dead || (this.closed && (this.playSeq == null || this.startAt == null || this.playSeq > this.maxSeq)); }
  kill() { this.dead = this.closed = true; const p = this.proc; this.proc = null; try { p?.kill('SIGKILL'); } catch { /* gone */ } this.fifo = []; this.wait.clear(); this.held = null; }
}
