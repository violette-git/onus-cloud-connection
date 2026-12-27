// Songs out of a ZIP: stored and squeezed, what isn't a song, and ZIPs that lie or are broken.
import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { ZIP_BROKEN, ZIP_LIMITS, ZIP_LOCKED, ZIP_OLD_BROWSER, ZIP_TOO_BIG, isZip, openZip } from "./songZip.ts";

const SOUND = Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7) % 251));

/** A ZIP of [name, body, options]. */
function zip(entries, { z64 = false, count } = {}) {
  const parts = [];
  const list = [];
  let at = 0;
  for (const [name, body, o = {}] of entries) {
    const n = Buffer.from(name, o.latin ? "latin1" : "utf8");
    const packed = o.squeeze ? deflateRawSync(body) : body;
    const how = o.how ?? (o.squeeze ? 8 : 0);
    const size = o.says ?? body.length;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(n.length, 26);
    h.writeUInt16LE(4, 28);
    parts.push(h, n, Buffer.alloc(4), packed);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(o.locked ? 1 : 0, 8);
    c.writeUInt16LE(how, 10);
    c.writeUInt32LE(crc32(body), 16);
    c.writeUInt32LE(z64 ? 0xffffffff : packed.length, 20);
    c.writeUInt32LE(z64 ? 0xffffffff : size, 24);
    c.writeUInt16LE(n.length, 28);
    const extra = Buffer.alloc(z64 ? 28 : 0);
    if (z64) {
      extra.writeUInt16LE(1, 0);
      extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(size), 4);
      extra.writeBigUInt64LE(BigInt(packed.length), 12);
      extra.writeBigUInt64LE(BigInt(at), 20);
    }
    c.writeUInt16LE(extra.length, 30);
    c.writeUInt32LE(z64 ? 0xffffffff : (o.at ?? at), 42);
    list.push(c, n, extra);
    at += 34 + n.length + packed.length;
  }
  const dir = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(z64 ? 0xffff : (count ?? entries.length), 10);
  end.writeUInt32LE(z64 ? 0xffffffff : dir.length, 12);
  end.writeUInt32LE(z64 ? 0xffffffff : at, 16);
  const more = [];
  if (z64) {
    const e = Buffer.alloc(56);
    e.writeUInt32LE(0x06064b50, 0);
    e.writeBigUInt64LE(BigInt(entries.length), 32);
    e.writeBigUInt64LE(BigInt(dir.length), 40);
    e.writeBigUInt64LE(BigInt(at), 48);
    const l = Buffer.alloc(20);
    l.writeUInt32LE(0x07064b50, 0);
    l.writeBigUInt64LE(BigInt(at + dir.length), 8);
    more.push(e, l);
  }
  return new Blob([Buffer.concat([...parts, dir, ...more, end])]);
}
const names = (r) => r.files.map((f) => f.name);
const body = async (f) => Buffer.from(await f.arrayBuffer());

test("stored and squeezed songs come out whole, by their own names", async () => {
  const r = await openZip(zip([["Demo album/", Buffer.alloc(0)], ["Demo album/Porch Light.mp3", SOUND], ["Demo album/Caf\u00e9.WAV", SOUND, { squeeze: true }]]));
  assert.deepEqual(names(r), ["Porch Light.mp3", "Caf\u00e9.WAV"]);
  assert.equal(r.problem, null);
  for (const f of r.files) assert.deepEqual(await body(f), SOUND);
  assert.deepEqual(r.files.map((f) => f.type), ["audio/mpeg", "audio/wav"]);
});

test("what isn't a song is counted, and a Mac's hidden twins are not", async () => {
  const r = await openZip(zip([["cover.jpg", SOUND], ["notes.txt", SOUND], ["__MACOSX/._a.mp3", SOUND], ["._b.mp3", SOUND], ["a.m4a", SOUND]]));
  assert.deepEqual([names(r), r.others, r.lost, r.problem], [["a.m4a"], 2, [], null]);
  assert.match((await openZip(zip([["cover.jpg", SOUND]]))).problem, /no songs in that ZIP/);
});

test("the big kind of ZIP, and old names", async () => {
  assert.deepEqual(names(await openZip(zip([["a.mp3", SOUND], ["b.mp3", SOUND, { squeeze: true }]], { z64: true }))), ["a.mp3", "b.mp3"]);
  assert.deepEqual(names(await openZip(zip([["Caf\u00e9.mp3", SOUND, { latin: true }]]))), ["Caf\u00e9.mp3"]);
});

test("an older phone is told to unzip it, and stored songs still come out", async () => {
  const r = await openZip(zip([["a.mp3", SOUND], ["b.mp3", SOUND, { squeeze: true }]]), ZIP_LIMITS, () => false);
  assert.deepEqual([names(r), r.lost, r.problem], [["a.mp3"], ["b.mp3"], ZIP_OLD_BROWSER]);
});

test("a ZIP that lies about its sizes can't fill the phone", async () => {
  const bomb = zip([["a.mp3", Buffer.alloc(5_000_000), { squeeze: true, says: 1000 }]]);
  let r = await openZip(bomb);
  assert.deepEqual([names(r), r.problem], [[], ZIP_BROKEN]);
  const small = { ...ZIP_LIMITS, song: 4000, unpacked: 7000, songs: 3 };
  r = await openZip(zip([["big.mp3", Buffer.alloc(5000)], ...[1, 2, 3].map((n) => [`${n}.mp3`, SOUND, { squeeze: true }])]), small);
  assert.deepEqual([names(r), r.lost, r.problem], [["1.mp3", "2.mp3"], ["big.mp3", "3.mp3"], ZIP_TOO_BIG]);
  r = await openZip(zip([1, 2, 3, 4].map((n) => [`${n}.mp3`, SOUND])), small);
  assert.deepEqual(r.lost, ["4.mp3"]);
});

test("locked, broken, cut and made-up ZIPs answer in words", async () => {
  assert.equal((await openZip(zip([["a.mp3", SOUND, { locked: true }]]))).problem, ZIP_LOCKED);
  assert.equal((await openZip(new Blob(["not a zip"]))).problem, ZIP_BROKEN);
  assert.equal((await openZip(new Blob([]))).problem, ZIP_BROKEN);
  assert.equal((await openZip(zip([["a.mp3", SOUND, { how: 99 }]]))).problem, ZIP_BROKEN);
  assert.equal((await openZip(zip([["a.mp3", SOUND, { at: 999_999 }]]))).problem, ZIP_BROKEN);
  const whole = zip([["a.mp3", SOUND]]);
  assert.equal((await openZip(whole.slice(0, whole.size - 30))).problem, ZIP_BROKEN);
  assert.equal((await openZip(zip([["a.mp3", SOUND]], { count: 60000 }))).problem, null);
});

test("knows a ZIP by its name or kind", () => {
  assert.equal(isZip(new File([], "Demo.ZIP")), true);
  assert.equal(isZip(new File([], "demo", { type: "application/x-zip-compressed" })), true);
  assert.equal(isZip(new File([], "demo.mp3", { type: "audio/mpeg" })), false);
});
