/**
 * The smaller copy of a song file for phones and cars: about 128 kbps MP3, stereo at 44.1 kHz when
 * possible, made on this device before upload (nothing is sent anywhere to be converted).
 *
 * - An MP3 that already averages 160 kbps or less is used as it is (no second file).
 * - Otherwise the page decodes the file with the Web Audio API (resampled to 44.1 kHz, mixed down to
 *   stereo only when it has more than two channels) and a Web Worker encodes it with lamejs.
 */
export const CAR_KBPS = 128;
/** An MP3 at or under this average bitrate is small enough to play in cars as it is. */
export const CAR_REUSE_MAX_KBPS = 160;
const SAMPLE_RATE = 44100;

export type CarCopyResult =
  | { kind: "copy"; blob: Blob }
  | { kind: "reuse" }
  | { kind: "failed"; reason: string };

/** Average bitrate of a file in kbps, from its size and play length (tags count too, so this errs high). */
export function averageKbps(bytes: number, seconds: number): number {
  return seconds > 0 ? (bytes * 8) / seconds / 1000 : Infinity;
}

export function isMp3(file: File): boolean {
  return /\.mp3$/i.test(file.name) || file.type === "audio/mpeg" || file.type === "audio/mp3";
}

/** True when the original can play in cars as it is. */
export function canReuse(file: File, seconds: number | null): boolean {
  // a little room for ID3 tags and cover art
  return isMp3(file) && seconds !== null && averageKbps(file.size, seconds) <= CAR_REUSE_MAX_KBPS + 5;
}

type Stage = "reading" | "encoding";

/** Two channels at most: a 5.1 or other many-channel file is mixed down to stereo. */
function channelsOf(buf: AudioBuffer): Float32Array[] {
  const n = buf.numberOfChannels;
  if (n <= 2) {
    const out: Float32Array[] = [];
    for (let c = 0; c < n; c++) {
      const a = new Float32Array(buf.length);
      buf.copyFromChannel(a, c);
      out.push(a);
    }
    return out;
  }
  const l = new Float32Array(buf.length);
  const r = new Float32Array(buf.length);
  const tmp = new Float32Array(buf.length);
  for (let c = 0; c < n; c++) {
    buf.copyFromChannel(tmp, c);
    const toLeft = c % 2 === 0;
    for (let i = 0; i < tmp.length; i++) {
      if (toLeft) l[i] = (l[i] ?? 0) + (tmp[i] ?? 0) / Math.ceil(n / 2);
      else r[i] = (r[i] ?? 0) + (tmp[i] ?? 0) / Math.floor(n / 2);
    }
  }
  return [l, r];
}

/**
 * Makes the car copy. onProgress gets the stage and, while encoding, a fraction from 0 to 1.
 * Never throws: a device that cannot decode or encode the file gets { kind: "failed" } and the
 * original is sent alone (the app then plays the original).
 */
export async function makeCarCopy(
  file: File,
  seconds: number | null,
  onProgress?: (stage: Stage, fraction: number) => void,
): Promise<CarCopyResult> {
  if (canReuse(file, seconds)) return { kind: "reuse" };
  if (typeof window === "undefined" || typeof Worker === "undefined") return { kind: "failed", reason: "This browser cannot make the copy." };
  const Offline = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Offline) return { kind: "failed", reason: "This browser cannot make the copy." };
  try {
    onProgress?.("reading", 0);
    const data = await file.arrayBuffer();
    const ctx = new Offline(2, SAMPLE_RATE, SAMPLE_RATE);
    const decoded = await ctx.decodeAudioData(data);
    const channels = channelsOf(decoded);
    onProgress?.("encoding", 0);
    const mp3 = await new Promise<Uint8Array>((resolve, reject) => {
      const worker = new Worker(new URL("./encode.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<{ type: string; fraction?: number; mp3?: Uint8Array; message?: string }>) => {
        const m = e.data;
        if (m.type === "progress") onProgress?.("encoding", m.fraction ?? 0);
        else if (m.type === "done" && m.mp3) {
          worker.terminate();
          resolve(m.mp3);
        } else if (m.type === "error") {
          worker.terminate();
          reject(new Error(m.message ?? "The copy could not be made."));
        }
      };
      worker.onerror = (err) => {
        worker.terminate();
        reject(new Error(err.message || "The copy could not be made."));
      };
      worker.postMessage({ channels, sampleRate: decoded.sampleRate, kbps: CAR_KBPS }, channels.map((c) => c.buffer));
    });
    onProgress?.("encoding", 1);
    return { kind: "copy", blob: new Blob([mp3 as BlobPart], { type: "audio/mpeg" }) };
  } catch (err) {
    return { kind: "failed", reason: err instanceof Error ? err.message : "The copy could not be made." };
  }
}
