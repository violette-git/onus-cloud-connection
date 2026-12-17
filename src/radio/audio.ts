/**
 * Late Night Radio: what kind of audio file an upload really is (by its first bytes, never by its
 * name or the browser's word), and how long it plays. Pure functions, used by the Pages worker and
 * by scripts/radio-test.mjs.
 *
 * Accepted: MP3 (MPEG audio layer III, with or without an ID3v2 tag) and M4A (an MP4 file with a
 * sound track and no video track).
 */

export const RADIO_MAX_BYTES = 20 * 1024 * 1024;
export const RADIO_MIN_BYTES = 8 * 1024;
export const RADIO_MIN_MS = 30_000;
export const RADIO_MAX_MS = 600_000;

export type RadioAudioType = "audio/mpeg" | "audio/mp4";

export interface AudioInfo {
  type: RadioAudioType;
  ext: "mp3" | "m4a";
  /** Play length in milliseconds, or null when the file does not say. */
  durationMs: number | null;
  /** True when the length comes from the file's own count (MP4 header, MP3 Xing/Info/VBRI frame count); false for a constant-bitrate estimate. */
  exact: boolean;
}

const byte = (b: Uint8Array, i: number): number => b[i] ?? 0;
const ascii = (b: Uint8Array, at: number, n: number): string => {
  let s = "";
  for (let i = 0; i < n && at + i < b.length; i++) s += String.fromCharCode(byte(b, at + i));
  return s;
};
const u32 = (b: Uint8Array, at: number): number => ((byte(b, at) << 24) >>> 0) + (byte(b, at + 1) << 16) + (byte(b, at + 2) << 8) + byte(b, at + 3);

/* ---------------------------------------------------------------- MP3 */

const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

interface MpegFrame {
  version: 1 | 2;
  sampleRate: number;
  bitrate: number;
  samples: number;
  mono: boolean;
  length: number;
}

/** A layer III frame header at `at`, or null. */
export function mpegFrame(b: Uint8Array, at: number): MpegFrame | null {
  if (at + 4 > b.length || byte(b, at) !== 0xff || (byte(b, at + 1) & 0xe0) !== 0xe0) return null;
  const v = (byte(b, at + 1) >> 3) & 3;
  const layer = (byte(b, at + 1) >> 1) & 3;
  const bi = (byte(b, at + 2) >> 4) & 0xf;
  const si = (byte(b, at + 2) >> 2) & 3;
  if (v === 1 || layer !== 1 || bi === 0 || bi === 15 || si === 3) return null;
  const v1 = v === 3;
  const bitrate = ((v1 ? BITRATES_V1_L3 : BITRATES_V2_L3)[bi] ?? 0) * 1000;
  const sampleRate = RATES[v]?.[si] ?? 0;
  if (!bitrate || !sampleRate) return null;
  const samples = v1 ? 1152 : 576;
  const padding = (byte(b, at + 2) >> 1) & 1;
  const length = Math.floor(((samples / 8) * bitrate) / sampleRate) + padding;
  return { version: v1 ? 1 : 2, sampleRate, bitrate, samples, mono: ((byte(b, at + 3) >> 6) & 3) === 3, length };
}

function id3Length(b: Uint8Array): number {
  if (ascii(b, 0, 3) !== "ID3" || b.length < 10) return 0;
  const size = ((byte(b, 6) & 0x7f) << 21) | ((byte(b, 7) & 0x7f) << 14) | ((byte(b, 8) & 0x7f) << 7) | (byte(b, 9) & 0x7f);
  return 10 + size + (byte(b, 5) & 0x10 ? 10 : 0);
}

function sniffMp3(b: Uint8Array): AudioInfo | null {
  const start = id3Length(b);
  // Look for two frames in a row near the start (a lone 0xFFE could be chance).
  const limit = Math.min(b.length - 4, start + 64 * 1024);
  for (let at = start; at < limit; at++) {
    const f = mpegFrame(b, at);
    if (!f) continue;
    const next = mpegFrame(b, at + f.length);
    if (!next || next.sampleRate !== f.sampleRate || next.version !== f.version) continue;
    return { type: "audio/mpeg", ext: "mp3", ...mp3Duration(b, at, f) };
  }
  return null;
}

function mp3Duration(b: Uint8Array, at: number, f: MpegFrame): { durationMs: number | null; exact: boolean } {
  const side = f.version === 1 ? (f.mono ? 17 : 32) : f.mono ? 9 : 17;
  const x = at + 4 + side;
  const tag = ascii(b, x, 4);
  if ((tag === "Xing" || tag === "Info") && u32(b, x + 4) & 1) {
    const frames = u32(b, x + 8);
    if (frames > 0) return { durationMs: Math.round((frames * f.samples * 1000) / f.sampleRate), exact: true };
  }
  if (ascii(b, at + 36, 4) === "VBRI") {
    const frames = u32(b, at + 36 + 14);
    if (frames > 0) return { durationMs: Math.round((frames * f.samples * 1000) / f.sampleRate), exact: true };
  }
  let end = b.length;
  if (end >= 128 && ascii(b, end - 128, 3) === "TAG") end -= 128;
  const audio = end - at;
  if (audio <= 0) return { durationMs: null, exact: false };
  return { durationMs: Math.round((audio * 8 * 1000) / f.bitrate), exact: false };
}

/* ---------------------------------------------------------------- M4A */

const M4A_BRANDS = new Set(["M4A ", "M4B ", "mp42", "mp41", "isom", "iso2", "iso4", "iso5", "iso6", "dash", "3gp6", "f4a "]);

interface Box {
  type: string;
  start: number;
  body: number;
  end: number;
}

function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to && out.length < 512) {
    let size = u32(b, at);
    let body = at + 8;
    if (size === 1) {
      if (at + 16 > to) break;
      size = u32(b, at + 8) * 2 ** 32 + u32(b, at + 12);
      body = at + 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < body - at || at + size > to) break;
    out.push({ type: ascii(b, at + 4, 4), start: at, body, end: at + size });
    at += size;
  }
  return out;
}

function sniffM4a(b: Uint8Array): AudioInfo | null {
  if (ascii(b, 4, 4) !== "ftyp" || !M4A_BRANDS.has(ascii(b, 8, 4))) return null;
  const moov = boxes(b, 0, b.length).find((x) => x.type === "moov");
  if (!moov) return null;
  // Handlers of the tracks: needs a sound track, and no video.
  let sound = false;
  for (const trak of boxes(b, moov.body, moov.end).filter((x) => x.type === "trak")) {
    const mdia = boxes(b, trak.body, trak.end).find((x) => x.type === "mdia");
    const hdlr = mdia && boxes(b, mdia.body, mdia.end).find((x) => x.type === "hdlr");
    const handler = hdlr ? ascii(b, hdlr.body + 8, 4) : "";
    if (handler === "vide") return null;
    if (handler === "soun") sound = true;
  }
  if (!sound) return null;
  const mvhd = boxes(b, moov.body, moov.end).find((x) => x.type === "mvhd");
  let durationMs: number | null = null;
  if (mvhd) {
    const v = byte(b, mvhd.body);
    const scale = v === 1 ? u32(b, mvhd.body + 20) : u32(b, mvhd.body + 12);
    const dur = v === 1 ? u32(b, mvhd.body + 24) * 2 ** 32 + u32(b, mvhd.body + 28) : u32(b, mvhd.body + 16);
    if (scale > 0 && dur > 0 && dur !== 0xffffffff) durationMs = Math.round((dur * 1000) / scale);
  }
  return { type: "audio/mp4", ext: "m4a", durationMs, exact: durationMs !== null };
}

/** The file's real audio type and length, or null when it is neither an MP3 nor an audio-only M4A. */
export function sniffAudio(bytes: Uint8Array): AudioInfo | null {
  return sniffM4a(bytes) ?? sniffMp3(bytes);
}

/**
 * The length to store: the file's own count when it has one; otherwise the browser's measure, if it is
 * near the bitrate estimate (or there is no estimate). Null when the two disagree too much to trust.
 */
export function settleDuration(info: AudioInfo, clientMs: number | null): number | null {
  if (info.durationMs !== null && info.exact) return info.durationMs;
  if (clientMs === null || !Number.isFinite(clientMs) || clientMs <= 0) return info.durationMs;
  if (info.durationMs === null) return Math.round(clientMs);
  const diff = Math.abs(info.durationMs - clientMs);
  return diff <= Math.max(3000, info.durationMs * 0.15) ? Math.round(clientMs) : null;
}
