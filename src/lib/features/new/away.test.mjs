// While you were away: who counts as away, what is worth showing, and the words.
import assert from "node:assert/strict";
import { test } from "node:test";
import { AWAY_MS, airedAgo, lastKey, missedLine, readMissed, readTime, wasAway } from "./away.ts";

const NOW = Date.parse("2026-12-26T20:00:00Z");
const ago = (min) => new Date(NOW - min * 60_000).toISOString();
const row = (n, extra = {}) => ({ song_id: `s${n}`, title: `Demo ${n}`, handle: "demo", cover_url: null, made_with: "suno", model_version: "v5", ai_level: "ai_core", at: ago(n * 60), likes: 1, ...extra });

test("only a real gap counts, and never a first visit", () => {
  assert.equal(wasAway(null, NOW), false);
  assert.equal(wasAway(NOW - AWAY_MS + 1, NOW), false);
  assert.equal(wasAway(NOW - AWAY_MS, NOW), true);
  assert.equal(lastKey("beats"), "onus:radio:last:beats");
});

test("a saved time that makes no sense is no time", () => {
  assert.equal(readTime(null, NOW), null);
  assert.equal(readTime("", NOW), null);
  assert.equal(readTime("soon", NOW), null);
  assert.equal(readTime(String(NOW + 1), NOW), null);
  assert.equal(readTime(String(NOW - 5), NOW), NOW - 5);
});

test("fewer than three songs is nothing to show, and six is the most", () => {
  assert.equal(readMissed(null), null);
  assert.equal(readMissed({ aired: 2, songs: [row(1), row(2)] }), null);
  assert.equal(readMissed({ aired: 3, songs: [row(1), row(2), { title: "no id" }, null] }), null);
  const many = readMissed({ aired: 40, songs: [1, 2, 3, 4, 5, 6, 7].map((n) => row(n)) });
  assert.equal(many.songs.length, 6);
  assert.equal(many.aired, 40);
  assert.deepEqual(Object.keys(many.songs[0]).sort(), ["ai_level", "at", "cover_url", "handle", "id", "made_with", "model_version", "title"]);
});

test("when it aired, in words", () => {
  assert.equal(airedAgo(ago(0), NOW), "Aired just now");
  assert.equal(airedAgo(ago(-30), NOW), "Aired just now");
  assert.equal(airedAgo("not a time", NOW), "Aired just now");
  assert.equal(airedAgo(ago(40), NOW), "Aired 40 min ago");
  assert.equal(airedAgo(ago(125), NOW), "Aired 2 h ago");
  assert.equal(airedAgo(ago(30 * 60), NOW), "Aired yesterday");
  assert.equal(airedAgo(ago(50 * 60), NOW), "Aired 2 days ago");
});

test("the line says how many played", () => {
  const songs = [row(1), row(2), row(3)];
  assert.equal(missedLine(readMissed({ aired: 23, songs }), "ONUS Beats"), "23 songs played on ONUS Beats. Here are 3 to catch up on.");
  assert.equal(missedLine(readMissed({ aired: 3, songs }), "ONUS Radio"), "3 songs played on ONUS Radio.");
});
