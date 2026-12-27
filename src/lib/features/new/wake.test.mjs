import { test } from "node:test";
import assert from "node:assert/strict";
import { daysText, readTime, timeValue, whenText } from "./wake.ts";

test("days are said the short way", () => {
  assert.equal(daysText([]), "Once");
  assert.equal(daysText([5, 1, 2, 3, 4]), "Weekdays");
  assert.equal(daysText([7, 6]), "Weekends");
  assert.equal(daysText([1, 2, 3, 4, 5, 6, 7]), "Every day");
  assert.equal(daysText([3, 1, 1]), "Mon, Wed");
});
test("times go to a time field and back", () => {
  assert.equal(timeValue(7, 5), "07:05");
  assert.deepEqual(readTime("07:05"), { hour: 7, minute: 5 });
  assert.deepEqual(readTime("23:59:00"), { hour: 23, minute: 59 });
  for (const bad of ["", "24:00", "7", "10:75"]) assert.equal(readTime(bad), null);
});
test("the next ring in words", () => {
  const now = new Date(2026, 11, 26, 23, 0).getTime();
  const at = (...a) => whenText(new Date(...a).getTime(), now, "en-US").replace(/\u202f/g, " ");
  assert.equal(at(2026, 11, 26, 23, 30), "Today at 11:30 PM");
  assert.equal(at(2026, 11, 27, 7, 30), "Tomorrow at 7:30 AM");
  assert.equal(at(2026, 11, 29, 7, 30), "Tuesday at 7:30 AM");
});
