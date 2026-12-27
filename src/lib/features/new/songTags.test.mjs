// What a song file says about itself, read from tiny made-up files: MP3 tags of both kinds, WAV, M4A, and broken ones.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readSongTags } from "./songTags.ts";

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
const LINK = `https://suno.com/song/${ID}`;
const NONE = { title: null, artist: null, sunoId: null, lyrics: null, cover: null };
const enc = new TextEncoder();
const cat = (...parts) => Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : Buffer.from(p))));
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const l32 = (n) => u32(n).reverse();
const s32 = (n) => [(n >>> 21) & 127, (n >>> 14) & 127, (n >>> 7) & 127, n & 127];
const wide = (t) => cat([0xff, 0xfe], Buffer.from(t, "utf16le"));
const JPEG = cat([0xff, 0xd8, 0xff, 0xe0], Buffer.alloc(300, 7), [0xff, 0xd9]);
const PNG = cat([0x89], "PNG\r\n", Buffer.alloc(300, 9));

const frame = (v, name, body, { flags = 0, size } = {}) => cat(name, v === 4 ? s32(size ?? body.length) : u32(size ?? body.length), [0, flags], body);
const tag = (v, frames, { flags = 0, size, pad = 20 } = {}) => {
  const body = cat(...frames, Buffer.alloc(pad));
  return cat("ID3", [v, 0, flags], s32(size ?? body.length), body);
};
const apic = (pic, type = 3, mime = "image/jpeg") => cat([0], mime, [0, type], "Cover", [0], pic);
const read = (...parts) => readSongTags(new Blob([cat(...parts)]));
const bytes = async (b) => Buffer.from(await b.arrayBuffer());
const AUDIO = Buffer.alloc(2000, 0x55);

test("an MP3 from Suno: title, link, name and cover", async () => {
  for (const v of [3, 4]) {
    const t = await read(tag(v, [frame(v, "TIT2", cat([1], wide("Demo Porch Light"), [0, 0])), frame(v, "WOAS", LINK), frame(v, "TPE1", cat([1], wide("demo maker"))), frame(v, "APIC", apic(JPEG)), frame(v, "GEOB", Buffer.alloc(400, 1))]), AUDIO);
    assert.deepEqual({ ...t, cover: null }, { ...NONE, title: "Demo Porch Light", artist: "demo maker", sunoId: ID });
    assert.equal(t.cover.type, "image/jpeg");
    assert.deepEqual(await bytes(t.cover), JPEG, `2.${v}`);
  }
});

test("the newer kind: plain text, a note with the id, and lyrics", async () => {
  const note = `made with suno; created=2026-01-01T00:00:00; id=${ID}`;
  const lyrics = "[Verse]\r\nDemo line one\r\nDemo line two";
  const t = await read(tag(4, [frame(4, "TIT2", cat([3], enc.encode("Caf\u00e9 \u{1F352}"))), frame(4, "COMM", cat([3], "eng", [0], note)), frame(4, "USLT", cat([3], "eng", [0], enc.encode(lyrics)))]));
  assert.deepEqual(t, { ...NONE, title: "Caf\u00e9 \u{1F352}", sunoId: ID, lyrics: "[Verse]\nDemo line one\nDemo line two" });
  const x = await read(tag(4, [frame(4, "TXXX", cat([1], wide("comment"), [0, 0], wide(note)))]));
  assert.equal(x.sunoId, ID);
});

test("only suno.com song pages and Suno's own note count as a link", async () => {
  for (const url of [`https://suno.example/song/${ID}`, `https://suno.com.example.com/song/${ID}`, `https://example.com/?u=https://suno.com/song/${ID}`, "https://suno.com/@demo", "javascript:alert(1)"]) assert.equal((await read(tag(4, [frame(4, "WOAS", url)]))).sunoId, null, url);
  assert.equal((await read(tag(4, [frame(4, "COMM", cat([0], "eng", [0], `id=${ID}`))]))).sunoId, null);
  assert.equal((await read(tag(3, [frame(3, "WOAS", cat(`https://www.suno.com/song/${ID.toUpperCase()}`, [0, 0]))]))).sunoId, ID);
});

test("a plain size in a 2.4 file, extra zeros, and squeezed parts", async () => {
  const plain = cat("TIT2", u32(140), [0, 0], [0], "x".repeat(139));
  assert.equal((await read(tag(4, [plain, frame(4, "WOAS", LINK)]))).sunoId, ID);
  // extra zeros after each 0xff, as "unsynchronised" files have
  const stuffed = [];
  for (const b of frame(3, "APIC", apic(JPEG))) stuffed.push(b, ...(b === 0xff ? [0] : []));
  const t = await read(tag(3, [cat(stuffed)], { flags: 0x80 }));
  assert.deepEqual(await bytes(t.cover), JPEG);
  assert.equal((await read(tag(4, [frame(4, "TIT2", cat([0], "secret"), { flags: 8 }), frame(4, "TPE1", cat([0], "demo"))]))).artist, "demo");
});

test("the front cover wins, and what isn't a picture is left out", async () => {
  const both = await read(tag(4, [frame(4, "APIC", apic(PNG, 4, "image/png")), frame(4, "APIC", apic(JPEG, 3))]));
  assert.equal(both.cover.type, "image/jpeg");
  assert.equal((await read(tag(4, [frame(4, "APIC", apic(PNG, 4, "image/jpeg"))]))).cover.type, "image/png");
  assert.equal((await read(tag(4, [frame(4, "APIC", apic(Buffer.alloc(300, 65)))]))).cover, null);
});

test("sizes that lie, cut files and noise give empty answers, never an error", async () => {
  assert.deepEqual(await read(""), NONE);
  assert.deepEqual(await read("ID3"), NONE);
  assert.deepEqual(await read(AUDIO), NONE);
  assert.equal((await read(tag(4, [frame(4, "TIT2", cat([3], "Demo"))], { size: 268435455 }))).title, "Demo");
  assert.equal((await read(tag(3, [frame(3, "TIT2", cat([3], "Demo")), frame(3, "APIC", apic(JPEG), { size: 4294967295 })]))).title, "Demo");
  assert.deepEqual(await read(tag(4, [frame(4, "TIT2", Buffer.alloc(0))])), NONE);
  assert.deepEqual(await read("RIFF", l32(4294967295), "WAVE", "LIST", l32(4294967295), "INFO", "INAM", l32(4294967295)), NONE);
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) & 255;
  for (let n = 0; n < 300; n++) {
    const start = [cat("ID3", [4, 0, rnd()], s32(500)), cat("RIFF", l32(500), "WAVE"), cat(u32(16), "ftyp")][n % 3];
    const t = await read(start, Uint8Array.from({ length: 200 + rnd() }, rnd));
    assert.deepEqual(Object.keys(t), Object.keys(NONE));
  }
});

test("a long title is cut and control characters go", async () => {
  const t = await read(tag(4, [frame(4, "TIT2", cat([3], enc.encode(`a\u0007b\n${"y".repeat(400)}`)))]));
  assert.equal(t.title.length, 200);
  assert.ok(t.title.startsWith("a b y"));
});

const chunk = (name, body) => cat(name, l32(body.length), body, body.length % 2 ? [0] : []);
test("a WAV with the tags after the sound, or in a list", async () => {
  const fmt = chunk("fmt ", Buffer.alloc(16));
  const id3 = tag(3, [frame(3, "TIT2", cat([0], "Demo Salt Lamp")), frame(3, "WOAS", LINK), frame(3, "APIC", apic(JPEG))]);
  const t = await read("RIFF", l32(9), "WAVE", fmt, chunk("data", Buffer.alloc(3001, 1)), chunk("id3 ", id3));
  assert.deepEqual([t.title, t.sunoId], ["Demo Salt Lamp", ID]);
  assert.deepEqual(await bytes(t.cover), JPEG);
  const list = chunk("LIST", cat("INFO", chunk("INAM", cat(enc.encode("Caf\u00e9"), [0])), chunk("IART", cat("demo maker", [0])), chunk("ICMT", cat(`made with suno; id=${ID}`, [0]))));
  assert.deepEqual(await read("RIFF", l32(9), "WAVE", list, fmt, chunk("data", Buffer.alloc(10))), { ...NONE, title: "Caf\u00e9", artist: "demo maker", sunoId: ID });
});

const box = (name, ...body) => {
  const b = cat(...body);
  return cat(u32(b.length + 8), name, b);
};
test("an M4A", async () => {
  const data = (type, body) => box("data", u32(type), u32(0), body);
  const ilst = box("ilst", box("\u00a9nam", data(1, enc.encode("Demo Tin Roof"))), box("\u00a9ART", data(1, "demo maker")), box("\u00a9cmt", data(1, `made with suno; id=${ID}`)), box("covr", data(13, JPEG)), box("\u00a9lyr", data(1, "Demo words")));
  const moov = box("moov", box("mvhd", Buffer.alloc(100)), box("udta", box("meta", u32(0), box("hdlr", Buffer.alloc(25)), ilst)));
  for (const file of [[box("ftyp", "M4A "), box("mdat", AUDIO), moov], [box("ftyp", "M4A "), moov, box("mdat", AUDIO)]]) {
    const t = await read(...file);
    assert.deepEqual({ ...t, cover: null }, { title: "Demo Tin Roof", artist: "demo maker", sunoId: ID, lyrics: "Demo words", cover: null });
    assert.deepEqual(await bytes(t.cover), JPEG);
  }
});

test("only the tags are read, not the song", async () => {
  const file = new Blob([tag(4, [frame(4, "TIT2", cat([3], "Demo"))]), Buffer.alloc(3_000_000)]);
  let got = 0;
  const slice = file.slice.bind(file);
  file.slice = (a, b, t) => {
    const s = slice(a, b, t);
    got += s.size;
    return s;
  };
  assert.equal((await readSongTags(file)).title, "Demo");
  assert.ok(got < 500, `${got} bytes`);
});
