import { test } from "node:test";
import assert from "node:assert/strict";
import * as t from "./tools.ts";

const days = (list) => list.map((n, i) => ({ d: new Date(Date.UTC(2026, 11, 1 + i)).toISOString().slice(0, 10), n }));
test("small counts are only ever a few", () => {
  assert.equal(t.countText(-1), "a few");
  assert.equal(t.countText(1234), "1,234");
  const b = t.dayBars(days([0, -1, 10]), "en-US");
  assert.deepEqual(b.map((x) => x.text), ["0 plays", "a few plays", "10 plays"]);
  assert.deepEqual(b.map((x) => x.height), [0, 0.06, 1]);
});
test("ninety days are drawn as weeks that end today", () => {
  const b = t.dayBars(days(Array.from({ length: 90 }, (_, i) => (i === 89 ? 7 : i === 88 ? -1 : 0))), "en-US");
  assert.equal(b.length, 13);
  assert.equal(b.at(-1).text, "7 or more plays");
});
test("albums and release days", () => {
  assert.equal(t.albumLine(1, 0), "1 song");
  assert.equal(t.albumLine(3, 721000), "3 songs, 12 min");
  assert.equal(t.releaseText("2026-12-30", "2026-12-27", "en-US"), "Out Dec 30, 2026");
  assert.equal(t.releaseText("2026-12-01", "2026-12-27", "en-US"), "Dec 1, 2026");
});
test("two versions", () => {
  assert.deepEqual(t.shares(1, 2), { a: 33, b: 67 });
  assert.equal(t.verdict(0, 0), "No picks yet. Share the link to get some.");
  assert.equal(t.verdict(3, 1), "Too few picks to say yet.");
  assert.equal(t.verdict(9, 7), "Close. It could still go either way.");
  assert.equal(t.verdict(20, 4), "A clear winner.");
  const now = Date.parse("2026-12-27T00:00:00Z");
  assert.equal(t.endsText("2026-12-29T12:00:00Z", now), "Ends in 3 days");
  assert.equal(t.endsText("2026-12-27T12:00:00Z", now), "Ends today");
  assert.equal(t.endsText("2026-12-26T12:00:00Z", now), "Over");
});
test("only a real address turns into a link", () => {
  assert.equal(t.contactHref("me@example.com"), "mailto:me@example.com");
  assert.equal(t.contactHref("https://example.com/book"), "https://example.com/book");
  assert.equal(t.contactHref("javascript:alert(1)"), null);
  assert.equal(t.contactHref("Message me on ONUS"), null);
});
