import test from "node:test";
import assert from "node:assert/strict";
import { alertKind, countText, foldArrivals, foldNotes, kindWords, namesOf, onScreen, shortNames, waitingTo, waitingWords } from "./waiting.ts";

const who = (h) => ({ handle: h, display_name: h.toUpperCase(), avatar_url: null });
const note = (id, kind, handle, mins, more = {}) => ({ id, kind, actor: who(handle), created_at: new Date(Date.UTC(2026, 11, 28, 20) - mins * 60000).toISOString(), ...more });

test("likes of one song are one line, other kinds stay apart", () => {
  const list = [note("1", "song_like", "a", 1, { song_id: "s" }), note("2", "comment", "a", 2, { song_id: "s" }), note("3", "song_like", "b", 3, { song_id: "s" }), note("4", "song_like", "a", 4, { song_id: "s" }), note("5", "song_like", "c", 5, { song_id: "t" }), note("6", "comment", "b", 6, { song_id: "s" })];
  const folds = foldNotes(list, () => true);
  assert.deepEqual(folds.map((f) => f.all.map((n) => n.id).join("")), ["134", "2", "5", "6"]);
  assert.deepEqual(folds[0].people.map((p) => p.handle), ["a", "b"], "someone who did it twice counts once");
});
test("new and old never share a line, and old ones fold by day", () => {
  const list = [note("1", "follow", "a", 1), note("2", "follow", "b", 2), note("3", "follow", "c", 60 * 48), note("4", "follow", "d", 60 * 96)];
  assert.deepEqual(foldNotes(list, (n) => n.id === "1").map((f) => [f.fresh, f.all.length]), [[true, 1], [false, 1], [false, 1], [false, 1]]);
});
test("messages fold by conversation and come oldest first", () => {
  const news = [note("1", "message", "a", 5, { body: "one" }), note("2", "message", "a", 1, { body: "two" }), note("3", "group_message", "a", 3, { group_id: "g" }), note("4", "group_message", "b", 2, { group_id: "g" }), note("5", "song_like", "c", 4, { song_id: "s" })];
  const folds = foldArrivals(news);
  assert.deepEqual(folds.map((f) => f.n.id), ["5", "4", "2"]);
  assert.equal(folds[2].all.length, 2);
});
test("kinds, counts and words", () => {
  assert.deepEqual(["message", "group_message", "tag", "repost", "follow", "radio_soon"].map(alertKind), ["messages", "messages", "talk", "likes", "rest", "rest"]);
  assert.deepEqual([1, 99, 100].map(countText), ["1", "99", "99+"]);
  assert.equal(namesOf(["A"]), "A");
  assert.equal(namesOf(["A", "B"]), "A and B");
  assert.equal(namesOf(["A", "B", "C"]), "A, B and 1 other");
  assert.equal(namesOf(["A", "B", "C", "D"]), "A, B and 2 others");
  assert.deepEqual([["A", "B"], ["A", "B", "C"]].map(shortNames), ["A and B", "A and 2 others"]);
  assert.equal(kindWords(["follow", "tag", "song_like", "crew_ask"]), "Comments, likes, follows, updates");
  assert.equal(waitingWords({ messages: 1, notes: 2 }), "1 unread message and 2 new notifications");
  assert.equal(waitingTo({ messages: 0, notes: 2 }), "/notifications");
  assert.equal(waitingTo({ messages: 1, notes: 2 }), "/inbox");
});
test("nothing drops in over the page that shows it already", () => {
  assert.equal(onScreen("/inbox/ada", "messages", "/inbox/Ada"), true);
  assert.equal(onScreen("/inbox/bo", "messages", "/inbox/ada"), false);
  assert.equal(onScreen("/inbox", "messages", "/inbox/ada"), true);
  assert.equal(onScreen("/notifications", "likes", "/songs/1"), true);
  assert.equal(onScreen("/songs/1", "likes", "/songs/1"), false);
  assert.equal(onScreen("/auth", "likes", "/songs/1"), true);
});
