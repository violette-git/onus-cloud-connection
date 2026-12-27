import assert from "node:assert/strict";
import { test } from "node:test";
import { CALL_RATE, level, shoutLine, toRate, trim, wav } from "./shout.ts";

test("48 kHz becomes 16 kHz with the same length in time", () => {
  const s = toRate(new Float32Array(48_000).fill(0.5), 48_000);
  assert.equal(s.length, 16_000);
  assert.ok(Math.abs(s[100] - 0.5) < 1e-6);
});
test("a quiet voice comes up, silence does not", () => {
  assert.ok(Math.abs(Math.max(...level(new Float32Array([0, 0.2, -0.1]))) - 0.8) < 1e-6);
  assert.equal(Math.max(...level(new Float32Array([0.001, 0.002]))), Math.fround(0.002));
});
test("silence around the words goes", () => {
  const s = new Float32Array(CALL_RATE * 4);
  s.fill(0.5, CALL_RATE, CALL_RATE * 3);
  assert.equal(Math.round((trim(s).length / CALL_RATE) * 10) / 10, 2.3);
});
test("the file is a plain WAV", () => {
  const b = wav(new Float32Array([0, 1, -1]));
  assert.equal(new TextDecoder().decode(b.slice(0, 4)), "RIFF");
  assert.equal(b.length, 50);
  assert.equal(new DataView(b.buffer).getInt16(46, true), 32767);
});
test("who it is from and for", () => {
  assert.equal(shoutLine({ kind: "dedication", from: "kim", to: "Sam" }), "For Sam, from @kim");
  assert.equal(shoutLine({ kind: "call", from: "kim", to: null }), "@kim called in");
});
