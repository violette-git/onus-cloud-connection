// Your days: the marks, the words, and a celebration that comes once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY_MARKS, celebrate, daysWord, markOf, nextLine, readDays, warmLine, weekday } from "./days.ts";

const week = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"].map((day, i) => ({ day, on: i % 2 === 0 }));

test("reads the answer, and nothing else", () => {
  assert.equal(readDays(null), null);
  assert.equal(readDays({ total: "10", week }), null);
  assert.deepEqual(readDays({ total: 10, guess_days: 4, today: true, month: 6, week, next: 14 }), { total: 10, guess_days: 4, today: true, month: 6, week, next: 14 });
  assert.equal(readDays({ total: 1200, week, next: null }).next, null);
});

test("the way to the next mark", () => {
  assert.equal(nextLine({ total: 10, next: 14 }), "4 days to 14");
  assert.equal(nextLine({ total: 13, next: 14 }), "1 day to 14");
  assert.equal(nextLine({ total: 1001, next: null }), null);
  assert.equal(daysWord(1), "1 day");
  assert.equal(markOf(2), 0);
  assert.equal(markOf(3), 3);
  assert.equal(markOf(29), 14);
  assert.equal(markOf(5000), DAY_MARKS.at(-1));
});

test("a mark is celebrated once", () => {
  assert.equal(celebrate({ total: 14, today: true }, 7), 14);
  assert.equal(celebrate({ total: 14, today: true }, 14), null);
  assert.equal(celebrate({ total: 16, today: false }, 7), 14);
  assert.equal(celebrate({ total: 2, today: true }, null), null);
});

test("a new device does not celebrate an old mark", () => {
  assert.equal(celebrate({ total: 52, today: true }, null), null);
  assert.equal(celebrate({ total: 50, today: false }, null), null);
  assert.equal(celebrate({ total: 50, today: true }, null), 50);
});

test("the words never say anything was missed or lost", () => {
  for (const total of [0, 1, 40]) for (const today of [true, false]) assert.doesNotMatch(warmLine({ total, today }), /streak|lost|lose|miss|broke|reset|\u2014|\u2013/i);
});

test("weekdays stay put in every time zone", () => {
  assert.equal(weekday("2026-12-26"), "Saturday");
  assert.equal(weekday("2026-12-26", "narrow"), "S");
  assert.equal(weekday("nope"), "");
});
