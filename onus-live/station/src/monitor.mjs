// What one guest hears, sent back over their socket: opus packets made by one ffmpeg, or plain pcm.
import { spawn } from 'node:child_process';
import { OggDemuxer } from './ogg.mjs';
import { pack, T } from './proto.mjs';
import { FRAME_BYTES } from './dsp.mjs';

export class Monitor {
  constructor({ codec = 'opus', bitrate = '96k', ffmpeg = 'ffmpeg', send, live, log = () => {} }) { Object.assign(this, { codec, bitrate, ffmpeg, send, live, log }); this.seq = 0; this.gain = 1; this.on = codec !== 'none'; if (codec === 'opus') this.spawn(); }
  spawn() {
    const p = spawn(this.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-fflags', 'nobuffer', '-probesize', '32', '-analyzeduration', '0', '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', 'pipe:0',
      '-c:a', 'libopus', '-b:a', this.bitrate, '-frame_duration', '20', '-application', 'audio', '-page_duration', '20000', '-flush_packets', '1', '-f', 'ogg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'] });
    this.proc = p; const d = new OggDemuxer((pkt) => this.send(pack(T.MON_OPUS, this.seq++, Date.now(), pkt)));
    p.stdout.on('data', (b) => d.push(b)); p.stdin.on('error', () => {}); p.on('error', () => {});
    p.on('close', () => { if (this.proc !== p) return; this.proc = null; if (this.on) { this.log('warn', 'the guest\'s return sound stopped, starting it again'); setTimeout(() => this.on && this.spawn(), 300); } });
  }
  write(frame) {
    if (!this.on) return; const b = Buffer.from(frame.buffer, frame.byteOffset, FRAME_BYTES);
    if (this.codec === 'pcm') this.send(pack(T.MON_PCM, this.seq++, Date.now(), b));
    else if (this.proc && this.proc.stdin.writableLength < FRAME_BYTES * 50) this.proc.stdin.write(b);
  }
  stop() { this.on = false; const p = this.proc; this.proc = null; try { p?.kill('SIGKILL'); } catch { /* gone */ } }
}
