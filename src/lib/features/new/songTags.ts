/**
 * Reads what a song file says about itself: the title, the Suno name, the link to the song on Suno,
 * the cover and the lyrics. Suno writes these into its downloads (ID3 tags in an MP3, the same tags or a LIST in a
 * WAV). M4A files are read too. The page runs it on the person's own device, and the worker runs the same code on an
 * uploaded file (src/radio/tags.ts), so both always read a file the same way.
 *
 * Only the parts that hold the tags are read, never the whole song. Sizes written in a file are never believed: each
 * one is cut to what the file really holds. A file with nothing inside, or a broken one, gives empty answers and never
 * an error. No imports, so the tests run this file directly. No lookbehind in the patterns: older iPhones can't read one.
 */
export interface SongTags {
  title: string | null;
  /** The name of the account that made it (the artist field). */
  artist: string | null;
  /** The song's id on Suno, lower case, from the link or the note Suno puts in the file. */
  sunoId: string | null;
  lyrics: string | null;
  cover: Blob | null;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SONG_PAGE = new RegExp(`^https://(?:www\\.)?suno\\.com/song/(${UUID})(?:[/?#]|$)`, "i");
const NOTE_ID = new RegExp(`(?:^|[;\\s])id=(${UUID})(?:$|[;\\s])`, "i");
/** The most of a tag that is read at once. A cover past this is still found, because it is only pointed at. */
const MAX_TAG = 8 * 1024 * 1024;
const MAX_PARTS = 400;
const MAX_COVER = 12 * 1024 * 1024;
const MAX_LYRICS = 20_000;
/** The most bytes of a title or a name that are looked at. */
const MAX_WORDS = 4096;

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));
const be32 = (b: Uint8Array, at: number) => (b[at] ?? 0) * 16777216 + (((b[at + 1] ?? 0) << 16) | ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0));
const le32 = (b: Uint8Array, at: number) => (b[at + 3] ?? 0) * 16777216 + (((b[at + 2] ?? 0) << 16) | ((b[at + 1] ?? 0) << 8) | (b[at] ?? 0));
/** Seven bits a byte, as ID3 writes its sizes. */
const safe32 = (b: Uint8Array, at: number) => (((b[at] ?? 0) & 127) << 21) | (((b[at + 1] ?? 0) & 127) << 14) | (((b[at + 2] ?? 0) & 127) << 7) | ((b[at + 3] ?? 0) & 127);

/**
 * The first value that says something, on one line, without hidden characters or halves of one, cut to a length. The
 * database cleans a name the same way (suno_name_clean). Null when nothing is left.
 */
function line(s: string, max: number): string | null {
  const t = (s.split("\0").find((x) => x.trim()) ?? "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060\ufeff]/g, "")
    .trim();
  return Array.from(t).filter((c) => !/^[\ud800-\udfff]$/.test(c)).slice(0, max).join("").trim() || null;
}

function words(s: string): string | null {
  const t = s
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufeff]/g, "")
    .trim();
  return t.slice(0, MAX_LYRICS) || null;
}

/** A note such as "made with suno; created=...; id=...", or a song page's address. */
function idIn(s: string): string | null {
  const t = s.trim();
  const page = SONG_PAGE.exec(t);
  if (page) return page[1]!.toLowerCase();
  return /made with suno/i.test(t) ? (NOTE_ID.exec(t)?.[1]?.toLowerCase() ?? null) : null;
}

async function picture(b: Blob): Promise<Blob | null> {
  if (b.size < 100 || b.size > MAX_COVER) return null;
  const h = new Uint8Array(await b.slice(0, 12).arrayBuffer());
  const type = h[0] === 0xff && h[1] === 0xd8 ? "image/jpeg" : h[0] === 0x89 && ascii(h, 1, 3) === "PNG" ? "image/png" : ascii(h, 0, 4) === "RIFF" && ascii(h, 8, 4) === "WEBP" ? "image/webp" : null;
  return type ? b.slice(0, b.size, type) : null;
}

/* ---------- ID3 (MP3, and a chunk inside some WAVs) ---------- */

/** ID3 text: the first byte says how it is written. */
function decode(kind: number, b: Uint8Array): string {
  let how = kind === 0 ? "windows-1252" : kind === 3 ? "utf-8" : kind === 2 ? "utf-16be" : "utf-16le";
  if (kind === 1 && b[0] === 0xfe && b[1] === 0xff) how = "utf-16be";
  return new TextDecoder(how).decode(b).replace(/^\ufeff/, "");
}

/** Splits at the first end-of-text mark: one zero, or two for the wide kinds. */
function split(kind: number, b: Uint8Array): [Uint8Array, Uint8Array] {
  if (kind === 1 || kind === 2) {
    for (let i = 0; i + 1 < b.length; i += 2) if (!b[i] && !b[i + 1]) return [b.subarray(0, i), b.subarray(i + 2)];
  } else {
    const i = b.indexOf(0);
    if (i >= 0) return [b.subarray(0, i), b.subarray(i + 1)];
  }
  return [b, b.subarray(b.length)];
}

/** Some writers put an extra zero after every 0xff. */
function undo(b: Uint8Array): Uint8Array {
  const out = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) {
    out[n++] = b[i]!;
    if (b[i] === 0xff && b[i + 1] === 0) i++;
  }
  return out.subarray(0, n);
}

/** `at` is where the tag starts in the file. */
async function readId3(file: Blob, at: number, room: number, out: SongTags): Promise<void> {
  const head = new Uint8Array(await file.slice(at, at + Math.min(room, 10)).arrayBuffer());
  if (head.length < 10 || ascii(head, 0, 3) !== "ID3" || (head[3] !== 3 && head[3] !== 4)) return;
  const v4 = head[3] === 4;
  const whole = Math.min(room, 10 + safe32(head, 6), file.size - at);
  let d: Uint8Array = new Uint8Array(await file.slice(at, at + Math.min(whole, MAX_TAG)).arrayBuffer());
  // With the extra zeros in, places in the memory copy no longer match places in the file.
  const mixed = Boolean(head[5]! & 0x80) && !v4;
  if (mixed) {
    const body = undo(d.subarray(10));
    const joined = new Uint8Array(10 + body.length);
    joined.set(d.subarray(0, 10));
    joined.set(body, 10);
    d = joined;
  }
  const end = mixed ? d.length : whole;
  let p = 10;
  if (head[5]! & 0x40) p += v4 ? safe32(d, 10) : 4 + be32(d, 10);
  /** 2: another part starts here, or the tag ends. 1: the empty space after the last part. */
  const lands = (q: number) => (q === end || (q < d.length && /^[A-Z][A-Z0-9]{3}$/.test(ascii(d, q, 4))) ? 2 : q < d.length && d[q] === 0 ? 1 : 0);
  let front = false;
  for (let n = 0; n < MAX_PARTS && p + 10 <= end && p + 10 <= d.length && d[p]; n++) {
    const name = ascii(d, p, 4);
    if (!/^[A-Z0-9]{4}$/.test(name)) return;
    let size = v4 ? safe32(d, p + 4) : be32(d, p + 4);
    // Some 2.4 writers use plain sizes. Believe the one that lands better.
    if (v4 && lands(p + 10 + be32(d, p + 4)) > lands(p + 10 + size)) size = be32(d, p + 4);
    const flags = d[p + 9]!;
    let from = p + 10;
    const to = Math.min(from + size, end);
    p += 10 + size;
    if (flags & (v4 ? 0x0c : 0xc0)) continue; // squeezed or locked
    if (v4 ? flags & 0x40 : flags & 0x20) from += 1;
    if (v4 && flags & 0x01) from += 4;
    if (from >= to) continue;
    const zeros = v4 && Boolean(flags & 0x02);
    let b: Uint8Array = d.subarray(from, Math.min(to, d.length));
    if (zeros) b = undo(b);
    const kind = b[0] ?? 0;
    const text = b.subarray(1);
    if (name === "TIT2") out.title ??= line(decode(kind, text.subarray(0, MAX_WORDS)), 200);
    else if (name === "TPE1") out.artist ??= line(decode(kind, text.subarray(0, MAX_WORDS)), 80);
    else if (name === "WOAS") out.sunoId ??= idIn(decode(0, split(0, b)[0]));
    else if (name === "TXXX") out.sunoId ??= idIn(decode(kind, split(kind, split(kind, text)[1])[0]));
    else if (name === "COMM") out.sunoId ??= idIn(decode(kind, split(kind, split(kind, text.subarray(3))[1])[0]));
    else if (name === "USLT") out.lyrics ??= words(decode(kind, split(kind, split(kind, text.subarray(3))[1])[0]));
    else if (name === "APIC" && !front) {
      const type = b.indexOf(0, 1);
      if (type < 0) continue;
      const rest = split(kind, b.subarray(type + 2))[1];
      const skip = b.length - rest.length;
      // Pointed at in the file rather than copied, so a hundred covers take no memory.
      const found = await picture(mixed || zeros ? new Blob([rest.slice()]) : file.slice(at + from + skip, at + to));
      if (!found) continue;
      front = b[type + 1] === 3;
      if (front || !out.cover) out.cover = found;
    }
  }
}

/* ---------- WAV ---------- */

async function readWav(file: Blob, out: SongTags): Promise<void> {
  let p = 12;
  for (let n = 0; n < MAX_PARTS && p + 8 <= file.size; n++) {
    const h = new Uint8Array(await file.slice(p, p + 12).arrayBuffer());
    const name = ascii(h, 0, 4).toLowerCase();
    const size = Math.min(le32(h, 4), file.size - p - 8);
    if (name === "id3 ") await readId3(file, p + 8, size, out);
    else if (name === "list" && ascii(h, 8, 4) === "INFO") {
      const b = new Uint8Array(await file.slice(p + 12, p + 8 + Math.min(size, 256 * 1024)).arrayBuffer());
      for (let q = 0, m = 0; q + 8 <= b.length && m < MAX_PARTS; m++) {
        const len = Math.min(le32(b, q + 4), b.length - q - 8);
        const raw = split(0, b.subarray(q + 8, q + 8 + len))[0];
        let text: string;
        try {
          text = new TextDecoder("utf-8", { fatal: true }).decode(raw);
        } catch {
          text = decode(0, raw);
        }
        const what = ascii(b, q, 4);
        if (what === "INAM") out.title ??= line(text, 200);
        else if (what === "IART") out.artist ??= line(text, 80);
        else if (what === "ICMT" || what === "ISRC" || what === "IURL") out.sunoId ??= idIn(text);
        q += 8 + len + (len % 2);
      }
    }
    p += 8 + size + (size % 2);
  }
}

/* ---------- M4A ---------- */

interface Box {
  name: string;
  from: number;
  to: number;
}

async function boxes(file: Blob, from: number, to: number): Promise<Box[]> {
  const out: Box[] = [];
  for (let p = from; p + 8 <= to && out.length < MAX_PARTS; ) {
    const h = new Uint8Array(await file.slice(p, p + 16).arrayBuffer());
    let size = be32(h, 0);
    let head = 8;
    if (size === 1) {
      size = be32(h, 8) * 4294967296 + be32(h, 12);
      head = 16;
    } else if (size === 0) size = to - p;
    if (size < head) break;
    out.push({ name: decode(0, h.subarray(4, 8)), from: p + head, to: Math.min(p + size, to) });
    p += size;
  }
  return out;
}

async function readM4a(file: Blob, out: SongTags): Promise<void> {
  const inside = async (list: Box[], name: string, skip = 0) => {
    const b = list.find((x) => x.name === name);
    return b ? boxes(file, b.from + skip, b.to) : [];
  };
  const udta = await inside(await inside(await boxes(file, 0, file.size), "moov"), "udta");
  let meta = await inside(udta, "meta", 4);
  if (!meta.some((b) => b.name === "ilst")) meta = await inside(udta, "meta");
  for (const item of await inside(meta, "ilst")) {
    const parts = await boxes(file, item.from, item.to);
    const data = parts.find((x) => x.name === "data");
    if (!data) continue;
    if (item.name === "covr") {
      out.cover ??= await picture(file.slice(data.from + 8, data.to));
      continue;
    }
    if (!/^(\u00a9(nam|ART|cmt|lyr)|----)$/.test(item.name)) continue;
    const text = new TextDecoder().decode(await file.slice(data.from + 8, Math.min(data.to, data.from + 8 + 128 * 1024)).arrayBuffer());
    if (item.name === "\u00a9nam") out.title ??= line(text, 200);
    else if (item.name === "\u00a9ART") out.artist ??= line(text, 80);
    else if (item.name === "\u00a9lyr") out.lyrics ??= words(text);
    else out.sunoId ??= idIn(text);
  }
}

/** What the file says about itself. Never throws: what can't be read is null. */
export async function readSongTags(file: Blob): Promise<SongTags> {
  const out: SongTags = { title: null, artist: null, sunoId: null, lyrics: null, cover: null };
  try {
    const h = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    if (/^(RIFF|RF64)$/.test(ascii(h, 0, 4)) && ascii(h, 8, 4) === "WAVE") await readWav(file, out);
    else if (ascii(h, 4, 4) === "ftyp") await readM4a(file, out);
    else await readId3(file, 0, file.size, out);
  } catch {
    /* whatever was read so far still helps */
  }
  return out;
}
