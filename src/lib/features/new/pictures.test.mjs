// The worker's side of profile pictures (src/pictures): what it takes, what it strips, and what it does with old files.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";

// The worker's files import their neighbours without an ending, as the site's build does.
registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(name)) {
      const ts = new URL(`${name}.ts`, ctx.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, ctx);
    }
    return next(name, ctx);
  },
});
const { cleanJpeg } = await import("../../../pictures/jpeg.ts");
const { handlePicture, isPictureApi } = await import("../../../pictures/routes.ts");
const { OWNED_KEY } = await import("../../../account/routes.ts");

const BASELINE = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wAARCAAgACADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwBQQKRiDVWSQililLGpcWKquZ3J5DharKC5q00ZdabHHs61pG7VgjZISSLcKjjTa1XgoIqCRcGhSsrMOVt2J4mB4qVogw4qlE2GrQjb5aE3fQqULH//2Q==", "base64");
const PROGRESSIVE = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABsSFBcUERsXFhceHBsgKEIrKCUlKFE6PTBCYFVlZF9VXVtqeJmBanGQc1tdhbWGkJ6jq62rZ4C8ybqmx5moq6T/2wBDARweHigjKE4rK06kbl1upKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKSkpKT/wgARCAAgACADASIAAhEBAxEB/8QAGAABAQEBAQAAAAAAAAAAAAAAAwACAQT/xAAWAQEBAQAAAAAAAAAAAAAAAAAAAQL/2gAMAwEAAhADEAAAAaKkQl5pZcxND6F//8QAFxABAQEBAAAAAAAAAAAAAAAAAQAQEf/aAAgBAQABBQLHFhuQSRFzGIv/xAAYEQEBAAMAAAAAAAAAAAAAAAAAAQIRIf/aAAgBAwEBPwHLqNLH/8QAFxEAAwEAAAAAAAAAAAAAAAAAAAEREP/aAAgBAgEBPwGCLn//xAAUEAEAAAAAAAAAAAAAAAAAAABA/9oACAEBAAY/Agf/xAAZEAEBAQEBAQAAAAAAAAAAAAAAAREhEDH/2gAIAQEAAT8hV8J3w0XUYNEZVLpiFdVx/9oADAMBAAIAAwAAABCV0VH/xAAWEQEBAQAAAAAAAAAAAAAAAAARAQD/2gAIAQMBAT8QlOEmVph3/8QAFxEBAQEBAAAAAAAAAAAAAAAAAREAIf/aAAgBAgEBPxBWpJiCOFvN/8QAGRABAQEBAQEAAAAAAAAAAAAAAQARECFB/9oACAEBAAE/EBCQyyBchOpK+mxcQnyEeQEsGy4H/9k=", "base64");
const part = (marker, body) => Buffer.concat([Buffer.from([0xff, marker, (body.length + 2) >> 8, (body.length + 2) & 255]), Buffer.from(body)]);
const withHidden = (jpeg) =>
  Buffer.concat([jpeg.subarray(0, 2), part(0xe1, "Exif\0\0 GPS 10.2 N 40.8 W"), part(0xfe, "a hidden note"), part(0xed, "Photoshop 3.0"), jpeg.subarray(2), Buffer.from("<script>after the end</script>")]);
/** The same picture claiming another size in its frame header: enough for checks on size, never drawn. */
const sized = (w, h) => {
  const b = Buffer.from(BASELINE);
  const i = b.indexOf(Buffer.from([0xff, 0xc0]));
  b.writeUInt16BE(h, i + 5);
  b.writeUInt16BE(w, i + 7);
  return b;
};

test("keeps the picture and drops everything hidden in the file", () => {
  for (const jpeg of [BASELINE, PROGRESSIVE]) {
    const clean = cleanJpeg(withHidden(jpeg));
    assert.deepEqual([clean.width, clean.height], [32, 32]);
    const text = Buffer.from(clean.bytes).toString("latin1");
    for (const word of ["Exif", "GPS", "hidden", "Photoshop", "script"]) assert.ok(!text.includes(word), word);
    assert.deepEqual(Buffer.from(clean.bytes), Buffer.from(cleanJpeg(jpeg).bytes));
    assert.deepEqual(Buffer.from(cleanJpeg(clean.bytes).bytes), Buffer.from(clean.bytes));
  }
});
test("refuses what is not a whole JPEG", () => {
  assert.equal(cleanJpeg(readFileSync(new URL("../../../../scripts/fixtures/logo-see-through.png", import.meta.url))), null);
  assert.equal(cleanJpeg(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'/>".repeat(9))), null);
  assert.equal(cleanJpeg(new Uint8Array(500)), null);
  for (let n = 0; n < BASELINE.length; n++) assert.equal(cleanJpeg(BASELINE.subarray(0, n)), null, `cut at ${n}`);
});
test("hands photos from phones back unturned but without their place", () => {
  const photo = readFileSync(new URL("../../../../scripts/fixtures/photo-tall-turned.jpg", import.meta.url));
  assert.ok(photo.includes("DemoCam"));
  assert.ok(!Buffer.from(cleanJpeg(photo).bytes).includes("DemoCam"));
});

const SECRET = "s".repeat(40);
const ME = "00000000-0000-4000-8000-000000000001";
const OLD = `pics/${"a".repeat(32)}.jpg`;
const cfg = { supabaseUrl: "https://db.example", supabaseKey: "key" };
function stage({ answer = () => ({ url: "https://onus.social/api/picture/x.jpg", old: [OLD] }), status = 200, signedIn = true, stuck = [] } = {}) {
  const files = new Map([[OLD, new Uint8Array(3)]]);
  const calls = [];
  const env = {
    RADIO_UPLOAD_SECRET: SECRET,
    RADIO: {
      put: async (k, v, o) => void files.set(k, v, o),
      delete: async (k) => {
        if (stuck.includes(k)) throw new Error("not now");
        files.delete(k);
      },
      head: async (k) => (files.has(k) ? { key: k, size: files.get(k).length, httpEtag: '"e"' } : null),
      get: async (k) => (files.has(k) ? { key: k, size: files.get(k).length, httpEtag: '"e"', body: new Response(files.get(k)).body } : null),
    },
  };
  globalThis.fetch = async (url, init) => {
    if (url.endsWith("/auth/v1/user")) return signedIn ? Response.json({ id: ME }) : new Response("{}", { status: 401 });
    const name = url.split("/rpc/")[1];
    const args = JSON.parse(init.body);
    calls.push([name, args]);
    return name === "profile_pictures_purged" ? Response.json(args.p_keys.length) : Response.json(answer(args), { status });
  };
  const send = (path, body, { method = "POST", headers = {} } = {}) =>
    handlePicture(new Request(`https://onus.social${path}`, { method, headers: { authorization: `Bearer ${"t".repeat(30)}`, ...headers }, body }), env, cfg);
  return { files, calls, send, env };
}

test("a good picture is stored clean, signed for the database, and the old file goes", async () => {
  const s = stage();
  const res = await s.send("/api/picture?kind=avatar", withHidden(sized(512, 512)));
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { url: "https://onus.social/api/picture/x.jpg" });
  const [name, a] = s.calls[0];
  assert.equal(name, "profile_picture_set");
  assert.match(a.p_key, /^pics\/[0-9a-f]{32}\.jpg$/);
  assert.equal(a.p_ticket, createHmac("sha256", SECRET).update(`pic1|${ME}|avatar|${a.p_key}|${a.p_bytes}|${a.p_expires}`).digest("hex"));
  assert.deepEqual([...s.files.keys()], [a.p_key]);
  assert.equal(s.files.get(a.p_key).length, a.p_bytes);
  assert.ok(!Buffer.from(s.files.get(a.p_key)).includes("GPS"));
  assert.deepEqual(s.calls[1], ["profile_pictures_purged", { p_keys: [OLD] }]);
});
test("the wrong size, not a picture, too large, no kind and signed out are refused, and nothing is stored", async () => {
  for (const [path, body, status, opts] of [
    ["/api/picture?kind=avatar", sized(600, 512), 415],
    ["/api/picture?kind=banner", sized(512, 512), 415],
    ["/api/picture?kind=avatar", Buffer.from("hello"), 415],
    ["/api/picture?kind=avatar", new Uint8Array(1024 * 1024 + 1), 413],
    ["/api/picture?kind=cover", sized(512, 512), 400],
    ["/api/picture?kind=avatar", sized(512, 512), 401, { signedIn: false }],
  ]) {
    const s = stage(opts);
    const res = await s.send(path, body);
    assert.equal(res.status, status, path);
    assert.ok((await res.json()).error);
    assert.deepEqual([s.files.size, s.calls.length], [1, 0]);
  }
});
test("when the database says no, its words are passed on and the new file is deleted", async () => {
  const s = stage({ status: 400, answer: () => ({ message: "You can change your pictures 20 times a day. Try again tomorrow" }) });
  const res = await s.send("/api/picture?kind=banner", sized(1800, 600));
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: "You can change your pictures 20 times a day. Try again tomorrow." });
  assert.deepEqual([...s.files.keys()], [OLD]);
});
test("before the database change is in, it says it is not on yet", async () => {
  const s = stage({ status: 404, answer: () => ({}) });
  assert.equal((await s.send("/api/picture?kind=avatar", sized(512, 512))).status, 503);
  assert.deepEqual([...s.files.keys()], [OLD]);
});
test("removing: your own, or someone else's as a moderator with a note", async () => {
  const s = stage({ answer: () => ({ old: [OLD, "radio/x.mp3", 4] }) });
  assert.equal((await s.send("/api/picture/remove?kind=banner", null)).status, 200);
  assert.deepEqual(s.calls[0], ["profile_picture_clear", { p_kind: "banner" }]);
  assert.equal(s.files.size, 0);
  const other = "00000000-0000-4000-8000-000000000009";
  assert.equal((await s.send(`/api/picture/remove?kind=avatar&user=${other}`, "not ok")).status, 200);
  assert.deepEqual(s.calls.at(-2), ["admin_picture_remove", { p_user: other, p_kind: "avatar", p_note: "not ok" }]);
  assert.equal((await s.send("/api/picture/remove?kind=avatar&user=me", null)).status, 400);
});
test("a file that would not go is not called gone", async () => {
  const s = stage({ stuck: [OLD] });
  assert.equal((await s.send("/api/picture?kind=avatar", sized(512, 512))).status, 201);
  assert.ok(!s.calls.some(([n]) => n === "profile_pictures_purged"));
});
test("anyone can load a picture, on any site, and keep it", async () => {
  const s = stage();
  const path = `/api/picture/${"a".repeat(32)}.jpg`;
  const res = await s.send(path, undefined, { method: "GET" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/jpeg");
  assert.match(res.headers.get("cache-control"), /immutable/);
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await res.arrayBuffer()).byteLength, 3);
  assert.equal((await s.send(path, undefined, { method: "GET", headers: { "if-none-match": '"e"' } })).status, 304);
  const head = await s.send(path, undefined, { method: "HEAD" });
  assert.equal(head.headers.get("content-length"), "3");
  assert.equal((await s.send(`/api/picture/${"b".repeat(32)}.jpg`, undefined, { method: "GET" })).status, 404);
  assert.equal((await s.send("/api/picture/../radio.mp3", undefined, { method: "GET" })).status, 404);
  assert.equal((await s.send("/api/picture", undefined, { method: "GET" })).status, 405);
});
test("only picture addresses are answered here, and account deletion knows the files", () => {
  assert.ok(isPictureApi("/api/picture") && isPictureApi("/api/picture/remove") && !isPictureApi("/api/pictures") && !isPictureApi("/api/account/delete"));
  assert.ok(OWNED_KEY.test(OLD) && OWNED_KEY.test(`radio/${"a".repeat(32)}.wav`) && !OWNED_KEY.test(`pics/${"a".repeat(32)}.wav`) && !OWNED_KEY.test("pics/../x.jpg"));
});
