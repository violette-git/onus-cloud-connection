import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { EMOJI_NAMES, MORE_EMOJI, QUICK_EMOJI, foldMarks, menuSpot, pressMarks, readMove, swipeAt } from "./messageMarks.ts";

test("the database takes exactly the emoji on the menu, and each has a name", () => {
  const sql = readFileSync(new URL("../../../../supabase/migrations/20261230230000_onus_message_actions.sql", import.meta.url), "utf8");
  const list = sql.match(/check \(emoji in \(([^)]+)\)/)[1].split(",").map((x) => x.trim().slice(1, -1));
  const menu = [...QUICK_EMOJI, ...MORE_EMOJI];
  assert.deepEqual([...list].sort(), [...menu].sort());
  assert.ok(menu.every((e) => EMOJI_NAMES[e]));
});
test("emoji fold, and a press shows at once", () => {
  const rows = [{ emoji: "🔥", user_id: "b", created_at: "2" }, { emoji: "❤️", user_id: "a", created_at: "1" }, { emoji: "🔥", user_id: "a", created_at: "3" }, { emoji: "🔥", user_id: "x", created_at: "4" }];
  const m = foldMarks(rows, "a", new Set(["x"]));
  assert.deepEqual(m, [{ e: "❤️", n: 1, me: true }, { e: "🔥", n: 2, me: true }]);
  assert.deepEqual(pressMarks(m, { "❤️": false, "🔥": true, "👍": true }), [{ e: "🔥", n: 2, me: true }, { e: "👍", n: 1, me: true }]);
});
test("a swipe right replies, a scroll scrolls", () => {
  assert.equal(readMove(6, 3), "wait");
  assert.equal(readMove(14, 5), "swipe");
  assert.equal(readMove(12, 11), "page");
  assert.equal(readMove(-20, 2), "page");
  assert.ok(swipeAt(400) < 140 && swipeAt(-5) === 0);
});
test("the menu stays on screen, on a small cover screen too", () => {
  for (const [top, height, vh] of [[20, 44, 800], [760, 44, 800], [300, 2000, 800], [100, 60, 360], [250, 60, 260]]) {
    const s = menuSpot({ top, height }, { top: 0, height: vh }, 56, 200);
    assert.ok(s.top >= 10 && s.top + Math.min(s.max, 56 + 200 + s.lift + (s.lift ? 16 : 8)) <= vh - 10 + 0.5, `${top} ${height} ${vh}: ${JSON.stringify(s)}`);
  }
});
