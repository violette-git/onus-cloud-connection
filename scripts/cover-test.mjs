// Checks the cover allowlist (src/cover/parse.ts) and that the cover route (src/cover/route.ts) stays
// switched off (Dec 21 2026: it answers the stored cover and never reads Suno). with
// saved sample pages in scripts/fixtures/cover/. No network: Suno and Supabase are both faked here.
//
//   npm run test:cover
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHmac } from "node:crypto";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fx = (name) => readFileSync(join(root, "scripts/fixtures/cover", name), "utf8");

// Bundle the TypeScript route (and parse.ts) into one temporary module.
const dir = mkdtempSync(join(tmpdir(), "onus-cover-"));
const out = join(dir, "cover.mjs");
await build({
  input: join(root, "src/cover/route.ts"),
  platform: "node",
  logLevel: "warn",
  output: { file: out, format: "esm", codeSplitting: false },
});
const mod = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });
const { handleCover } = mod;
// parse.ts is bundled into the route; reach it through a second small bundle.
const dir2 = mkdtempSync(join(tmpdir(), "onus-cover-"));
const out2 = join(dir2, "parse.mjs");
await build({ input: join(root, "src/cover/parse.ts"), platform: "node", logLevel: "warn", output: { file: out2, format: "esm", codeSplitting: false } });
const { coverFromHtml, isAllowedCover, isSunoPage, sunoSongPage } = await import(pathToFileURL(out2).href);
rmSync(dir2, { recursive: true, force: true });

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.message}`);
  }
}

const ID = "11111111-2222-3333-4444-555555555555";

await test("og:image on cdn2.suno.ai is read", () => {
  assert.equal(coverFromHtml(fx("og-cdn2.html")), `https://cdn2.suno.ai/image_large_${ID}.jpeg`);
});
await test("content before property, single quotes, &amp; decoded", () => {
  assert.equal(coverFromHtml(fx("content-first-single-quotes.html")), "https://cdn1.suno.ai/image_abc.png?width=1200&v=2");
});
await test("off-host og:image is skipped, twitter:image on cdn1 is used", () => {
  assert.equal(coverFromHtml(fx("offhost-og-twitter-ok.html")), "https://cdn1.suno.ai/image_large_xyz.webp");
});
await test("plain http is refused", () => {
  assert.equal(coverFromHtml(fx("http-only.html")), null);
});
await test("look-alike hosts, logins, ports, dot-dot paths and scripts are refused", () => {
  assert.equal(coverFromHtml(fx("lookalikes.html")), null);
});
await test("a page with no image tags gives null", () => {
  assert.equal(coverFromHtml(fx("no-meta.html")), null);
  assert.equal(coverFromHtml(""), null);
});
await test("allowlist edge cases", () => {
  assert.equal(isAllowedCover("https://cdn.suno.ai/image.jpeg"), true);
  assert.equal(isAllowedCover("https://cdn9.suno.ai/a/b_c-d.png"), true);
  assert.equal(isAllowedCover("https://cdn10.suno.ai/a.png"), false);
  assert.equal(isAllowedCover("https://CDN2.SUNO.AI/a.png"), false);
  assert.equal(isAllowedCover("https://cdn2.suno.ai/"), false);
  assert.equal(isAllowedCover("https://cdn2.suno.ai/a b.png"), false);
  assert.equal(isAllowedCover("https://cdn2.suno.ai/a.png#x"), false);
  assert.equal(isAllowedCover("https://cdn2.suno.ai/a.png\"onerror=x"), false);
  assert.equal(isAllowedCover(`https://cdn2.suno.ai/${"a".repeat(201)}`), false);
  assert.equal(isAllowedCover("https://suno.com/song/x.png"), false);
});
await test("the Suno page is built from the song id only", () => {
  assert.equal(sunoSongPage(ID.toUpperCase()), `https://suno.com/song/${ID}`);
  assert.equal(sunoSongPage("../../evil"), null);
  assert.equal(sunoSongPage(""), null);
  assert.equal(isSunoPage(`https://suno.com/song/${ID}`), true);
  assert.equal(isSunoPage(`https://www.suno.com/song/${ID}`), true);
  assert.equal(isSunoPage("https://suno.com.evil.example/song"), false);
  assert.equal(isSunoPage("http://suno.com/song"), false);
});

function htmlResponse(body, url, type = "text/html; charset=utf-8", status = 200) {
  const r = new Response(body, { status, headers: { "content-type": type } });
  Object.defineProperty(r, "url", { value: url });
  return r;
}


// The whole route with Supabase and Suno faked through globalThis.fetch.
const SECRET = "x".repeat(40);
const SONG = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const cfg = { supabaseUrl: "https://example.supabase.co", supabaseKey: "sb_publishable_test" };
const ctx = { waitUntil() {} };
const hmac = (msg) => createHmac("sha256", SECRET).update(msg).digest("hex");

async function withFetch(fake, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    return await fn();
  } finally {
    globalThis.fetch = real;
  }
}

await test("route: switched off, never touches Suno, answers the stored cover", async () => {
  const res = await withFetch(async (url) => {
    if (String(url).endsWith("/rpc/song_cover_claim")) return Response.json(null);
    if (String(url).includes("/rest/v1/songs?id=eq.")) return Response.json([{ cover_url: "https://cdn2.suno.ai/image_large_kept.jpeg" }]);
    throw new Error(`unexpected fetch ${url}`);
  }, () => handleCover(new Request(`https://onus.test/api/song-cover/${SONG}`, { method: "POST" }), { RADIO_UPLOAD_SECRET: SECRET }, ctx, cfg));
  assert.deepEqual(await res.json(), { cover_url: "https://cdn2.suno.ai/image_large_kept.jpeg", checked: false });
});
await test("route: a stored cover off Suno's image host is never passed on", async () => {
  const res = await withFetch(async (url) => {
    if (String(url).endsWith("/rpc/song_cover_claim")) return Response.json(null);
    if (String(url).includes("/rest/v1/songs?id=eq.")) return Response.json([{ cover_url: "https://evil.example/x.jpeg" }]);
    throw new Error(`unexpected fetch ${url}`);
  }, () => handleCover(new Request(`https://onus.test/api/song-cover/${SONG}`, { method: "POST" }), { RADIO_UPLOAD_SECRET: SECRET }, ctx, cfg));
  assert.deepEqual(await res.json(), { cover_url: null, checked: false });
});
await test("route: GET and bad ids are refused without any fetch", async () => {
  await withFetch(async (url) => { throw new Error(`unexpected fetch ${url}`); }, async () => {
    assert.equal((await handleCover(new Request(`https://onus.test/api/song-cover/${SONG}`), { RADIO_UPLOAD_SECRET: SECRET }, ctx, cfg)).status, 405);
    assert.equal((await handleCover(new Request("https://onus.test/api/song-cover/nope", { method: "POST" }), { RADIO_UPLOAD_SECRET: SECRET }, ctx, cfg)).status, 404);
  });
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
