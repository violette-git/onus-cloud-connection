// The tempo and the beats of made-up songs come out right.   node scripts/levels/feel-test.mjs
import assert from "node:assert/strict";
import { RATE } from "../../src/lib/levels/measure.mjs";
import { feel } from "../../src/lib/levels/feel.mjs";

function song(bpm, secs, { lead = 0, fade = 0, first = 0.2 } = {}) {
  const out = new Float32Array(RATE * secs);
  let r = 1;
  const noise = () => ((r = (r * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = lead * RATE; i < out.length; i++) out[i] = 0.05 * Math.sin((i / RATE) * 2 * Math.PI * 220) + 0.01 * noise();
  const beat = 60 / bpm;
  for (let b = 0, t = lead + first; t < secs; t = lead + first + ++b * beat) {
    const at = Math.floor(t * RATE);
    for (let i = 0; i < RATE * 0.15 && at + i < out.length; i++) out[at + i] += (b % 2 ? 0.35 * noise() * Math.exp(-i / 900) : 0.7 * Math.sin((i / RATE) * 2 * Math.PI * 60) * Math.exp(-i / 2200));
  }
  for (let i = 0; i < fade * RATE; i++) out[out.length - 1 - i] *= (i / (fade * RATE)) ** 2;
  return out;
}
const off = (ms, bpm, first) => {
  const beat = 60_000 / bpm;
  const d = (((ms - first) % beat) + beat) % beat;
  return Math.min(d, beat - d);
};
for (const [bpm, o] of [[92, {}], [128, { lead: 1.5 }], [174, { fade: 6 }], [70.4, {}]]) {
  const f = feel(song(bpm, 100, o));
  const got = f[0] / 100;
  const ok = [1, 2, 0.5].some((m) => Math.abs(got * m - bpm) < 0.15);
  const first = ((o.lead ?? 0) + 0.2) * 1000;
  console.log(bpm, JSON.stringify(f), `beat off by ${off(f[5], Math.max(got, bpm), first).toFixed(0)} and ${off(f[7], Math.max(got, bpm), first).toFixed(0)} ms`);
  assert.ok(ok, `${bpm} came out as ${got}`);
  assert.ok(f[1] > 25, "sure of the beat");
  assert.ok(off(f[5], Math.max(got, bpm), first) < 45 && off(f[7], Math.max(got, bpm), first) < 45, "on the beat at both ends");
  if (o.lead) assert.ok(Math.abs(f[4] - 1500) < 90, `starts at ${f[4]}`);
  if (o.fade) assert.ok(f[6] < 98_500, `the fade is no end: ${f[6]}`);
}
const quiet = new Float32Array(RATE * 60).map((_, i) => 0.02 * Math.sin((i / RATE) * 2 * Math.PI * 110) * (1 + 0.3 * Math.sin(i / RATE)));
const q = feel(quiet);
const l = feel(song(150, 60).map((x) => x * 1.4));
console.log("quiet", JSON.stringify(q), "loud", JSON.stringify(l));
assert.ok(q[2] < l[2] - 25 && q[3] < l[3], "a quiet tone is calmer and darker than drums");
assert.ok(q[1] < 25, "and has no beat to be sure of");
console.log("feel: all checks passed");
