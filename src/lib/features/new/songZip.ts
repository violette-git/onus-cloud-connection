/**
 * Takes the songs out of a ZIP on this device (Suno's Download All makes one). Only the list at the end of the ZIP and
 * the songs in it are read. Songs that are stored as they are, which is how music usually sits in a ZIP, are pointed at
 * and take no memory. Squeezed ones are opened with the browser's own unzipper, which older phones don't have.
 *
 * A ZIP can lie about how big its files are, so there is a limit on how many songs come out, how big each may be and
 * how much is unpacked in all, and unpacking stops the moment a file grows past what it said.
 * No imports, so the tests run this file directly.
 */
export interface ZipSongs {
  files: File[];
  /** Files in the ZIP that aren't songs, which are left alone. */
  others: number;
  /** Songs that could not come out, by name. */
  lost: string[];
  /** What went wrong, in words, when something did. */
  problem: string | null;
}

export const ZIP_LIMITS = {
  /** Songs taken from one ZIP. */
  songs: 300,
  /** The biggest song (a WAV may be 64 MB; the page says no to bigger ones in its own words). */
  song: 80 * 1024 * 1024,
  /** Unpacked into memory from one ZIP. */
  unpacked: 600 * 1024 * 1024,
  /** The list of what is inside. */
  list: 8 * 1024 * 1024,
};

const SONG = /\.(mp3|m4a|wav|wave)$/i;
const TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", wave: "audio/wav" };
export const ZIP_BROKEN = "That ZIP didn't open. Download it again, or unzip it first and choose the songs inside.";
export const ZIP_OLD_BROWSER = "This browser can't open that ZIP. Unzip it first (press it in your files), then choose the songs inside.";
export const ZIP_LOCKED = "That ZIP has a password on it. Unzip it first, then choose the songs inside.";
export const ZIP_TOO_BIG = "That ZIP holds more than ONUS can unpack in one go. Unzip it first, then choose the rest of the songs.";

export const isZip = (f: File): boolean => /\.zip$/i.test(f.name) || /^application\/(x-)?zip(-compressed)?$/i.test(f.type);

interface Entry {
  name: string;
  how: number;
  locked: boolean;
  packed: number;
  size: number;
  at: number;
}

const view = async (b: Blob, from: number, to: number) => new DataView(await b.slice(Math.max(0, from), to).arrayBuffer());
const big = (d: DataView, at: number) => d.getUint32(at + 4, true) * 4294967296 + d.getUint32(at, true);

function nameOf(b: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}

/** The list at the end of the ZIP, or null when it isn't a whole ZIP. */
async function listing(zip: Blob): Promise<Entry[] | null> {
  const start = Math.max(0, zip.size - 65_557);
  const tail = await view(zip, start, zip.size);
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) return null;
  let count = tail.getUint16(e + 10, true);
  let size = tail.getUint32(e + 12, true);
  let at = tail.getUint32(e + 16, true);
  if (e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) {
    // A very big ZIP keeps its real numbers a little earlier.
    const more = await view(zip, big(tail, e - 12), big(tail, e - 12) + 56);
    if (more.byteLength < 56 || more.getUint32(0, true) !== 0x06064b50) return null;
    count = big(more, 32);
    size = big(more, 40);
    at = big(more, 48);
  }
  if (at + size > zip.size || size > ZIP_LIMITS.list) return null;
  const d = await view(zip, at, at + size);
  const out: Entry[] = [];
  for (let p = 0, n = 0; n < count && p + 46 <= d.byteLength; n++) {
    if (d.getUint32(p, true) !== 0x02014b50) return null;
    const nameLen = d.getUint16(p + 28, true);
    const extraLen = d.getUint16(p + 30, true);
    const next = p + 46 + nameLen + extraLen + d.getUint16(p + 32, true);
    if (next > d.byteLength) return null;
    const entry: Entry = {
      name: nameOf(new Uint8Array(d.buffer, d.byteOffset + p + 46, nameLen)),
      how: d.getUint16(p + 10, true),
      locked: Boolean(d.getUint16(p + 8, true) & 1),
      packed: d.getUint32(p + 20, true),
      size: d.getUint32(p + 24, true),
      at: d.getUint32(p + 42, true),
    };
    for (let q = p + 46 + nameLen, end = q + extraLen; q + 4 <= end; q += 4 + d.getUint16(q + 2, true)) {
      if (d.getUint16(q, true) !== 1) continue;
      const stop = Math.min(end, q + 4 + d.getUint16(q + 2, true));
      let r = q + 4;
      for (const k of ["size", "packed", "at"] as const)
        if (entry[k] === 0xffffffff && r + 8 <= stop) {
          entry[k] = big(d, r);
          r += 8;
        }
      break;
    }
    out.push(entry);
    p = next;
  }
  return out;
}

/** Unpacks one squeezed song, stopping when it grows past `most`. Null when it is broken or too big. */
async function unpack(b: Blob, most: number): Promise<Blob | null> {
  const reader = b.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: BlobPart[] = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return new Blob(parts);
      n += value.byteLength;
      if (n > most) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      parts.push(value);
    }
  } catch {
    return null;
  }
}

function canUnpack(): boolean {
  try {
    return typeof DecompressionStream === "function" && Boolean(new DecompressionStream("deflate-raw"));
  } catch {
    return false;
  }
}

/** The songs in a ZIP. Never throws. `limits` and `able` are for the tests. */
export async function openZip(zip: Blob, limits: typeof ZIP_LIMITS = ZIP_LIMITS, able: () => boolean = canUnpack): Promise<ZipSongs> {
  const out: ZipSongs = { files: [], others: 0, lost: [], problem: null };
  try {
    const all = await listing(zip);
    if (!all) return { ...out, problem: ZIP_BROKEN };
    let room = limits.unpacked;
    for (const e of all) {
      const name = e.name.split(/[\\/]/).pop() ?? "";
      if (!name) continue; // a folder
      // Macs add a hidden twin of every file.
      if (name.startsWith(".") || /(^|\/)__MACOSX\//.test(e.name)) continue;
      const ext = SONG.exec(name)?.[1]?.toLowerCase();
      if (!ext) {
        out.others++;
        continue;
      }
      const no = (why: string) => {
        out.lost.push(name);
        out.problem ??= why;
      };
      if (e.locked) {
        no(ZIP_LOCKED);
        continue;
      }
      if (out.files.length >= limits.songs || e.size > limits.song) {
        no(ZIP_TOO_BIG);
        continue;
      }
      const h = await view(zip, e.at, e.at + 30);
      const from = h.byteLength === 30 && h.getUint32(0, true) === 0x04034b50 ? e.at + 30 + h.getUint16(26, true) + h.getUint16(28, true) : -1;
      if (from < 0 || from + e.packed > zip.size || !e.size) {
        no(ZIP_BROKEN);
        continue;
      }
      const body = zip.slice(from, from + e.packed);
      let song: Blob | null = null;
      if (e.how === 0) {
        if (e.packed === e.size) song = body;
      } else if (e.how === 8) {
        if (!able()) {
          no(ZIP_OLD_BROWSER);
          continue;
        }
        if (e.size > room) {
          no(ZIP_TOO_BIG);
          continue;
        }
        song = await unpack(body, e.size);
        room -= e.size;
      }
      if (!song || song.size !== e.size) no(ZIP_BROKEN);
      else out.files.push(new File([song], name, { type: TYPES[ext]! }));
    }
    if (!out.files.length && !out.problem) out.problem = "There are no songs in that ZIP. ONUS takes mp3, m4a and wav files.";
  } catch {
    out.problem ??= ZIP_BROKEN;
  }
  return out;
}
