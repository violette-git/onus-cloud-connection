/**
 * What an audio file says about itself: the title, the artist name and the link to its Suno song, from the ID3v2.3 or
 * 2.4 tags at the start of an MP3, or in the `id3 ` part of a WAV. Suno writes all three into its downloads.
 *
 * Anyone can edit these before sending the file, so they are a sign, never proof. Pure and tolerant: whatever the bytes
 * are, it answers with what it could read, does not throw, and looks at a limited part of the file.
 */
export interface FileTags {
  title: string | null;
  artist: string | null;
  /** The id in https://suno.com/song/<id>, lower case. */
  sunoId: string | null;
}

/** Suno's tags are about 20 KB with the cover in them; anything past this is not read. */
const MAX_TAG = 2 * 1024 * 1024;
const MAX_FRAMES = 200;
const MAX_TEXT = 4096;
const MAX_CHUNKS = 200;
export const TAG_TEXT_MAX = 80;
const SONG = /^https:\/\/(?:www\.)?suno\.com\/song\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i;
const NONE: FileTags = { title: null, artist: null, sunoId: null };

export function readTags(b: Uint8Array): FileTags {
  try {
    if (is(b, 0, "ID3")) return id3(b, 0);
    if (is(b, 0, "RIFF") && is(b, 8, "WAVE")) {
      let at = 12;
      for (let n = 0; n < MAX_CHUNKS && at + 8 <= b.length; n++) {
        const size = le32(b, at + 4);
        if ((is(b, at, "id3 ") || is(b, at, "ID3 ")) && is(b, at + 8, "ID3")) return id3(b.subarray(0, Math.min(b.length, at + 8 + size)), at + 8);
        at += 8 + size + (size % 2);
      }
    }
  } catch {
    /* unreadable tags are no tags */
  }
  return NONE;
}

/**
 * The Suno name and song in a file, for the check at upload. The artist name counts only next to a Suno song link: in a
 * file from any other program it is whatever the artist calls themselves there, not a name on Suno.
 */
export function sunoClaims(b: Uint8Array): { name: string | null; sunoId: string | null } {
  const t = readTags(b);
  return { name: t.sunoId ? t.artist : null, sunoId: t.sunoId };
}

const is = (b: Uint8Array, at: number, word: string): boolean => {
  for (let i = 0; i < word.length; i++) if (b[at + i] !== word.charCodeAt(i)) return false;
  return true;
};
const be32 = (b: Uint8Array, at: number): number => (b[at] ?? 0) * 0x1000000 + (((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0));
const le32 = (b: Uint8Array, at: number): number => (b[at + 3] ?? 0) * 0x1000000 + (((b[at + 2] ?? 0) << 16) | ((b[at + 1] ?? 0) << 8) | (b[at] ?? 0));
/** Sizes in tags leave the top bit of every byte unused. Null when one is set: then it is a plain number. */
const safe32 = (b: Uint8Array, at: number): number | null => {
  const x = [b[at] ?? 0, b[at + 1] ?? 0, b[at + 2] ?? 0, b[at + 3] ?? 0] as const;
  return x.some((v) => v > 127) ? null : (x[0] << 21) | (x[1] << 14) | (x[2] << 7) | x[3];
};
const frameId = (b: Uint8Array, at: number): boolean => {
  for (let i = 0; i < 4; i++) {
    const c = b[at + i] ?? 0;
    if (!((c >= 48 && c <= 57) || (c >= 65 && c <= 90))) return false;
  }
  return true;
};
/** Undoes "unsynchronisation": a zero byte was slipped in after every 0xff. */
function resync(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    out[n++] = b[i]!;
    if (b[i] === 0xff && b[i + 1] === 0) i++;
  }
  return out.subarray(0, n);
}

function id3(file: Uint8Array, from: number): FileTags {
  const version = file[from + 3];
  const flags = file[from + 5] ?? 0;
  const size = safe32(file, from + 6);
  if ((version !== 3 && version !== 4) || size === null) return NONE;
  let b = file.subarray(from + 10, Math.min(file.length, from + 10 + Math.min(size, MAX_TAG)));
  if (version === 3 && flags & 0x80) b = resync(b);
  let at = 0;
  if (flags & 0x40) at = version === 4 ? (safe32(b, 0) ?? 0) : be32(b, 0) + 4; // the extended header
  const out: FileTags = { ...NONE };
  for (let n = 0; n < MAX_FRAMES && at + 10 <= b.length && frameId(b, at); n++) {
    let len = be32(b, at + 4);
    if (version === 4) {
      // Some programs write 2.4 sizes the 2.3 way: believe the one that lands on the next frame.
      const s = safe32(b, at + 4);
      const lands = (l: number) => at + 10 + l === b.length || frameId(b, at + 10 + l);
      if (s !== null && (lands(s) || !lands(len))) len = s;
    }
    const start = at + 10;
    const next = start + len;
    if (len < 0 || next > b.length) break;
    const how = b[at + 9] ?? 0;
    const packed = version === 4 ? how & 0x0c : how & 0xc0; // squeezed or locked: not read
    const id = String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
    if (!packed && len > 0 && (id === "TIT2" || id === "TPE1" || id === "WOAS")) {
      let f = b.subarray(start, Math.min(next, start + MAX_TEXT));
      if (version === 4 && how & 0x02) f = resync(f);
      if (version === 4 && how & 0x01) f = f.subarray(4);
      if (id === "WOAS") out.sunoId ??= SONG.exec(decode(f, 0).split("\0")[0]!.trim())?.[1]?.toLowerCase() ?? null;
      else if (id === "TIT2") out.title ??= line(decode(f.subarray(1), f[0]));
      else out.artist ??= line(decode(f.subarray(1), f[0]));
    }
    at = next;
  }
  return out;
}

function decode(f: Uint8Array, how: number | undefined): string {
  if (how === 3) return new TextDecoder("utf-8").decode(f);
  if (how === 1 || how === 2) {
    const big = how === 2 ? !(f[0] === 0xff && f[1] === 0xfe) : f[0] === 0xfe && f[1] === 0xff;
    const from = (f[0] === 0xff && f[1] === 0xfe) || (f[0] === 0xfe && f[1] === 0xff) ? 2 : 0;
    let s = "";
    for (let i = from; i + 1 < f.length; i += 2) s += String.fromCharCode(big ? (f[i]! << 8) | f[i + 1]! : (f[i + 1]! << 8) | f[i]!);
    return s;
  }
  let s = "";
  for (let i = 0; i < f.length; i++) s += String.fromCharCode(f[i]!);
  return s;
}

/** The first value, on one line, without hidden characters, whole characters only (the database cleans it the same way). */
function line(s: string): string | null {
  const one = (s.split("\0").find((x) => x.trim()) ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060\ufeff]/g, "")
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .trim();
  return [...one].slice(0, TAG_TEXT_MAX).join("").trim() || null;
}
