// ONUS tokens: how amounts, limits and progress read, and what comes next.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PARTS, TOKENS_NOTE, amountText, byDay, limitText, nextUp, readMine, standing, together, tokensText } from "./tokens.ts";

const rule = (o) => ({ kind: "x", part: "songs", title: "X", how: null, amount: 5, most: null, per_day: null, per_week: null, once: false, link: "/x", ...o });
const mine = (done) => ({ total: 9, today: 0, done, lines: [] });

test("amounts and limits in words", () => {
  assert.equal(tokensText(1), "1 ONUS token");
  assert.equal(tokensText(1240), "1,240 ONUS tokens");
  assert.equal(amountText(rule({ amount: 20, most: 50 })), "20 to 50");
  assert.equal(amountText(rule({})), "5");
  assert.equal(limitText(rule({ once: true })), "Once");
  assert.equal(limitText(rule({ per_day: 1 })), "Once a day");
  assert.equal(limitText(rule({ per_day: 3 })), "Up to 3 a day");
  assert.equal(limitText(rule({ per_week: 5 })), "Up to 5 a week");
  assert.equal(limitText(rule({})), null);
});
test("where someone stands", () => {
  assert.equal(standing(rule({ once: true }), mine({ x: { n: 1, today: 0 } })), "done");
  assert.equal(standing(rule({ per_day: 3 }), mine({ x: { n: 9, today: 3 } })), "today");
  assert.equal(standing(rule({ per_day: 3 }), mine({ x: { n: 9, today: 1 } })), "1 of 3 today");
  assert.equal(standing(rule({ per_day: 3 }), mine({ x: { n: 9, today: 0 } })), null);
  assert.equal(standing(rule({}), null), null);
});
test("what comes next: never something done, never a page they switched off", () => {
  const rules = [rule({ kind: "start_song", part: "start" }), rule({ kind: "start_follow", part: "start", link: "/f" }), rule({ kind: "vote", link: "/v" }), rule({ kind: "guess", link: "/g" }), rule({ kind: "days", link: "/" })];
  assert.deepEqual(nextUp(rules, mine({ start_song: { n: 1, today: 0 } })).map((r) => r.kind), ["start_follow", "guess", "vote"]);
  assert.deepEqual(nextUp(rules, null, (to) => to !== "/g").map((r) => r.kind), ["start_song", "start_follow", "vote"]);
});
test("a day's lines add up", () => {
  const lines = [{ id: 3, title: "A", amount: 3, at: "2" }, { id: 2, title: "A", amount: 3, at: "2" }, { id: 1, title: "B", amount: 1, at: "1" }];
  assert.deepEqual(byDay(lines, (x) => x).map(([d, l]) => [d, l.length]), [["2", 2], ["1", 1]]);
  assert.deepEqual(together(lines.slice(0, 2)), [{ key: "3", title: "A", n: 2, amount: 6 }]);
  assert.equal(readMine(null), null);
  assert.equal(readMine({ total: 3, lines: [] }).today, 0);
});
test("the database's list: every part has a name, plain words, and links that exist", () => {
  const sql = readFileSync(new URL("../../../../supabase/migrations/20261231190000_onus_tokens.sql", import.meta.url), "utf8");
  const app = readFileSync(new URL("../../../App.tsx", import.meta.url), "utf8");
  const rows = [...sql.matchAll(/^  \('(\w+)',\s+\d+, '(\w+)',\s+'((?:[^']|'')+)', (?:null|'((?:[^']|'')+)'), .*?(?:null|'(\/[^']*)')\)/gm)];
  assert.equal(rows.length, 36);
  for (const [, kind, part, title, how, link] of rows) {
    assert.ok(PARTS.some(([p]) => p === part), kind);
    assert.doesNotMatch(`${title} ${how ?? ""}`, /[\u2013\u2014]|likes?\b(?! )/i, kind);
    if (link && link !== "/") assert.ok(app.includes(`path="${link.slice(1).split("?")[0]}"`), `${kind}: ${link}`);
  }
  assert.match(TOKENS_NOTE, /aren't money or crypto/);
});
