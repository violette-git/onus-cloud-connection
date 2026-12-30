/* The browser side of a live show: takes the mic or mixer, sends it to the station, plays back what the station sends.
 * const line = new LiveLine({ url, role, show, getKey, onMessage, onState }); await line.capture({ deviceId, music }); line.open();
 * getKey() must fetch a fresh one-time key each time: every connect and every reconnect needs its own. */
const WORKLET = `
class Take extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(1920); this.n = 0; }
  process(i) { const a = i[0], l = a && a[0], r = a && (a[1] || a[0]); for (let k = 0; k < 128; k++) { this.b[this.n++] = l ? l[k] : 0; this.b[this.n++] = r ? r[k] : 0; if (this.n === 1920) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(1920); this.n = 0; } } return true; } }
registerProcessor('take', Take);
class Give extends AudioWorkletProcessor { constructor() { super(); this.q = []; this.at = 0; this.have = 0; this.on = false; this.port.onmessage = (e) => { this.q.push(e.data); this.have += e.data.length / 2; while (this.have > 24000) { const d = this.q.shift(); this.have -= d.length / 2 - this.at / 2; this.at = 0; } }; }
  process(_, o) { const l = o[0][0], r = o[0][1] || l; if (!this.on && this.have > 7200) this.on = true; for (let k = 0; k < l.length; k++) { const c = this.on && this.q[0]; if (!c) { this.on = false; l[k] = r[k] = 0; continue; } l[k] = c[this.at]; r[k] = c[this.at + 1]; this.at += 2; this.have--; if (this.at >= c.length) { this.q.shift(); this.at = 0; } } return true; } }
registerProcessor('give', Give);`;
const HEAD = 13, WAITS = [0, 500, 1000, 2000, 3000, 5000];
export const musicSetup = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } };
export const voiceSetup = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: { ideal: 1 } };
export function rms(f) { let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * f[i]; return 10 * Math.log10(s / f.length + 1e-10); }

export class LiveLine {
  constructor(o) { Object.assign(this, { bitrate: 256000, monitor: 'opus', onMessage() {}, onState() {}, onLevel() {} }, o); this.state = 'closed'; this.tries = 0; this.muted = false; this.sent = 0; this.skipped = 0; this.seq = 0; }
  async audio() {
    if (this.ctx) return; this.ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'playback' });
    const u = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' })); await this.ctx.audioWorklet.addModule(u); URL.revokeObjectURL(u);
    this.give = new AudioWorkletNode(this.ctx, 'give', { numberOfInputs: 0, outputChannelCount: [2] }); this.give.connect(this.ctx.destination);
    this.take = new AudioWorkletNode(this.ctx, 'take', { numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' }); this.take.port.onmessage = (e) => this.frame(e.data);
    const still = this.ctx.createGain(); still.gain.value = 0; this.take.connect(still).connect(this.ctx.destination); // keeps the worklet running
    this.mix = this.ctx.createGain(); this.mix.connect(this.take); this.gain = this.ctx.createGain(); this.gain.gain.value = this.quiet ? 0 : 1; this.gain.connect(this.mix); this.ctx.resume().catch(() => {}); // a browser may wait for the first press: wakeUp()
  }
  wakeUp() { if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {}); }
  /** Mutes what comes in from the mic or mixer. Sound from the page itself goes on. */
  mute(on) { this.quiet = !!on; if (this.gain) this.gain.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, .01); }
  /** Pick what goes out. music: true leaves the sound alone (DJ software, mixer, instruments); false is for a plain voice. */
  async capture({ deviceId, music } = {}) {
    await this.audio(); const old = this.stream;
    const s = await navigator.mediaDevices.getUserMedia({ audio: { ...(music ? musicSetup : voiceSetup), ...(deviceId ? { deviceId: { exact: deviceId } } : {}) } });
    this.node?.disconnect(); old?.getTracks().forEach((t) => t.stop()); this.stream = s; this.node = this.ctx.createMediaStreamSource(s); this.node.connect(this.gain);
    const t = s.getAudioTracks()[0]; t.onended = () => this.onState('mic_lost'); return t.getSettings();
  }
  /** Sound from the page itself (sound buttons, an ONUS song) goes out through here. */
  input() { return this.mix; }
  async pickCodec() {
    const c = { codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: this.bitrate, bitrateMode: 'constant', opus: { frameDuration: 20000, complexity: 9 } };
    try { if (this.force !== 'pcm' && self.AudioEncoder && (await AudioEncoder.isConfigSupported(c)).supported) { this.encConf = c; return 'opus'; } } catch { /* older browser */ } return 'pcm';
  }
  async open() { this.want = true; await this.audio(); this.codec ??= await this.pickCodec(); this.dial(); }
  async dial() {
    if (!this.want || this.ws) return; this.set('connecting'); let key;
    try { key = await this.getKey(); } catch (e) { if (e.final) { this.want = false; return this.set('refused', e.message); } return this.again(); }
    if (!this.want) return; const ws = this.ws = new WebSocket(this.url); ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hello', key, show: this.show, role: this.role, codec: this.codec, monitor: this.monitor === 'opus' && !self.AudioDecoder ? 'pcm' : this.monitor }));
    ws.onmessage = (e) => typeof e.data === 'string' ? this.told(JSON.parse(e.data)) : this.heard(e.data);
    ws.onclose = (e) => { if (this.ws !== ws) return; this.ws = null; this.live = false; this.closeCodec(); if ([4001, 4002].includes(e.code) || !this.want) { this.want = false; this.set('closed', e.reason); } else this.again(); };
  }
  again() { this.set('waiting'); clearTimeout(this.timer); this.timer = setTimeout(() => this.dial(), WAITS[Math.min(this.tries++, WAITS.length - 1)]); }
  told(m) {
    if (m.t === 'welcome') { this.offset = m.now_ms - Date.now(); if (this.role === 'guest') this.tell({ t: 'join' }); else this.ready(); }
    if (m.t === 'joined') this.ready(); if (m.t === 'bye' && m.why !== 'station_restart') this.want = false; if (m.t === 'refused' && ['no_show', 'door_shut'].includes(m.why)) this.want = false; this.onMessage(m);
  }
  ready() {
    this.seq = 0; this.tries = 0; this.live = true; this.t0 = null; if (this.codec === 'opus') { const ws = this.ws; this.enc = new AudioEncoder({ output: (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); this.post(ws, 1, b); }, error: () => { this.codec = 'pcm'; ws.close(); } }); this.enc.configure(this.encConf); }
    if (self.AudioDecoder && this.monitor === 'opus') { this.dec = new AudioDecoder({ output: (a) => { const n = a.numberOfFrames, x = new Float32Array(n * 2), p = new Float32Array(n); for (let c = 0; c < 2; c++) { a.copyTo(p, { planeIndex: Math.min(c, a.numberOfChannels - 1), format: 'f32-planar' }); for (let i = 0; i < n; i++) x[i * 2 + c] = p[i]; } a.close(); this.give.port.postMessage(x, [x.buffer]); }, error: () => { this.dec = null; } }); this.dec.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2 }); }
    this.set('open');
  }
  closeCodec() { for (const k of ['enc', 'dec']) { try { this[k]?.close(); } catch { /* already */ } this[k] = null; } }
  frame(f) {
    let p = 0, d = 0; for (let i = 0; i < 1920; i += 2) { const a = Math.abs(f[i]), b = Math.abs(f[i + 1]), x = f[i] - f[i + 1]; if (a > p) p = a; if (b > p) p = b; d += x * x; } this.peak = 20 * Math.log10(p + 1e-6); this.side = 10 * Math.log10(d / 960 + 1e-10); this.level = rms(f); this.onLevel(this.level); if (this.muted) f.fill(0); if (!this.live || !this.ws || this.deaf) return; // deaf: the sound goes another way (the guest's streaming app)
    if (this.ws.bufferedAmount > 400000) { this.skipped++; this.seq++; return; } // the line is choked: leave a hole rather than fall behind for good
    if (this.codec === 'pcm') { const o = new Int16Array(1920); for (let i = 0; i < 1920; i++) { const v = Math.max(-1, Math.min(1, f[i])); o[i] = v * 32767; } return this.post(this.ws, 2, new Uint8Array(o.buffer)); }
    if (!this.enc) return; this.ts = (this.ts ?? 0) + 20000; const a = new AudioData({ format: 'f32', sampleRate: 48000, numberOfFrames: 960, numberOfChannels: 2, timestamp: this.ts, data: f }); this.enc.encode(a); a.close();
  }
  post(ws, type, bytes) { if (ws !== this.ws || ws.readyState !== 1) return; const b = new Uint8Array(HEAD + bytes.length), v = new DataView(b.buffer); v.setUint8(0, type); v.setUint32(1, this.seq++); v.setBigUint64(5, BigInt(Math.round(Date.now() + (this.offset || 0)))); b.set(bytes, HEAD); ws.send(b); this.sent++; }
  heard(d) {
    const v = new DataView(d), type = v.getUint8(0); if (type === 3 && this.dec) this.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: v.getUint32(1) * 20000, data: new Uint8Array(d, HEAD) }));
    if (type === 4) { const s = new Int16Array(d.slice(HEAD)), x = new Float32Array(s.length); for (let i = 0; i < s.length; i++) x[i] = s[i] / 32768; this.give?.port.postMessage(x, [x.buffer]); }
  }
  tell(m) { if (this.ws?.readyState === 1) { this.ws.send(JSON.stringify(m)); return true; } return false; }
  set(s, why) { this.state = s; this.onState(s, why); }
  close() { this.want = false; clearTimeout(this.timer); this.ws?.close(1000); this.stream?.getTracks().forEach((t) => t.stop()); this.ctx?.close(); this.ctx = null; }
}
