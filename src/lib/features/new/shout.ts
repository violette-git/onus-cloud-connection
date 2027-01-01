/** Voice messages: the sound as a small WAV that every browser and phone can play. */
export const CALL_RATE = 16_000;
export const CALL_MAX_S = 20;
export const NOTE_MAX = 140;
export const TO_MAX = 40;

/** From any rate to CALL_RATE, by the average of what falls together, so nothing hisses. */
export function toRate(input: Float32Array, from: number, to = CALL_RATE): Float32Array {
  if (from === to) return input;
  const step = from / to;
  const out = new Float32Array(Math.floor(input.length / step));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * step);
    const b = Math.max(a + 1, Math.min(input.length, Math.floor((i + 1) * step)));
    let sum = 0;
    for (let k = a; k < b; k++) sum += input[k]!;
    out[i] = sum / (b - a);
  }
  return out;
}
/** Quiet recordings come up to a clear level, loud ones stay as they are. Silence stays silence. */
export function level(samples: Float32Array, target = 0.8): Float32Array {
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak < 0.01 ? 1 : Math.min(8, target / peak);
  return gain <= 1 ? samples : samples.map((s) => s * gain);
}
/** Cuts the silence before the first and after the last sound, with a little room. */
export function trim(samples: Float32Array, rate = CALL_RATE, floor = 0.015): Float32Array {
  let a = 0;
  let b = samples.length - 1;
  while (a < b && Math.abs(samples[a]!) < floor) a++;
  while (b > a && Math.abs(samples[b]!) < floor) b--;
  if (b - a < rate / 4) return samples;
  const room = Math.round(rate * 0.15);
  return samples.slice(Math.max(0, a - room), Math.min(samples.length, b + room));
}
export function wav(samples: Float32Array, rate = CALL_RATE): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(44 + samples.length * 2));
  const v = new DataView(out.buffer);
  const text = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, s)) * 32767), true));
  return out;
}
/** "For Sam, from @kim" and the words under a song on the air. */
export function shoutLine(s: { kind: string; from: string | null; to: string | null }): string {
  const from = s.from ? `@${s.from}` : "a listener";
  if (s.kind === "call") return s.to ? `${from} called in, for ${s.to}` : `${from} called in`;
  return s.to ? `For ${s.to}, from ${from}` : `A dedication from ${from}`;
}
export const STATE_WORD: Record<string, string> = { waiting: "Waiting for a yes", approved: "Says yes, waiting for its turn", declined: "Not this time" };
