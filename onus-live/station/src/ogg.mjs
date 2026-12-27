// Smallest possible Ogg Opus writer and reader, so ffmpeg can decode and encode single 20 ms packets through pipes.
const TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) { let r = i << 24; for (let j = 0; j < 8; j++) r = (r & 0x80000000) ? ((r << 1) ^ 0x04c11db7) : (r << 1); TABLE[i] = r >>> 0; }
export function oggCrc(buf) { let c = 0; for (let i = 0; i < buf.length; i++) c = ((c << 8) ^ TABLE[((c >>> 24) ^ buf[i]) & 0xff]) >>> 0; return c; }

export class OggOpusMuxer {
  constructor(channels = 2, serial = (Math.random() * 0xffffffff) >>> 0) { this.channels = channels; this.serial = serial; this.seq = 0; this.granule = 0n; }
  page(packet, granule, flags = 0) {
    const segs = Math.floor(packet.length / 255) + 1;
    if (segs > 255) throw new Error('packet too big for one page');
    const b = Buffer.alloc(27 + segs + packet.length);
    b.write('OggS', 0, 'latin1'); b[4] = 0; b[5] = flags; b.writeBigUInt64LE(granule, 6); b.writeUInt32LE(this.serial, 14); b.writeUInt32LE(this.seq++, 18); b[26] = segs;
    b.fill(255, 27, 27 + segs - 1); b[26 + segs] = packet.length % 255;
    Buffer.from(packet.buffer, packet.byteOffset, packet.length).copy(b, 27 + segs);
    b.writeUInt32LE(oggCrc(b), 22);
    return b;
  }
  /** The two header pages. Pre-skip 0, so output sample n always belongs to packet n / 960. */
  header() {
    const h = Buffer.alloc(19); h.write('OpusHead', 0, 'latin1'); h[8] = 1; h[9] = this.channels; h.writeUInt16LE(0, 10); h.writeUInt32LE(48000, 12);
    const v = Buffer.from('onus'), t = Buffer.alloc(16 + v.length); t.write('OpusTags', 0, 'latin1'); t.writeUInt32LE(v.length, 8); v.copy(t, 12);
    return Buffer.concat([this.page(h, 0n, 2), this.page(t, 0n)]);
  }
  packet(p, samples = 960) { this.granule += BigInt(samples); return this.page(p, this.granule); }
}

/** Feed bytes, get opus packets back (headers left out). */
export class OggDemuxer {
  constructor(onPacket) { this.on = onPacket; this.buf = Buffer.alloc(0); this.part = []; }
  push(d) {
    let b = this.buf.length ? Buffer.concat([this.buf, d]) : d, o = 0;
    while (b.length - o >= 27) {
      if (b.toString('latin1', o, o + 4) !== 'OggS') { const n = b.indexOf('OggS', o + 1, 'latin1'); if (n < 0) { o = Math.max(o, b.length - 3); break; } o = n; continue; }
      const segs = b[o + 26]; if (b.length - o < 27 + segs) break;
      let len = 0; for (let i = 0; i < segs; i++) len += b[o + 27 + i];
      if (b.length - o < 27 + segs + len) break;
      let p = o + 27 + segs;
      for (let i = 0; i < segs; i++) {
        const l = b[o + 27 + i]; this.part.push(b.subarray(p, p + l)); p += l;
        if (l < 255) { const pkt = Buffer.concat(this.part); this.part = []; const m = pkt.toString('latin1', 0, 8); if (m !== 'OpusHead' && m !== 'OpusTags') this.on(pkt); }
      }
      o = p;
    }
    this.buf = Buffer.from(b.subarray(o));
  }
}

/** Samples per channel (48 kHz) held by one opus packet, 0 for junk. RFC 6716 section 3.1. */
export function opusSamples(p) {
  if (!p || !p.length) return 0;
  const cfg = p[0] >> 3, code = p[0] & 3;
  const size = cfg < 12 ? [480, 960, 1920, 2880][cfg & 3] : cfg < 16 ? [480, 960][cfg & 1] : [120, 240, 480, 960][cfg & 3];
  const n = code === 0 ? 1 : code < 3 ? 2 : p.length > 1 ? p[1] & 63 : 0;
  return size * n;
}
