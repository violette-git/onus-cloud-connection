import { test } from "node:test";
import assert from "node:assert/strict";
import * as m from "./moments.ts";

test("times read back as they are written", () => {
  assert.equal(m.momentText(83.9), "1:23");
  assert.equal(m.momentText(0), "0:00");
  assert.equal(m.momentText(3723), "1:02:03");
  for (const s of [0, 5, 59, 60, 83, 754, 3600, 3723, 7200]) assert.equal(m.parseMoment(m.momentText(s)), s);
});

test("typed times", () => {
  assert.equal(m.parseMoment(" 1:23 "), 83);
  assert.equal(m.parseMoment("83"), 83);
  assert.equal(m.parseMoment("75:00"), 4500);
  for (const bad of ["", "1:2", "1:75", "1:75:00", "1.23", "-1:00", "abc", "1:23:", "1:234"]) assert.equal(m.parseMoment(bad), null, bad);
});

test("steps stay inside the song", () => {
  assert.equal(m.stepMoment(0, -1, 100), 0);
  assert.equal(m.stepMoment(83, 1, null), 84);
  assert.equal(m.stepMoment(100, 1, 100.4), 100);
  assert.equal(m.stepMoment(7200, 1, null), 7200);
});

test("the second a comment gets by itself", () => {
  assert.equal(m.ownMoment(83.4, 151, true), 83.4);
  assert.equal(m.ownMoment(0, 151, true), 0, "from the first second on");
  assert.equal(m.ownMoment(83, 151, false), 83, "paused to write");
  assert.equal(m.ownMoment(0, 151, false), null, "never started");
  assert.equal(m.ownMoment(151, 151, false), null, "run out");
  assert.equal(m.ownMoment(null, 151, true), null);
});

test("a time that can't be is refused in words", () => {
  assert.equal(m.momentTrouble("1:23", 151), null);
  assert.equal(m.momentTrouble("1:23", null), null);
  assert.match(m.momentTrouble("soon", null), /like 1:23/);
  assert.match(m.momentTrouble("4:00", 151), /ends at 2:31/);
  assert.match(m.momentTrouble("200:00", null), /two hours/);
});

const c = (id, at_ms, more = {}) => ({ id, at_ms, parent_id: null, body: `words ${id}`, author: { handle: "demo", display_name: "Demo" }, ...more });

test("only a comment on the song itself has a moment, and a database without the column has none", () => {
  assert.equal(m.momentOf(c("a", 83000)), 83);
  assert.equal(m.momentOf(c("a", 0)), 0);
  assert.equal(m.momentOf(c("a", 83000, { parent_id: "b" })), null);
  assert.equal(m.momentOf({ id: "a", parent_id: null }), null);
  assert.equal(m.momentOf(c("a", null)), null);
});

test("sorting by moment needs three", () => {
  assert.equal(m.canSortByMoment([c("a", 1), c("b", 2)]), false);
  assert.equal(m.canSortByMoment([c("a", 1), c("b", 2), c("d", null)]), false);
  assert.equal(m.canSortByMoment([c("a", 1), c("b", 2), c("d", 0)]), true);
});

test("marks: in order, named, without the buried ones", () => {
  const marks = m.marksOf([c("b", 90000), c("a", 5000, { author: null }), c("x", 6000), c("n", null)], new Map([["x", { ups: 0, downs: 5 }]]));
  assert.deepEqual(marks.map((k) => [k.id, k.at, k.who]), [["a", 5, "Someone"], ["b", 90, "Demo"]]);
});

test("a long comment is cut at a word, on one line", () => {
  const t = m.oneLine(`first\n\nsecond ${"longer words ".repeat(20)}`);
  assert.ok(Array.from(t).length <= 90 && t.endsWith("…") && t.startsWith("first second") && !/\s…$/.test(t));
  assert.equal(m.oneLine("short"), "short");
});

test("ticks: none past the end, one for marks on the same spot", () => {
  const marks = m.marksOf([c("a", 10000), c("b", 10100), c("d", 100000), c("e", 250000)]);
  assert.deepEqual(m.tickPlaces(marks, 200), [0.05, 0.5]);
  assert.deepEqual(m.tickPlaces(marks, 0), []);
});

test("one comment shows at a time, for three seconds: the best liked of a crowd on time, the others after it", () => {
  const scores = new Map([["b", { ups: 5, downs: 0 }]]);
  const plan = m.peekPlan(m.marksOf([c("a", 10000), c("b", 11000), c("d", 12000), c("e", 20000)], scores));
  assert.deepEqual(plan.map((k) => [k.id, k.from]), [["b", 11], ["a", 14], ["d", 17], ["e", 20]]);
  assert.equal(m.peekAt(plan, 10.9), null);
  assert.equal(m.peekAt(plan, 11)?.id, "b");
  assert.equal(m.peekAt(plan, 13.9)?.id, "b");
  assert.equal(m.peekAt(plan, 14)?.id, "a");
  assert.equal(m.peekAt(plan, 23), null);
  for (let t = 0; t < 30; t += 0.25) assert.ok(plan.filter((k) => t >= k.from && t < k.from + m.PEEK_S).length <= 1);
  const crowd = m.peekPlan(m.marksOf(Array.from({ length: 9 }, (_, i) => c(`x${i}`, 10000))));
  assert.deepEqual(crowd.map((k) => k.from), [10, 13, 16], "none shows long after its second");
});
