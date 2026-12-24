import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_QUEUE, current, makeQueue, nextIndex, nudge, playLast, playNext, readQueue, shuffleRest, takeOut, unshuffle } from "./queue.ts";

const t = (id) => ({ id, title: id, handle: "a", cover_url: null, audio: `https://x/${id}.mp3`, explicit: false, duration_ms: 1000, made_with: null, model_version: null, ai_level: null });
const ids = (q) => q.list.map((x) => x.id).join("");
const abc = (at = "b") => makeQueue(["a", "b", "c", "d"].map(t), at, "Test");

test("starts on the tapped song and drops repeats", () => {
  const q = makeQueue([t("a"), t("b"), t("a")], "b", "Test");
  assert.equal(ids(q), "ab");
  assert.equal(current(q).id, "b");
  assert.equal(makeQueue([t("a")], "zzz", "Test").index, 0);
});
test("play next goes right after the current song, from before or after it", () => {
  assert.equal(ids(playNext(abc(), t("x"))), "abxcd");
  const moved = playNext(abc("c"), t("a"));
  assert.equal(ids(moved), "bcad");
  assert.equal(current(moved).id, "c");
  assert.equal(playNext(abc(), t("b")).index, 1);
  assert.equal(ids(playNext(EMPTY_QUEUE, t("x"))), "x");
});
test("play last, take out and nudge keep the current song", () => {
  assert.equal(ids(playLast(abc(), t("x"))), "abcdx");
  assert.equal(ids(playLast(abc(), t("c"))), "abcd");
  assert.equal(current(takeOut(abc(), "a")).id, "b");
  assert.equal(ids(takeOut(abc(), "b")), "abcd");
  const n = nudge(abc(), "c", -1);
  assert.equal(ids(n), "acbd");
  assert.equal(current(n).id, "b");
  assert.equal(ids(nudge(abc(), "a", -1)), "abcd");
});
test("shuffle leaves what was heard and the current song, and can be undone", () => {
  const q = shuffleRest(abc(), () => 0);
  assert.equal(ids(q).slice(0, 2), "ab");
  assert.equal([...ids(q)].sort().join(""), "abcd");
  const back = unshuffle(playNext(q, t("x")), ["a", "b", "c", "d"]);
  assert.equal(ids(back), "abcdx");
  assert.equal(current(back).id, "b");
});
test("the end of the queue", () => {
  assert.equal(nextIndex(abc("d"), false), null);
  assert.equal(nextIndex(abc("d"), true), 0);
  assert.equal(nextIndex(EMPTY_QUEUE, true), null);
});
test("a broken saved queue reads as empty", () => {
  assert.equal(readQueue("{"), EMPTY_QUEUE);
  assert.equal(readQueue(null), EMPTY_QUEUE);
  assert.equal(readQueue(JSON.stringify({ list: [{ id: 1 }], index: 0 })), EMPTY_QUEUE);
  assert.equal(ids(readQueue(JSON.stringify(abc()))), "abcd");
});
