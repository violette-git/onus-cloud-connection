// The songs added a moment ago: newest first, each once, gone after a few hours, and never a broken page.
import assert from "node:assert/strict";
import { test } from "node:test";
import { justAdded, rememberAdded } from "./justAdded.ts";

const box = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const song = (id) => ({ id, title: `Demo ${id}` });
const HOUR = 3_600_000;

test("keeps what went up, per person, for a few hours", () => {
  const s = box();
  rememberAdded("me", [song("a")], s, 0);
  rememberAdded("me", [song("b"), song("c")], s, HOUR);
  rememberAdded("me", [song("a")], s, 2 * HOUR);
  assert.deepEqual(justAdded("me", s, 2 * HOUR), [song("a"), song("b"), song("c")]);
  assert.deepEqual(justAdded("me", s, 4.5 * HOUR), [song("a")]);
  assert.deepEqual(justAdded("someone", s, HOUR), []);
  rememberAdded("me", Array.from({ length: 300 }, (_, n) => song(`x${n}`)), s, 2 * HOUR);
  assert.equal(justAdded("me", s, 2 * HOUR).length, 100);
});

test("a blocked or broken store is an empty list", () => {
  const bad = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("full"); } };
  rememberAdded("me", [song("a")], bad);
  assert.deepEqual(justAdded("me", bad), []);
  for (const v of ["{", "5", "null", '[{"id":5},null]']) assert.deepEqual(justAdded("me", { getItem: () => v, setItem() {} }), [], v);
  assert.deepEqual(justAdded("me", null), []);
});
