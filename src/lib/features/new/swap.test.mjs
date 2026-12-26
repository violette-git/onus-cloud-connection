// Review swaps: time parsing, the listening wait and the words for what is owed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { boxesFull, formatAt, lengthOf, listenLeft, moreNeeded, parseAt, reviewErrors, sendRefusal, standingLine, swapState } from "./swap.ts";

test("a moment in the song is read as m:ss", () => {
  assert.equal(parseAt("1:23"), 83_000);
  assert.equal(parseAt(" 0:05 "), 5_000);
  assert.equal(parseAt("12.07"), 727_000); // number keypads have a dot and no colon
  assert.equal(parseAt("60:00"), 3_600_000);
  assert.equal(parseAt(""), null);
  assert.equal(parseAt("   "), null);
  for (const bad of ["83", "1:2", "1:60", "60:01", "-1:20", "1:23:45", "chorus"]) assert.equal(parseAt(bad), "bad", bad);
});

test("and written back the same way", () => {
  assert.equal(formatAt(83_000), "1:23");
  assert.equal(formatAt(5_999), "0:05");
  assert.equal(formatAt(3_600_000), "60:00");
  assert.equal(formatAt(-1), "0:00");
});

test("Send waits 45 seconds from the hand-out", () => {
  const t = Date.parse("2026-12-26T12:00:00Z");
  const at = new Date(t).toISOString();
  assert.equal(listenLeft(at, t, t), 45);
  assert.equal(listenLeft(at, t, t + 1_500), 44);
  assert.equal(listenLeft(at, t, t + 45_000), 0);
  assert.equal(listenLeft(at, t + 40_000, t + 41_000), 4, "a song held already keeps its own start");
  assert.equal(listenLeft(at, t - 3_600_000, t - 3_600_000 + 10_000), 35, "a slow device clock never waits longer than 45 seconds");
  assert.equal(listenLeft("not a date", t, t + 5_000), 40);
});

test("what is owed", () => {
  assert.equal(standingLine(0, 0), "Your first song goes in on trust.");
  assert.equal(standingLine(0, 2), "Your next song can go in line.");
  assert.equal(standingLine(1, 1), "Give 1 more review and your next song can go in line.");
  assert.equal(standingLine(3, 1), "Give 3 more reviews and your next song can go in line.");
  assert.deepEqual([0, 1, 2, 3, 5].map(boxesFull), [3, 2, 1, 0, 0]);
});

test("a review needs 40 characters in both boxes, and two different ones", () => {
  const works = "The chorus lifts right when the drums come back in.";
  const change = "The second verse is long. I would cut it in half.";
  assert.deepEqual(reviewErrors({ works, change, at: "1:23" }), {});
  assert.deepEqual(reviewErrors({ works, change, at: "" }), {});
  assert.ok(reviewErrors({ works: "Nice", change, at: "" }).works);
  assert.ok(reviewErrors({ works, change: " ".repeat(60), at: "" }).change);
  assert.ok(reviewErrors({ works, change: works.toUpperCase(), at: "" }).change);
  assert.ok(reviewErrors({ works, change: "x".repeat(601), at: "" }).change);
  assert.ok(reviewErrors({ works, change, at: "soon" }).at);
  assert.equal(lengthOf(" ab "), 2);
  assert.equal(lengthOf("🎧🎧"), 2);
  assert.equal(moreNeeded(""), "At least 40 characters.");
  assert.equal(moreNeeded("x".repeat(39)), "1 more character to go.");
  assert.equal(moreNeeded("x".repeat(40)), null);
});

test("a refused send is told apart", () => {
  assert.equal(sendRefusal("This song is no longer in line. Take the next one"), "gone");
  assert.equal(sendRefusal("You already reviewed this song"), "already");
  assert.equal(sendRefusal("Listen a little longer first"), "early");
  assert.equal(sendRefusal("Failed to fetch"), "other");
});

test("the label on a song in line", () => {
  const s = (closed_at, n) => swapState({ closed_at, wanted: 3, reviews: Array(n) });
  assert.deepEqual(s(null, 0), { open: true, label: "In line" });
  assert.deepEqual(s(null, 2), { open: true, label: "2 of 3 in" });
  assert.deepEqual(s("2026-12-26", 3), { open: false, label: "All 3 in" });
  assert.deepEqual(s("2026-12-26", 1), { open: false, label: "Out of line" });
});
