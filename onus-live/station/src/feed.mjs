// A guest's own streaming app (OBS and the like). They send to an address with a key, a relay takes it in, and this fetches the
// sound from the relay: only the sound, steady 20 ms pieces, and it keeps trying for as long as the show lasts. The address holds a secret: never log it.
import { spawn } from 'node:child_process';
import { FRAME_BYTES } from './dsp.mjs';

const QUIET_MS = 2500, SETTLE_MS = 1000; // no data for this long = gone; the pile that a relay hands over at the start is thrown away
export class Feed {
  constructor({ url, ffmpeg = 'ffmpeg', log = () => {}, onFrame, onDown, protocols = 'rtmp,rtmps,tcp,tls,crypto', retryMs = 2000 }) {
    Object.assign(this, { url, ffmpeg, log, onFrame, onDown, protocols, retryMs, up: false, stopped: false, why: 'waiting', seq: 0, rest: Buffer.alloc(0) });
    this.watch = setInterval(() => { if (this.up && Date.now() - this.at > QUIET_MS) { this.down('waiting'); this.proc?.kill('SIGKILL'); } }, 200); // and a fresh start: their app begins its clock at zero again when it comes back
    this.dial();
  }
  dial() {
    if (this.stopped) return; this.first = null; this.rest = Buffer.alloc(0); let err = '';
    const p = this.proc = spawn(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-protocol_whitelist', this.protocols, '-rw_timeout', '10000000', '-fflags', 'nobuffer', '-analyzeduration', '3000000', '-i', this.url,
      '-map', '0:a:0', '-af', 'aresample=48000:async=1000:first_pts=0', '-ac', '2', '-f', 's16le', '-flush_packets', '1', 'pipe:1'], { stdio: ['ignore', 'pipe', 'pipe'] });
    p.stderr.on('data', (d) => { err = (err + d).slice(-600); }); p.on('error', (e) => { err = e.message; this.log('error', 'the sound reader did not start: ' + e.code); });
    p.stdout.on('data', (d) => { if (this.proc === p && !this.stopped) this.took(d); });
    p.on('close', () => { if (this.proc !== p) return; this.proc = null; this.down(/matches no streams/.test(err) ? 'no_sound' : 'waiting'); if (!this.stopped) this.timer = setTimeout(() => this.dial(), this.retryMs); });
  }
  took(d) {
    this.at = Date.now(); this.first ??= this.at; if (!this.up && this.at - this.first < SETTLE_MS) return;
    this.up = true; this.why = 'on'; let b = this.rest.length ? Buffer.concat([this.rest, d]) : d, o = 0;
    for (; b.length - o >= FRAME_BYTES; o += FRAME_BYTES) this.onFrame(this.seq++, b.subarray(o, o + FRAME_BYTES));
    this.rest = Buffer.from(b.subarray(o));
  }
  down(why) { this.why = why; if (!this.up) return; this.up = false; this.first = null; this.rest = Buffer.alloc(0); this.onDown(); }
  stop() { if (this.stopped) return; this.stopped = true; clearInterval(this.watch); clearTimeout(this.timer); const p = this.proc; this.proc = null; try { p?.kill('SIGKILL'); } catch { /* gone */ } this.down('waiting'); }
}
