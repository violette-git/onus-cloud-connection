// Checks that GET /radio/lyrics stays switched off (src/radio/lyrics.ts): it never calls Suno and
// answers 410 with a plain message. ONUS no longer reads lyrics or styles from Suno (Dec 21 2026).
//
//   npm run test:lyrics
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = mkdtempSync(join(tmpdir(), "onus-lyrics-"));
const out = join(dir, "lyrics.mjs");
await build({ input: join(root, "src/radio/lyrics.ts"), platform: "node", logLevel: "warn", output: { file: out, format: "esm", codeSplitting: false } });
const { handleLyrics } = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });

let failed = 0, passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`ok  ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}`); console.log(e); }
}
const realFetch = globalThis.fetch;
const calls = [];
globalThis.fetch = async (u) => { calls.push(String(u)); throw new Error("no network in tests"); };

await test("route answers 410 and never calls out", async () => {
  const res = await handleLyrics(new Request("https://onus.social/radio/lyrics?suno=11111111-2222-3333-4444-555555555555"), { waitUntil() {} });
  assert.equal(res.status, 410);
  const body = await res.json();
  assert.equal(body.lyrics, "");
  assert.match(body.error, /Paste or type your lyrics/);
  assert.deepEqual(calls, []);
});
await test("POST is refused", async () => {
  const res = await handleLyrics(new Request("https://onus.social/radio/lyrics", { method: "POST" }), { waitUntil() {} });
  assert.equal(res.status, 405);
});
globalThis.fetch = realFetch;
console.log(`${failed} failed, ${passed} passed`);
if (failed) process.exit(1);
