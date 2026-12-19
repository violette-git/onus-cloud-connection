/**
 * Web Worker: encodes decoded audio (Float32 PCM, 44.1 kHz, one or two channels) to a constant
 * 128 kbps MP3 with lamejs, posting progress as it goes. The page decodes the file (Web Audio is not
 * available in workers) and transfers the channel data here, so the page stays responsive.
 *
 * In:  { channels: Float32Array[], sampleRate: number, kbps: number }
 * Out: { type: "progress", fraction } ... then { type: "done", mp3: Uint8Array } or { type: "error", message }
 */
import { Mp3Encoder } from "@breezystack/lamejs";

interface EncodeRequest {
  channels: Float32Array[];
  sampleRate: number;
  kbps: number;
}

const BLOCK = 1152 * 20;

function toInt16(src: Float32Array, from: number, to: number): Int16Array {
  const out = new Int16Array(to - from);
  for (let i = from; i < to; i++) {
    const v = Math.max(-1, Math.min(1, src[i] ?? 0));
    out[i - from] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return out;
}

self.onmessage = (e: MessageEvent<EncodeRequest>) => {
  try {
    const { channels, sampleRate, kbps } = e.data;
    const left = channels[0];
    if (!left) throw new Error("No audio to encode.");
    const right = channels.length > 1 ? channels[1] : undefined;
    const enc = new Mp3Encoder(right ? 2 : 1, sampleRate, kbps);
    const parts: Uint8Array[] = [];
    let size = 0;
    let lastPost = 0;
    for (let at = 0; at < left.length; at += BLOCK) {
      const end = Math.min(left.length, at + BLOCK);
      const chunk = right ? enc.encodeBuffer(toInt16(left, at, end), toInt16(right, at, end)) : enc.encodeBuffer(toInt16(left, at, end));
      if (chunk.length) {
        parts.push(new Uint8Array(chunk));
        size += chunk.length;
      }
      const fraction = end / left.length;
      if (fraction - lastPost >= 0.02) {
        lastPost = fraction;
        self.postMessage({ type: "progress", fraction });
      }
    }
    const tail = enc.flush();
    if (tail.length) {
      parts.push(new Uint8Array(tail));
      size += tail.length;
    }
    const mp3 = new Uint8Array(size);
    let at = 0;
    for (const p of parts) {
      mp3.set(p, at);
      at += p.length;
    }
    (self as unknown as Worker).postMessage({ type: "done", mp3 }, [mp3.buffer]);
  } catch (err) {
    self.postMessage({ type: "error", message: err instanceof Error ? err.message : "The copy could not be made." });
  }
};
