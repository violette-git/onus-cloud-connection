import assert from "node:assert/strict";
import { test } from "node:test";
import { behind, bend, fades, planBlend } from "./blend.ts";

const A = [12000, 80, 60, 50, 0, 500, 180_000, 179_500];
const B = [12240, 80, 60, 50, 300, 800, 200_000, 199_000];
test("close tempos run together, far ones do not", () => {
  assert.equal(bend(12000, 12240), 1.02);
  assert.equal(bend(8700, 17400), 1);
  assert.equal(bend(12000, 9000), null);
});
test("it starts on a beat of both", () => {
  const p = planBlend(A, B, 185);
  assert.equal(p.length, 8);
  assert.ok(p.out + p.length <= 180.9 && p.out > 171.4, `${p.out}`);
  assert.ok(Math.abs(((179.5 - p.out) / 0.5) % 1) < 1e-9);
  assert.equal(p.in, 0.78);
  assert.equal(p.rate, 1.02);
});
test("without a beat it is short and plain, and skips silence", () => {
  const p = planBlend([12000, 10, 5, 5, 0, 0, 170_000, 169_000], B, 185);
  assert.deepEqual([p.length, p.rate, p.beats, p.in], [3.5, 1, null, 0.25]);
  assert.ok(Math.abs(p.out - 166.9) < 1e-9);
  assert.equal(planBlend(null, null, 100).out, 96.5);
  assert.equal(planBlend(A, B, 20), null);
});
test("how far off the beat", () => {
  const beats = { a: { at: 0, every: 0.5 }, b: { at: 0, every: 0.5 } };
  assert.ok(Math.abs(behind(beats, 10.1, 3) - 0.1) < 1e-9);
  assert.ok(Math.abs(behind(beats, 10, 3.1) + 0.1) < 1e-9);
  const [a, b] = fades(0.5);
  assert.ok(Math.abs(a * a + b * b - 1) < 1e-9);
});
