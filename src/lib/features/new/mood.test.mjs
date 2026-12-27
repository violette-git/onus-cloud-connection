import assert from "node:assert/strict";
import { test } from "node:test";
import { MOODS, fitting, moodQueue } from "./mood.ts";

const feel = (bpm, strength, bright) => [bpm * 100, 80, strength, bright, 0, 0, 0, 0];
const songs = Array.from({ length: 40 }, (_, i) => ({ id: `s${i}`, owner_id: `o${i % 4}`, genres: i < 20 ? ["Ambient"] : ["Metal"], style: null }));
const feels = Object.fromEntries(songs.map((s, i) => [s.id, feel(90 + i, i * 2, i)]));
const mood = (k) => MOODS.find((m) => m.key === k);
test("calm songs for the evening, strong ones for a workout", () => {
  const down = fitting(mood("winddown"), songs, feels);
  const up = fitting(mood("workout"), songs, feels);
  assert.ok(down.length > 5 && down.every((x) => x.song.genres[0] === "Ambient"));
  assert.ok(up.length > 5 && up.every((x) => x.song.genres[0] === "Metal"));
  assert.ok(down[0].fit >= down[down.length - 1].fit);
});
test("artists take turns, nothing comes twice, and the order changes", () => {
  const q = moodQueue(mood("workout"), songs, feels, 12);
  assert.equal(new Set(q.map((s) => s.id)).size, q.length);
  for (let i = 1; i < q.length - 3; i++) assert.notEqual(q[i].owner_id, q[i - 1].owner_id);
  assert.ok(Array.from({ length: 6 }, () => moodQueue(mood("workout"), songs, feels, 12).map((s) => s.id).join()).some((x, _, a) => x !== a[0]));
});
test("a song that was never measured is left out", () => assert.equal(fitting(mood("strange"), [{ id: "x", owner_id: "o", genres: ["Experimental"] }], {}).length, 0));
