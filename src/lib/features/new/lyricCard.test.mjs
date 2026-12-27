import { test } from "node:test";
import assert from "node:assert/strict";
import * as l from "./lyricCard.ts";

const LYRICS = "[Intro]\n\n[Verse 1]\nThe porch light hums\nMoths write their names on it\r\n\r\n[Chorus: big]\n[soft] Leave it on\n(leave it on)\nChorus:\nVerse 2:\n...\nI walk home slow\nKeys in my shoe\n\n[Outro]\n";
const rows = l.lyricRows(LYRICS);
const lines = l.cardLines(rows);

test("section tags can't be picked and never reach a card", () => {
  assert.deepEqual(lines, ["The porch light hums", "Moths write their names on it", "Leave it on", "(leave it on)", "I walk home slow", "Keys in my shoe"]);
  assert.ok(lines.every((x) => !/[[\]]/.test(x)));
  assert.deepEqual(rows.filter((r) => r.kind === "tag").map((r) => r.text), ["[Intro]", "[Verse 1]", "[Chorus: big]", "Chorus:", "Verse 2:", "...", "[Outro]"]);
  assert.notEqual(rows.at(-1).kind, "gap");
  assert.deepEqual(l.lyricRows("[Instrumental]\n\n"), [{ kind: "tag", text: "[Instrumental]" }]);
});

test("words that only look like a section are lines", () => {
  assert.deepEqual(l.cardLines(l.lyricRows("Break\nBridge over the river:\nHook me up")), ["Break", "Bridge over the river:", "Hook me up"]);
});

test("a neighbor joins, an end leaves, a far line starts over", () => {
  let p = l.pressLine(lines, null, 1);
  assert.deepEqual(p, { from: 1, to: 1 });
  p = l.pressLine(lines, p, 2);
  p = l.pressLine(lines, p, 0);
  assert.deepEqual(p, { from: 0, to: 2 });
  assert.deepEqual(l.pressLine(lines, p, 0), { from: 1, to: 2 });
  assert.deepEqual(l.pressLine(lines, p, 2), { from: 0, to: 1 });
  assert.deepEqual(l.pressLine(lines, p, 1), { from: 1, to: 1 });
  assert.deepEqual(l.pressLine(lines, p, 5), { from: 5, to: 5 });
  assert.equal(l.pressLine(lines, { from: 3, to: 3 }, 3), null);
  assert.deepEqual(l.pressLine(lines, p, 99), p);
});

test("four lines at most, and it says why", () => {
  const four = { from: 0, to: 3 };
  assert.equal(l.growCard(lines, four, "down"), four);
  assert.deepEqual(l.pressLine(lines, four, 4), four);
  assert.match(l.cardLimit(lines, four, "down"), /4 lines/);
  assert.match(l.cardLimit(lines, four, "up"), /first line/);
  assert.match(l.cardLimit(lines, { from: 5, to: 5 }, "down"), /last line/);
  assert.equal(l.cardLimit(lines, { from: 1, to: 2 }, "up"), null);
});

test("240 letters at most", () => {
  const long = ["a".repeat(120), "b".repeat(119), "c", "word ".repeat(80).trim()];
  assert.equal(l.cardChars(long, { from: 0, to: 1 }), 240);
  assert.ok(l.fitsCard(long, { from: 0, to: 1 }));
  assert.ok(!l.fitsCard(long, { from: 0, to: 2 }));
  assert.match(l.cardLimit(long, { from: 0, to: 1 }, "down"), /240 letters/);
  const [cut] = l.cardText(long, { from: 3, to: 3 });
  assert.ok(Array.from(cut).length <= 240 && cut.endsWith("word…"));
  assert.deepEqual(l.cardText(lines, { from: 0, to: 1 }), lines.slice(0, 2));
});
