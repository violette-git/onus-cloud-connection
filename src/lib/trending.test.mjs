// node --experimental-strip-types --no-warnings --test src/lib/trending.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { HOW_TRENDING_WORKS, TRENDING_WEIGHTS as W, finishAt, mergeRanked, moveOf, pickSongs, readHotRows, readHosts, readIds, signalsLabel, standLine, tagWords, whyWords, withHosts } from "./trending.ts";

const sql = readFileSync(new URL("../../supabase/migrations/20261226220000_onus_trending_score.sql", import.meta.url), "utf8");
test("the page's numbers are the database's", () => {
  for (const [kind, w] of [["like", W.like], ["dislike", W.dislike], ["comment", W.comment], ["reaction", W.reaction], ["heat", W.heat], ["playlist", W.playlist]]) {
    const m = sql.match(new RegExp(`'${kind}'(?: as kind)?, (-?[\\d.]+)`));
    assert.equal(Number(m?.[1]), w, kind);
  }
  assert.ok(sql.includes(`then ${W.finish} else ${W.play} end`));
  assert.ok(sql.includes(`least(${W.playsMax},`));
  assert.ok(sql.includes("when 'follow' then 2.0 else 1.0 end"));
  assert.ok(HOW_TRENDING_WORKS.some((l) => l.includes(`${W.heat} likes`)));
});
test("a long song is heard out after three minutes, a short one near its end", () => {
  assert.equal(finishAt(100), 90);
  assert.equal(finishAt(1800), 180);
  assert.equal(finishAt(Number.NaN), null);
});
test("ranked songs first, the rest without repeats, gone songs dropped", () => {
  const songs = ["a", "b", "c"].map((id) => ({ id }));
  const items = mergeRanked(readHotRows([{ song_id: "b", score: "2.5", play_count: 1 }, { song_id: "gone", score: 1 }]), songs);
  assert.deepEqual(items.map((i) => [i.song.id, i.score, i.listeners]), [["b", 2.5, 1]]);
  assert.deepEqual(pickSongs(readIds([{ song_id: "b" }, { song_id: "c" }, { song_id: "gone" }, { song_id: "a" }, { song_id: "c" }]), songs, items).map((s) => s.id), ["c", "a"]);
  assert.equal(signalsLabel(items[0]), "1 person listened, 0 likes, 0 comments");
});

test("tags, hosts and an artist's own line", () => {
  assert.deepEqual(tagWords(["split", "back", "new one"], "Pops").map((t) => t.label), ["Pops' pick", "Back on the rise", "Split the room"]);
  assert.equal(tagWords([], "Dez")[0].label, "Dez's pick");
  const rows = [{ song_id: "a", host: "Hush" }, { song_id: "b", host: null }, { host: "x" }];
  assert.deepEqual(withHosts([{ id: "a" }, { id: "b" }], readHosts(rows)), [{ id: "a", host_pick: "Hush" }, { id: "b" }]);
  assert.equal(standLine({ rank: 3, was: 6, best: 2, waits: false, days_on: 12 }, 3), "Up from 6 yesterday. Best place 2, on the chart 12 days.");
  assert.equal(standLine({ rank: null, was: 0, best: null, waits: true, days_on: 0 }, 3), "Not on the chart yet. It takes 3 different people.");
});

test("arrows and reasons", () => {
  assert.equal(moveOf(3, null), null);
  assert.equal(moveOf(3, 0).way, "new");
  assert.equal(moveOf(3, 5).label, "Up 2 places since yesterday");
  assert.equal(moveOf(3, 2).label, "Down 1 place since yesterday");
  assert.equal(moveOf(3, 3).way, "same");
  assert.equal(whyWords({ why: "finish", whyN: 12 }), "12 people finished it lately");
  assert.equal(whyWords({ why: "comment", whyN: 1 }), "1 person is talking about it");
  assert.equal(whyWords({ why: "again", whyN: 13 }), "Found again after a year");
  assert.equal(whyWords({ why: "something new", whyN: 3 }), "");
});
