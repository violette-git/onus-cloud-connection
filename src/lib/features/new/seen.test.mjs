// node --experimental-strip-types --no-warnings --test src/lib/features/new/seen.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { seenBetween, seenInGroup, seenWords } from "./seen.ts";

const at = (m) => new Date(Date.parse("2027-01-02T18:00:00Z") + m * 60000).toISOString();
const say = (id, who, m, read = null, more = {}) => ({ id, sender_id: who, created_at: at(m), read_at: read === null ? null : at(read), ...more });

test("two people: the newest of mine, and how far they got", () => {
  assert.deepEqual([...seenBetween([say("a", "me", 1, 2), say("b", "you", 3, 4), say("c", "me", 5, 6)], "me")], [["c", at(6)]]);
  assert.deepEqual([...seenBetween([say("a", "me", 1, 2), say("b", "me", 3)], "me")], [["b", null], ["a", at(2)]]);
  assert.equal(seenBetween([say("a", "you", 1, 2)], "me").size, 0);
});
test("a deleted message, and one from before this was live, get no line", () => {
  assert.equal(seenBetween([say("a", "me", 1, 2, { deleted_at: at(3) })], "me").size, 0);
  assert.equal(seenBetween([{ ...say("a", "me", 1, 2), created_at: "2026-12-20T10:00:00Z" }], "me").size, 0);
});
test("a group: who looked since, not who came later or doesn't show it", () => {
  const people = [{ id: "me", seen_at: null }, { id: "a", joined_at: at(0), seen_at: at(9) }, { id: "b", joined_at: at(0), seen_at: at(4) }, { id: "c", joined_at: at(8), seen_at: at(9) }, { id: "d", joined_at: at(0), seen_at: null }];
  assert.deepEqual(seenInGroup(people, "me", at(5)).who.map((p) => p.id), ["a"]);
  const s = seenInGroup(people.slice(0, 4), "me", at(3));
  assert.deepEqual([s.who.length, s.all], [2, true]);
  assert.equal(seenInGroup(people, "me", "2026-12-20T10:00:00Z"), null);
});
test("words", () => {
  assert.equal(seenWords(at(0), new Date(Date.parse(at(0)) + 5 * 86400000)).startsWith("Seen Jan "), true);
  assert.match(seenWords(at(0), new Date(at(1))), /^Seen \d+:\d\d/);
});
