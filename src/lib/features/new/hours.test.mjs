import assert from "node:assert/strict";
import { test } from "node:test";
import { HOUR, RELEASE_STEPS, awayText, byDay, dayText, hourProblem, planSteps, stepLink, voteEnds } from "./hours.ts";

const NOW = new Date(2026, 11, 27, 9, 0).getTime();
const at = (d, h) => new Date(2026, 11, d, h).toISOString();
test("an artist hour is 30 to 64 minutes", () => {
  const s = (n, min) => Array.from({ length: n }, () => ({ duration_ms: min * 60_000 }));
  assert.match(hourProblem(s(4, 5)), /at least 5/);
  assert.match(hourProblem(s(6, 3)), /half an hour/);
  assert.equal(hourProblem(s(15, 3)), null);
  assert.match(hourProblem(s(20, 4)), /more than an hour/);
  assert.equal(HOUR.maxSongs, 25);
});
test("hours are grouped by the reader's day", () => {
  assert.deepEqual(byDay([at(27, 12), at(27, 13), at(28, 10)], NOW).map((d) => [d.day, d.hours.length]), [["Today", 2], ["Tomorrow", 1]]);
  assert.match(dayText(at(31, 10), NOW), /31/);
});
test("voting time left", () => {
  assert.equal(voteEnds(at(27, 14), NOW), "Voting ends in 5 hours");
  assert.equal(voteEnds(new Date(NOW + 60_000).toISOString(), NOW), "Voting ends in 1 minute");
  assert.equal(voteEnds(at(26, 14), NOW), "Voting is over");
});
test("a plan counts back, and nothing is due before today", () => {
  const far = planSteps("2027-01-27", NOW);
  assert.equal(far.find((s) => s.key === "finish").days, -14);
  const soon = planSteps("2026-12-30", NOW);
  assert.equal(soon.find((s) => s.key === "finish").days, -3);
  assert.equal(soon.find((s) => s.key === "swap").days, 3);
  assert.equal(planSteps("2026-12-27", NOW)[0].days, 0);
  assert.ok(soon.length === RELEASE_STEPS.length);
});
test("days in words", () => {
  assert.equal(awayText("2026-12-27", NOW), "today");
  assert.equal(awayText("2027-01-06", NOW), "in 10 days");
  assert.equal(awayText("2026-12-24", NOW), "3 days ago");
});
test("a step leads somewhere only when it can", () => {
  assert.equal(stepLink("clip", null, "demo"), null);
  assert.equal(stepLink("clip", "x", "demo").to, "/songs/x");
  assert.equal(stepLink("press", null, "demo").to, "/u/demo/press");
  assert.equal(stepLink("add", "x", "demo"), null);
  assert.equal(stepLink("finish", null, "demo"), null);
});
