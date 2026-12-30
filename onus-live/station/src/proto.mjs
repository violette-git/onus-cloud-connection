// The binary audio frame on the socket: 1 byte type, 4 byte seq, 8 byte capture time in ms (whole number), payload. Big endian.
export const T = { OPUS: 1, PCM: 2, MON_OPUS: 3, MON_PCM: 4 };
export const HEAD = 13;
export function pack(type, seq, timeMs, payload) {
  const b = Buffer.allocUnsafe(HEAD + payload.length);
  b[0] = type; b.writeUInt32BE(seq >>> 0, 1); b.writeBigUInt64BE(BigInt(Math.max(0, Math.round(timeMs))), 5);
  Buffer.from(payload.buffer, payload.byteOffset, payload.byteLength ?? payload.length).copy(b, HEAD);
  return b;
}
export function unpack(b) {
  if (b.length <= HEAD) return null;
  return { type: b[0], seq: b.readUInt32BE(1), time: Number(b.readBigUInt64BE(5)), payload: b.subarray(HEAD) };
}
