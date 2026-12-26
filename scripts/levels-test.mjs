// The visualizer's measuring and its worker route. Local only: a made-up sound and a fake song-levels branch.
//   node scripts/levels-test.mjs
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "rolldown";
import { BANDS, FPS, RATE, measure } from "../src/lib/levels/measure.mjs";

const at = (d, band, s) => {
  const v = d[Math.round(s * FPS) * 6 + (band >> 1)];
  return band & 1 ? v >> 4 : v & 15;
};
// Four seconds: silence, a bass note, silence, a high note.
const tone = (rate) => Float32Array.from({ length: rate * 4 }, (_, i) => {
  const t = i / rate;
  return t >= 1 && t < 2 ? 0.5 * Math.sin(2 * Math.PI * 60 * t) : t >= 3 ? 0.5 * Math.sin(2 * Math.PI * 6000 * t) : 0;
});
for (const rate of [RATE, 48000]) {
  const d = measure(tone(rate), rate);
  assert.equal(d.length, 4 * FPS * (BANDS / 2), "six bytes a moment");
  const low = (s) => Math.max(at(d, 0, s), at(d, 1, s));
  const high = (s) => Math.max(at(d, 9, s), at(d, 10, s), at(d, 11, s));
  assert.ok(low(1.5) >= 14 && low(0.5) === 0 && low(2.5) === 0, `the bass shows when it sounds (${rate})`);
  assert.ok(high(3.5) >= 14 && high(1.5) <= 4 && high(2.5) === 0, `the treble shows when it sounds (${rate})`);
}

const tmp = join(dirname(fileURLToPath(import.meta.url)), "..", "node_modules", ".cache", "levels-test");
mkdirSync(tmp, { recursive: true });
const file = join(tmp, `routes-${Date.now()}.mjs`);
await build({ input: "src/radio/routes.ts", platform: "node", logLevel: "warn", output: { file, format: "esm" } });
const { handleRadio, isRadioApi } = await import(pathToFileURL(file).href);
const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const asked = [];
let answer = () => new Response(new Uint8Array(600));
globalThis.fetch = async (u) => (asked.push(String(u)), answer());
const get = (path, method = "GET") => handleRadio(new Request(`https://demo.test${path}`, { method }), {}, { waitUntil() {} }, {});
assert.ok(isRadioApi(`/radio/levels/${ID}`));
let r = await get(`/radio/levels/${ID}`);
assert.equal(r.status, 200);
assert.equal((await r.arrayBuffer()).byteLength, 600);
assert.equal(r.headers.get("content-type"), "application/octet-stream");
assert.ok(asked[0].endsWith(`/song-levels/aa/${ID}`));
answer = () => new Response("no", { status: 404 });
assert.equal((await get(`/radio/levels/${ID}`)).status, 404, "not measured yet");
answer = () => { throw new Error("down"); };
r = await get(`/radio/levels/${ID}`);
assert.equal(r.status, 502);
assert.equal(r.headers.get("cache-control"), "no-store", "a failure is not kept");
asked.length = 0;
for (const bad of ["../index.json", "index.json", `${ID}x`, "%2e%2e%2fmain", ID.toUpperCase()]) assert.equal((await get(`/radio/levels/${bad}`)).status, 404, bad);
assert.equal((await get(`/radio/levels/${ID}`, "POST")).status, 405);
assert.equal(asked.length, 0, "nothing else is ever fetched");
console.log("levels: ok");
