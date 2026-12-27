import assert from "node:assert/strict";
import { test } from "node:test";
import { commentInHash, namesIn, putTag, tagParts, typingTag } from "./tags.ts";

const ann = { id: "1", handle: "ann_new" };
const bob = { id: "2", handle: "Bob_99" };
const flat = (parts) => parts.map((p) => ("tag" in p ? `[${p.text}]` : p.text)).join("");

test("only names someone was found for become tags, with the handle they have now", () => {
  const tags = [{ handle: "ann", user: ann }, { handle: "BOB_99", user: bob }, { handle: "gone", user: null }];
  assert.equal(flat(tagParts("hey @Ann, (@bob_99) and @gone or @nobody", tags)), "hey [@ann_new], ([@Bob_99]) and @gone or @nobody");
  assert.equal(flat(tagParts("@ann @ann\n@ann!", tags)), "[@ann_new] [@ann_new]\n[@ann_new]!");
  assert.equal(flat(tagParts("me@ann.com suno.com/@ann @@ann @ann_x", tags)), "me@ann.com suno.com/@ann @@ann @ann_x");
  assert.deepEqual(tagParts("plain", tags), [{ text: "plain" }]);
  assert.deepEqual(tagParts("@ann", undefined), [{ text: "@ann" }]);
});
test("the same names as the database counts", () => {
  // The first line is the one in supabase/tests/send_songs_and_tags_test.sql.
  assert.deepEqual(namesIn("hey @BOB_99, hear this. write me at dan@cat.com or suno.com/@eve @nobody @fa @dan @bob_99_x"), ["bob_99", "nobody", "dan", "bob_99_x"]);
  assert.deepEqual(namesIn(`@${"a".repeat(24)} @${"a".repeat(25)}`), ["a".repeat(24)]);
});
test("a name is being typed only right before the cursor", () => {
  assert.deepEqual(typingTag("hi @", 4), { at: 3, q: "" });
  assert.deepEqual(typingTag("hi @bo", 6), { at: 3, q: "bo" });
  assert.deepEqual(typingTag("@bo rest", 3), { at: 0, q: "bo" });
  for (const [t, c] of [["hi", 2], ["me@bo", 5], ["hi @bo ", 7], ["@bob", 2], ["x/@bo", 5], [`@${"a".repeat(25)}`, 26]]) assert.equal(typingTag(t, c), null, t);
});
test("picking a name", () => {
  assert.deepEqual(putTag("hi @bo", 3, 6, "Bob_99"), { text: "hi @Bob_99 ", caret: 11 });
  assert.deepEqual(putTag("@bo rest", 0, 3, "bobby"), { text: "@bobby rest", caret: 7 });
  assert.deepEqual(putTag("(@bo)", 1, 4, "bobby"), { text: "(@bobby)", caret: 7 });
});
test("an address that points at a comment", () => {
  const id = "00000000-0000-4000-8000-000000001010";
  assert.equal(commentInHash(`#comment-${id}`), id);
  for (const h of ["", "#comments", "#comment-", `#comment-${id}x`]) assert.equal(commentInHash(h), null, h);
});
