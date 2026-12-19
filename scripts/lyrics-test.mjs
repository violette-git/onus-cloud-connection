// Lyrics route checks: parsing Suno clip JSON, cleaning, id checks and the 404. Local only, no network.
//   npm run test:lyrics
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "lyrics-test");
mkdirSync(tmp, { recursive: true });
const file = join(tmp, `lyrics-${Date.now()}.mjs`);
await build({ input: join(root, "src/radio/lyrics.ts"), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
const { cleanLyrics, lyricsFromClip, handleLyrics, LYRICS_MAX, cleanStyle, styleFromClip, STYLE_MAX } = await import(pathToFileURL(file).href);

let passed = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); passed++; } catch (e) { failures.push(`${name}: ${e?.stack ?? e}`); }
}
const ID = "c8e4c494-2c58-4e8e-9912-3f7006f1dd8c";
const ctx = { waitUntil() {} };

await test("reads metadata.prompt of a gen clip", () => {
  assert.equal(lyricsFromClip({ metadata: { type: "gen", prompt: "[Verse 1]\r\nDemo line\r\n\r\n\r\n\r\nDemo two  " } }), "[Verse 1]\nDemo line\n\nDemo two");
});
await test("instrumental gives empty", () => {
  assert.equal(lyricsFromClip({ metadata: { type: "gen", prompt: "words", make_instrumental: true } }), "");
});
await test("unknown type gives empty", () => {
  assert.equal(lyricsFromClip({ metadata: { type: "upload", prompt: "a description" } }), "");
});
await test("missing metadata gives empty", () => {
  assert.equal(lyricsFromClip(null), "");
  assert.equal(lyricsFromClip({}), "");
  assert.equal(lyricsFromClip({ metadata: { prompt: 12 } }), "");
});
await test("strips tags and control characters", () => {
  assert.equal(cleanLyrics("<b>Demo</b> line\u0000\u200b<script>x</script>"), "Demo linex");
});
await test("caps length on a word boundary", () => {
  const out = cleanLyrics("demo ".repeat(2000));
  assert.ok(out.length <= LYRICS_MAX);
  assert.ok(out.endsWith("demo"));
});
await test("route rejects a bad id", async () => {
  const r = await handleLyrics(new Request("https://onus.test/radio/lyrics?suno=nope"), ctx, async () => { throw new Error("no fetch"); });
  assert.equal(r.status, 400);
});
await test("route passes 404 through", async () => {
  const r = await handleLyrics(new Request(`https://onus.test/radio/lyrics?suno=${ID}`), ctx, async () => new Response("{}", { status: 404 }));
  assert.equal(r.status, 404);
});
await test("route returns lyrics and caches a day", async () => {
  let asked = "";
  const r = await handleLyrics(new Request(`https://onus.test/radio/lyrics?suno=${ID.toUpperCase()}`), ctx, async (u) => {
    asked = String(u);
    return new Response(JSON.stringify({ metadata: { type: "gen", prompt: "Demo lyric", tags: "dark trap,  <b>female vocals</b>\n\nlo-fi" } }), { status: 200 });
  });
  assert.equal(asked, `https://studio-api.prod.suno.com/api/clip/${ID}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control"), /max-age=86400/);
  assert.deepEqual(await r.json(), { lyrics: "Demo lyric", style: "dark trap, female vocals, lo-fi" });
});
await test("style reads metadata.tags, even on instrumentals", () => {
  assert.equal(styleFromClip({ metadata: { type: "gen", tags: "ambient, piano", make_instrumental: true } }), "ambient, piano");
  assert.equal(styleFromClip({ metadata: { prompt: "x" } }), "");
  assert.equal(styleFromClip(null), "");
});
await test("style cleaning strips control chars and caps length", () => {
  assert.equal(cleanStyle("pop\u0000\u200b,, ,  rock\r\n"), "pop, rock");
  const long = cleanStyle("word, ".repeat(400));
  assert.ok(long.length <= STYLE_MAX, `length ${long.length}`);
  assert.ok(!/[,\s]$/.test(long));
});
await test("route answers empty style when the clip has none", async () => {
  const r = await handleLyrics(new Request(`https://onus.test/radio/lyrics?suno=${ID}`), ctx, async () => new Response(JSON.stringify({ metadata: { type: "gen", prompt: "x" } }), { status: 200 }));
  assert.deepEqual(await r.json(), { lyrics: "x", style: "" });
});
await test("route says 502 when Suno fails", async () => {
  const r = await handleLyrics(new Request(`https://onus.test/radio/lyrics?suno=${ID}`), ctx, async () => new Response("x", { status: 500 }));
  assert.equal(r.status, 502);
});
await test("POST is refused", async () => {
  const r = await handleLyrics(new Request(`https://onus.test/radio/lyrics?suno=${ID}`, { method: "POST" }), ctx);
  assert.equal(r.status, 405);
});

if (failures.length) { console.error(failures.join("\n\n")); console.error(`${failures.length} failed, ${passed} passed`); process.exit(1); }
console.log(`lyrics checks passed (${passed})`);
