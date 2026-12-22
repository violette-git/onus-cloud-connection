/**
 * ONUS Guess clip math (pure, shared by the worker and its tests).
 *
 * Clips are cut from the song's MP3 copy (the car copy, about 128 kbps, or the original MP3). MP3 frames
 * resync on their own, so a byte slice plays in every browser. Starting past the file's first bytes also
 * leaves out the file header, so a clip carries no title, tags or content credential.
 */
export interface ClipSource {
  bytes: number;
  duration_ms: number;
  start_ms: number;
  len_ms: number;
}

/** A little extra at the end so the clip does not cut off early on a variable bit rate file. */
export const CLIP_TAIL_MS = 600;

/** Byte offset and length of the clip inside the MP3. */
export function clipBytes(src: ClipSource): { offset: number; length: number } | null {
  const { bytes, duration_ms, start_ms, len_ms } = src;
  if (!(bytes > 0) || !(duration_ms > 0) || !(len_ms > 0) || start_ms < 0) return null;
  const perMs = bytes / duration_ms;
  // never start at byte 0: that is where the header and tags live
  const offset = Math.max(Math.floor(start_ms * perMs), Math.min(4096, bytes - 1));
  const end = Math.min(bytes, Math.ceil((start_ms + len_ms + CLIP_TAIL_MS) * perMs));
  if (end <= offset) return null;
  return { offset, length: end - offset };
}

/** One Range header read against a clip of `size` bytes. null: send it all; "bad": 416. */
export function rangeIn(header: string | null, size: number): { start: number; end: number } | null | "bad" {
  if (!header) return null;
  const m = header.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!m) return null;
  const [, a, b] = m;
  if (a === "" && b === "") return "bad";
  let start: number;
  let end: number;
  if (a === "") {
    const n = Number(b);
    if (!(n > 0)) return "bad";
    start = Math.max(size - n, 0);
    end = size - 1;
  } else {
    start = Number(a);
    end = b === "" ? size - 1 : Math.min(Number(b), size - 1);
  }
  if (start >= size || end < start) return "bad";
  return { start, end };
}
