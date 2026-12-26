// The badges on a profile: their order, and the founding artist's words.
import assert from "node:assert/strict";
import { test } from "node:test";
import { badgesToShow, foundingLeftLine, foundingNo } from "./badges.ts";

const b = (kind, rank = null, awarded_at = "2026-12-01") => ({ kind, rank, awarded_at });

test("winners, then founding, then curator", () => {
  const out = badgesToShow([b("curator"), b("founding_artist", 7), b("challenge_winner", 2), b("challenge_winner", 1, "2026-12-01"), b("challenge_winner", 1, "2026-12-20")]);
  assert.deepEqual(out.map((x) => `${x.kind}${x.rank ?? ""}`), ["challenge_winner1", "challenge_winner1", "challenge_winner2", "founding_artist7", "curator"]);
  assert.equal(out[0].awarded_at, "2026-12-20");
});

test("many wins never push the founding badge off", () => {
  const out = badgesToShow([...Array(12)].map(() => b("challenge_winner", 1)).concat(b("founding_artist", 40), b("curator")));
  assert.equal(out.length, 8);
  assert.equal(out[6].kind, "founding_artist");
});

test("the words", () => {
  assert.equal(foundingNo(7), "No. 7");
  assert.equal(foundingNo(100), "No. 100");
  assert.equal(foundingNo(101), null);
  assert.equal(foundingNo(null), null);
  assert.equal(foundingLeftLine(93), "93 founding artist badges left");
  assert.equal(foundingLeftLine(1), "1 founding artist badge left");
  for (const none of [0, -1, null, undefined, NaN]) assert.equal(foundingLeftLine(none), null);
});
