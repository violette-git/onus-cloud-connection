// The worker's half of the one box: what it reads inside a song file, how a file that waits comes back, and song covers.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";

registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(name)) {
      const ts = new URL(`${name}.ts`, ctx.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, ctx);
    }
    return next(name, ctx);
  },
});
const { readSongTags } = await import("./songTags.ts");
const { readTags, sunoClaims } = await import("../../../radio/tags.ts");
const { handleRadio } = await import("../../../radio/routes.ts");
const { handlePicture } = await import("../../../pictures/routes.ts");
const { handleCover } = await import("../../../cover/route.ts");
const { safeCoverUrl } = await import("../../cover.ts");
// The Discord activity is kept on the website's branch only.
const { toProxied } = await import("../../../../activity/src/proxy.ts").catch(() => ({}));

/* ---------------------------------------------------------------- made-up files */
const SID = "3f0e0d0c-0b0a-4908-8706-050403020100";
const LINK = `https://suno.com/song/${SID}`;
const cat = (...x) => Buffer.concat(x.map((p) => (typeof p === "string" ? Buffer.from(p, "latin1") : Buffer.from(p))));
const be = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const safe = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
const le = (n) => be(n).reverse();
const frame = (id, body, { v = 4, how = 0, size } = {}) => cat(id, size ?? (v === 4 ? safe(body.length) : be(body.length)), [0, how], body);
const tag = (frames, { v = 4, flags = 0, pad = 40 } = {}) => {
  const body = cat(...frames, new Uint8Array(pad));
  return cat("ID3", [v, 0, flags], safe(body.length), body);
};
const utf16 = (s) => cat([1, 0xff, 0xfe], Buffer.from(s, "utf16le"));
const utf16be = (s) => cat([2], Buffer.from(s, "utf16le").swap16());
const utf8 = (s) => cat([3], Buffer.from(s, "utf8"));
const latin = (s) => cat([0], s);
const suno = (name, link = LINK, title = "Demo song") => tag([frame("TIT2", utf16(title)), frame("WOAS", cat(link)), frame("TPE1", utf16(name))]);
const wav = (...chunks) => cat("RIFF", le(9), "WAVE", ...chunks.map(([id, body]) => cat(id, le(body.length), body, body.length % 2 ? [0] : [])));
const mp3 = (t = Buffer.alloc(0), frames = 1300) => cat(t, ...Array(frames).fill(cat([0xff, 0xfb, 0x90, 0x00], new Uint8Array(413))));

test("reads the title, the name and the song from a Suno download", async () => {
  assert.deepEqual(await readTags(mp3(suno("Demo Name"), 2)), { title: "Demo song", artist: "Demo Name", sunoId: SID });
  assert.deepEqual(await sunoClaims(suno("Demo Name")), { name: "Demo Name", sunoId: SID });
  assert.equal((await readTags(suno("x", `${LINK.toUpperCase().replace("HTTPS://SUNO.COM/SONG", "https://www.suno.com/song")}?sh=1\0`))).sunoId, SID, "a www address, capitals and a query are fine");
});
test("every way of writing text, in both versions", async () => {
  for (const v of [3, 4])
    for (const [how, say] of [["latin", latin], ["utf-16", utf16], ["utf-16 big", utf16be], ["utf-8", utf8]])
      assert.equal((await readTags(tag([frame("TPE1", say("Zoë B"), { v })], { v }))).artist, "Zoë B", `${how} in 2.${v}`);
  assert.equal((await readTags(tag([frame("TPE1", utf8("愛 🎧"))]))).artist, "愛 🎧");
  assert.equal((await readTags(tag([frame("TPE1", utf8("One\0Two"))]))).artist, "One", "the first of several");
  assert.equal((await readTags(tag([frame("TPE1", utf8("  a \n b\u200b\u0007 \0"))]))).artist, "a b", "one line, nothing hidden");
  assert.equal([...(await readTags(tag([frame("TPE1", utf8("🎧".repeat(300)))]))).artist].length, 80);
  assert.equal((await readTags(tag([frame("TPE1", utf8(" \u200b "))]))).artist, null);
});
test("the odd corners of the format", async () => {
  const long = "n".repeat(200);
  const next = () => frame("TIT2", utf8("Next"));
  assert.equal((await readTags(tag([frame("APIC", new Uint8Array(300), { size: be(300) }), next()]))).title, "Next", "2.4 sizes written the 2.3 way");
  assert.equal((await readTags(tag([frame("TXXX", utf8(long)), next()]))).title, "Next");
  assert.equal((await readTags(cat("ID3", [4, 0, 0x40], safe(60), safe(6), [1, 0], next(), new Uint8Array(40)))).title, "Next", "an extended header");
  assert.equal((await readTags(tag([frame("TPE1", cat([1, 0xff, 0x00, 0xfe], Buffer.from("Hi", "utf16le")), { how: 0x02 })]))).artist, "Hi", "a frame with unsynchronisation");
  assert.equal((await readTags(tag([frame("TPE1", cat(safe(3), utf8("Hi")), { how: 0x01 })]))).artist, "Hi", "a frame that states its length");
  assert.equal((await readTags(cat("ID3", [3, 0, 0x80], safe(18), "TPE1", be(7), [0, 0, 1, 0xff, 0x00, 0xfe], Buffer.from("Hi", "utf16le")))).artist, "Hi", "a whole tag with it");
  assert.equal((await readTags(tag([frame("TPE1", utf8("x"), { how: 0x08 }), next()]))).artist, null, "squeezed: left alone");
});
test("a WAV carries the same tags in its own part, before or after the sound", async () => {
  const t = suno("Demo Name");
  for (const w of [wav(["fmt ", new Uint8Array(16)], ["data", new Uint8Array(1001)], ["id3 ", t]), wav(["ID3 ", t], ["data", new Uint8Array(10)])]) assert.equal((await sunoClaims(w)).name, "Demo Name");
  assert.deepEqual(await sunoClaims(wav(["data", new Uint8Array(99)])), { name: null, sunoId: null });
});
test("only a real Suno song link counts, and a name counts only next to one", async () => {
  for (const bad of [`https://suno.com.evil.example/song/${SID}`, `http://suno.com/song/${SID}`, `https://suno.com/song/${SID}0`, "https://suno.com/s/abc", `https://evil.example/?https://suno.com/song/${SID}`])
    assert.deepEqual(await sunoClaims(suno("Demo Name", bad)), { name: null, sunoId: null }, bad);
  assert.deepEqual(await sunoClaims(tag([frame("TPE1", utf8("My band"))])), { name: null, sunoId: null }, "a file from another program");
});
test("the page and the worker read every file the same way", async () => {
  const note = `made with suno; created=2026-01-01T00:00:00; id=${SID}`;
  const info = (id, text) => cat(id, le(text.length + 1), text, [0], text.length % 2 ? [] : [0]);
  const box = (id, ...x) => { const b = cat(...x); return cat(be(b.length + 8), id, b); };
  const said = (text) => box("data", be(1), be(0), Buffer.from(text));
  for (const [what, file] of Object.entries({
    "a note with the id": tag([frame("TPE1", utf8("Demo Name")), frame("COMM", cat([3], "eng", [0], note))]),
    "the id in another note": tag([frame("TXXX", cat([3], "comment", [0], note)), frame("TPE1", utf8(" \0Demo\u200b Name\0Two"))]),
    "a WAV with a list": wav(["LIST", cat("INFO", info("IART", "Demo Name"), info("ICMT", note))], ["data", new Uint8Array(9)]),
    "an M4A": cat(box("ftyp", "M4A "), box("moov", box("udta", box("meta", be(0), box("ilst", box("\u00a9ART", said("Demo Name")), box("\u00a9cmt", said(note)))))), box("mdat", new Uint8Array(999))),
  })) {
    const page = await readSongTags(new Blob([file]));
    assert.deepEqual([page.artist, page.sunoId], ["Demo Name", SID], what);
    assert.deepEqual(await sunoClaims(file), { name: page.artist, sunoId: page.sunoId }, what);
  }
});
test("broken, cut and hostile files never throw and never take long", async () => {
  const whole = suno("Demo Name");
  for (let n = 0; n <= whole.length; n++) await readTags(whole.subarray(0, n));
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const started = performance.now();
  for (let i = 0; i < 3000; i++) {
    const b = Buffer.from(i % 2 ? whole : wav(["id3 ", whole]));
    for (let k = 0; k < 6; k++) b[Math.floor(rnd() * b.length)] = Math.floor(rnd() * 256);
    const t = await readTags(b);
    assert.ok(t.artist === null || [...t.artist].length <= 80);
  }
  assert.deepEqual(await readTags(new Uint8Array(0)), { title: null, artist: null, sunoId: null });
  await readTags(cat("RIFF", le(0), "WAVE", "data", [255, 255, 255, 255], new Uint8Array(64)));
  await readTags(cat("RIFF", le(0), "WAVE", ...Array(100000).fill(cat("junk", le(0)))));
  await readTags(cat("ID3", [4, 0, 0], safe(2 ** 27), ...Array(100000).fill(frame("TXXX", new Uint8Array(0)))));
  assert.ok(performance.now() - started < 5000);
});

/* ---------------------------------------------------------------- the upload */
const SECRET = "s".repeat(40);
const ME = "00000000-0000-4000-8000-000000000001";
const SONG = "00000000-0000-4000-8000-000000000701";
const cfg = { supabaseUrl: "https://db.example", supabaseKey: "key" };
const auth = { authorization: `Bearer ${"t".repeat(30)}` };
const sign = (text) => createHmac("sha256", SECRET).update(text).digest("hex");
function stage({ held = null, before = false, tool = "suno", song = { owner_id: ME, cover_url: null }, answer, status = 200 } = {}) {
  const files = new Map();
  const calls = [];
  const env = {
    RADIO_UPLOAD_SECRET: SECRET,
    ELEVENLABS_PROVENANCE_KEY: "demo",
    RADIO: { put: async (k, v) => void files.set(k, v), delete: async (k) => void files.delete(k), head: async () => null, get: async () => null },
  };
  globalThis.fetch = async (url, init) => {
    url = String(url);
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: ME });
    if (url.includes("/rest/v1/songs")) return Response.json(song ? [{ id: SONG, made_with: tool, ...song }] : []);
    const name = url.split("/rpc/")[1];
    if (!name) return new Response("", { status: 599 });
    const args = JSON.parse(init.body);
    calls.push([name, args]);
    if (name.endsWith("allowance")) return Response.json(20);
    if (answer) return Response.json(name.endsWith("purged") ? 1 : answer(name, args), { status });
    if (name === "song_file_add_checked" && before) return Response.json({ message: "not found" }, { status: 404 });
    return Response.json({ id: "t1", status: held ? "hidden" : "active", held_reason: held });
  };
  const later = [];
  const ctx = { waitUntil: (p) => void later.push(p) };
  const sendFile = (body) => handleRadio(new Request(`https://onus.social/radio/song-file?song=${SONG}&rights=1&explicit=0&radio=1&split=${body.length}`, { method: "POST", headers: auth, body }), env, ctx, cfg);
  const sendOld = (body) => handleRadio(new Request(`https://onus.social/radio/upload?song=${SONG}&rights=1`, { method: "POST", headers: auth, body }), env, ctx, cfg);
  const picture = (q, body = null) => handlePicture(new Request(`https://onus.social/api/picture${q}`, { method: "POST", headers: auth, body }), env, cfg);
  return { files, calls, later, sendFile, sendOld, picture };
}
const v = (a) => [ME, SONG, a.p_key, a.p_content_type, a.p_bytes, a.p_duration_ms, a.p_car_key ?? "", a.p_car_bytes ?? "", a.p_explicit ? "1" : "0", a.p_on_radio ? "1" : "0", a.p_expires].join("|");

test("the name and the song go to the database signed, from the file and not from the browser", async () => {
  const s = stage();
  const res = await s.sendFile(mp3(suno("Demo | Name")));
  const body = await res.json();
  assert.equal(res.status, 201, JSON.stringify(body));
  assert.equal(body.held, null);
  const [name, a] = s.calls.at(-1);
  assert.equal(name, "song_file_add_checked");
  assert.deepEqual([a.p_suno_name, a.p_suno_id], ["Demo | Name", SID]);
  assert.equal(a.p_ticket, sign(`v3|${v(a)}|${SID}|Demo | Name`));
  const none = stage();
  await none.sendFile(mp3());
  const b = none.calls.at(-1)[1];
  assert.deepEqual([b.p_suno_name, b.p_suno_id, b.p_ticket], [null, null, sign(`v3|${v(b)}||`)]);
});
test("a file that waits is stored, says why, and is not shown to any outside check", async () => {
  for (const held of ["other_name", "name_taken", "same_song"]) {
    const s = stage({ held, tool: "eleven_music" });
    const body = await (await s.sendFile(mp3(suno("Somebody")))).json();
    assert.deepEqual([body.held, body.checking, body.track.status, s.files.size, s.later.length], [held, false, "hidden", 1, 0]);
  }
  const free = stage({ tool: "eleven_music" });
  assert.equal((await (await free.sendFile(mp3())).json()).checking, true);
  await Promise.all(free.later);
  assert.equal((await (await stage({ held: "<b>odd</b>" }).sendFile(mp3())).json()).held, null);
});
test("before the database change the upload works as it did", async () => {
  const s = stage({ before: true });
  const res = await s.sendFile(mp3(suno("Somebody")));
  assert.equal(res.status, 201);
  assert.equal((await res.json()).held, null);
  const [name, a] = s.calls.at(-1);
  assert.equal(name, "song_file_add");
  assert.equal(a.p_ticket, sign(`v2|${v(a)}`));
  assert.ok(!("p_suno_name" in a));
});
test("the old radio upload address runs the same check", async () => {
  const s = stage({ held: "same_song" });
  const body = await (await s.sendOld(mp3(suno("Somebody")))).json();
  assert.equal(body.held, "same_song");
  assert.equal(s.calls.at(-1)[0], "song_file_add_checked");
  assert.equal(s.calls.at(-1)[1].p_on_radio, true);
});

/* ---------------------------------------------------------------- covers */
const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wgARCAAgACADASIAAhEBAxEB/8QAGAABAQEBAQAAAAAAAAAAAAAAAwACAQT/xAAWAQEBAQAAAAAAAAAAAAAAAAAAAQL/2gAMAwEAAhADEAAAAaKkQl5pZcxND6F//8QAFxABAQEBAAAAAAAAAAAAAAAAAQAQEf/aAAgBAQABBQLHFhuQSRFzGIv/xAAYEQEBAAMAAAAAAAAAAAAAAAAAAQIRIf/aAAgBAwEBPwHLqNLH/8QAFxEAAwEAAAAAAAAAAAAAAAAAAAEREP/aAAgBAgEBPwGCLn//xAAUEAEAAAAAAAAAAAAAAAAAAABA/9oACAEBAAY/Agf/xAAZEAEBAQEBAQAAAAAAAAAAAAAAAREhEDH/2gAIAQEAAT8hV8J3w0XUYNEZVLpiFdVx/9oADAMBAAIAAwAAABCV0VH/xAAWEQEBAQAAAAAAAAAAAAAAAAARAQD/2gAIAQMBAT8QlOEmVph3/8QAFxEBAQEBAAAAAAAAAAAAAAAAAREAIf/aAAgBAgEBPxBWpJiCOFvN/8QAGRABAQEBAQEAAAAAAAAAAAAAAQARECFB/9oACAEBAAE/EBCQyyBchOpK+mxcQnyEeQEsGy4H/9k=", "base64");
const sized = (w, h) => {
  const b = Buffer.from(JPEG);
  const i = Math.max(b.indexOf(Buffer.from([0xff, 0xc0])), b.indexOf(Buffer.from([0xff, 0xc2])));
  b.writeUInt16BE(h, i + 5);
  b.writeUInt16BE(w, i + 7);
  return b;
};
const URL_ = `https://onus.social/api/picture/${"b".repeat(32)}.jpg`;
const OLD = `pics/${"a".repeat(32)}.jpg`;

test("a cover of your own song: stored, signed, and the old file goes", async () => {
  const s = stage({ answer: () => ({ url: URL_, kept: false, old: [OLD] }) });
  s.files.set(OLD, new Uint8Array(3));
  const res = await s.picture(`?kind=cover&song=${SONG}`, sized(360, 360));
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { url: URL_, kept: false });
  const [name, a] = s.calls[0];
  assert.equal(name, "song_cover_upload");
  assert.equal(a.p_replace, false);
  assert.equal(a.p_ticket, sign(`cover1|${ME}|${SONG}|${a.p_key}|${a.p_bytes}|0|${a.p_expires}`));
  assert.deepEqual([...s.files.keys()], [a.p_key]);
  assert.deepEqual(s.calls[1], ["song_covers_purged", { p_keys: [OLD] }]);
});
test("a song that has a cover keeps it, unless its owner asks for the new one", async () => {
  const has = { owner_id: ME, cover_url: "https://cdn2.suno.ai/image_demo.jpeg" };
  const s = stage({ song: has });
  const res = await s.picture(`?kind=cover&song=${SONG}`, sized(360, 360));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { url: has.cover_url, kept: true });
  assert.deepEqual([s.files.size, s.calls.length], [0, 0]);
  const again = stage({ song: has, answer: () => ({ url: URL_, kept: false, old: [] }) });
  assert.equal((await again.picture(`?kind=cover&song=${SONG}&replace=1`, sized(360, 360))).status, 201);
  assert.equal(again.calls[0][1].p_replace, true);
  const race = stage({ answer: () => ({ url: has.cover_url, kept: true, old: [] }) });
  assert.deepEqual(await (await race.picture(`?kind=cover&song=${SONG}`, sized(360, 360))).json(), { url: has.cover_url, kept: true });
  assert.equal(race.files.size, 0, "a cover set in between wins, and the new file goes");
});
test("the wrong size, someone else's song and no song are refused, and nothing is stored", async () => {
  for (const [q, body, status, opts] of [
    [`?kind=cover&song=${SONG}`, sized(512, 512), 415],
    [`?kind=cover&song=${SONG}`, sized(360, 359), 415],
    [`?kind=cover&song=${SONG}`, Buffer.from("hello"), 415],
    [`?kind=cover&song=${SONG}`, new Uint8Array(1024 * 1024 + 1), 413],
    ["?kind=cover", sized(360, 360), 400],
    ["?kind=cover&song=x", sized(360, 360), 400],
    [`?kind=cover&song=${SONG}`, sized(360, 360), 403, { song: { owner_id: SONG } }],
    [`?kind=cover&song=${SONG}`, sized(360, 360), 404, { song: null }],
  ]) {
    const s = stage(opts);
    const res = await s.picture(q, body);
    assert.equal(res.status, status, q);
    assert.ok((await res.json()).error);
    assert.deepEqual([s.files.size, s.calls.length], [0, 0]);
  }
  const no = stage({ status: 400, answer: () => ({ message: "You can add 100 covers a day. Try again tomorrow" }) });
  const res = await no.picture(`?kind=cover&song=${SONG}`, sized(360, 360));
  assert.deepEqual([res.status, await res.json(), no.files.size], [409, { error: "You can add 100 covers a day. Try again tomorrow." }, 0]);
});
test("taking a cover off: the owner, or a moderator with a note", async () => {
  const s = stage({ answer: () => ({ old: [OLD] }) });
  s.files.set(OLD, new Uint8Array(3));
  assert.equal((await s.picture(`/remove?kind=cover&song=${SONG}`)).status, 200);
  assert.deepEqual(s.calls[0], ["song_cover_clear", { p_song: SONG }]);
  assert.equal(s.files.size, 0);
  assert.equal((await s.picture(`/remove?kind=cover&song=${SONG}&moderate=1`, "not ok")).status, 200);
  assert.deepEqual(s.calls[2], ["admin_cover_remove", { p_song: SONG, p_note: "not ok" }]);
});
test("every reader of a song's cover takes ONUS's own pictures, and still nothing else", async () => {
  assert.equal(safeCoverUrl(URL_), URL_);
  for (const bad of [URL_.replace("https", "http"), `${URL_}?x=1`, URL_.replace("onus.social", "onus.social.evil.example"), URL_.replace("/api/picture", "/api/picture/.."), "https://onus.social/a.jpg", URL_.replace(".jpg", ".svg")]) assert.equal(safeCoverUrl(bad), null, bad);
  assert.equal(safeCoverUrl("https://cdn2.suno.ai/image_demo.jpeg"), "https://cdn2.suno.ai/image_demo.jpeg");
  if (toProxied) assert.equal(toProxied(URL_, true), `/.proxy/onus/api/picture/${"b".repeat(32)}.jpg`, "inside Discord");
  globalThis.fetch = async () => Response.json([{ cover_url: URL_ }]);
  assert.deepEqual(await (await handleCover(new Request(`https://onus.social/api/song-cover/${SONG}`, { method: "POST" }), {}, { waitUntil() {} }, cfg)).json(), { cover_url: URL_, checked: false });
});
