// Matcher and size plan tests, with real titles from his two Suno profiles (test/fixtures/suno-clips.json).
//   npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { baseName, buildIndex, clipFromApi, matchAll, matchFile, normalizeTitle, stripCopies, usableClip, withoutSuffix } from "../match.mjs";
import { MB20, MB64, fitKbps, planFile } from "../import.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(readFileSync(join(here, "fixtures/suno-clips.json"), "utf8")).clips;
const clips = raw.filter(usableClip).map((c) => clipFromApi(c, c.handle));
const index = buildIndex(clips);
const byTitle = (t, handle) => clips.filter((c) => c.title === t && (!handle || c.handle === handle));

test("normalizing follows the site's rules", () => {
  assert.equal(normalizeTitle("Don't Fake It!"), "dontfakeit");
  assert.equal(normalizeTitle("dont_fake_it"), "dontfakeit");
  assert.equal(normalizeTitle("Café Ñoño"), "cafenono");
  assert.equal(normalizeTitle("soon."), "soon");
  assert.equal(normalizeTitle("🔥🔥"), "");
  assert.equal(baseName("C:\\Users\\x\\Desktop\\music to be sorted\\soon..mp3"), "soon.");
  assert.equal(baseName("folder/sub/half price.WAV"), "half price");
});

test("copy counters and Windows copy names come off", () => {
  assert.equal(stripCopies("morpheus (1)"), "morpheus");
  assert.equal(stripCopies("morpheus - Copy"), "morpheus");
  assert.equal(stripCopies("morpheus - Copy (2)"), "morpheus");
  assert.equal(stripCopies("morpheus (1) - Copy"), "morpheus");
  assert.equal(stripCopies("carbon copy"), "carbon copy");
  assert.equal(withoutSuffix("hollow (Remastered)"), "hollow");
  assert.equal(withoutSuffix("hollow v2"), "hollow");
  assert.equal(withoutSuffix("hollow - ver 3"), "hollow");
  assert.equal(withoutSuffix("hollow"), null);
});

test("the site's normalizeTitle and this one agree (when this Node can read TypeScript)", async (t) => {
  let site;
  try {
    site = await import("../../../src/lib/fileMatch.ts");
  } catch {
    t.skip("Node here can't import .ts without --experimental-strip-types");
    return;
  }
  for (const c of clips) assert.equal(normalizeTitle(c.title), site.normalizeTitle(c.title), c.title);
});

test("exact titles match, including punctuation and case", () => {
  const soon = byTitle("soon.")[0];
  assert.equal(matchFile("soon..mp3", 166480, index).clip.id, soon.id);
  assert.equal(matchFile("Soon.mp3", 166000, index).clip.id, soon.id);
  assert.equal(matchFile("soon (1).mp3", 166000, index).clip.id, soon.id);
  const r = matchFile("Where My Ice Cream.wav", 133000, index);
  assert.equal(r.kind, "matched");
  assert.equal(r.clip.title, "Where My Ice Cream?");
  assert.equal(r.how, "title");
  assert.equal(matchFile("its a trap.m4a", 204000, index).clip.title, "It's a Trap");
  assert.equal(matchFile("quickie & kids - Copy.mp3", 116000, index).clip.title, "quickie & kids");
});

test("a Suno id in the file name wins", () => {
  const hollow = byTitle("hollow")[2];
  const r = matchFile(`something else ${hollow.id}.mp3`, 1000, index);
  assert.equal(r.how, "suno-id");
  assert.equal(r.clip.id, hollow.id);
});

test("a title and its (Cover) are told apart", () => {
  assert.equal(matchFile("but is it though.mp3", 273900, index).clip.title, "but is it though?");
  assert.equal(matchFile("but is it though (Cover).mp3", 200480, index).clip.title, "but is it though? (Cover)");
});

test("suffix on one side only matches the other", () => {
  const r = matchFile("testimony (radio edit).mp3", 190000, index);
  assert.equal(r.how, "title-suffix");
  assert.equal(r.clip.title, "testimony");
  const v = matchFile("morpheus v2.mp3", 209600, index);
  assert.equal(v.how, "title-suffix");
  assert.equal(v.clip.title, "morpheus");
  // "suppose we'll meet again.mp3" fits the clip whose title has "(Cover)" on it
  const c = matchFile("suppose well meet again.mp3", 201000, index);
  assert.equal(c.clip.title, "suppose we'll meet again (Cover)");
});

test("ties: the clip as long as the file, then the most plays", () => {
  // four "hollow" clips; the 311.72 s one has 12 plays (not the most)
  const long = byTitle("hollow").find((c) => c.duration_ms === 311720);
  const r = matchFile("hollow.mp3", 311500, index);
  assert.equal(r.clip.id, long.id);
  assert.equal(r.tie.candidates, 4);
  assert.equal(r.tie.chosen_by, "length");
  // a length that fits none: most plays
  const most = byTitle("hollow").sort((a, b) => b.play_count - a.play_count)[0];
  const r2 = matchFile("hollow.mp3", 60000, index);
  assert.equal(r2.clip.id, most.id);
  assert.equal(r2.tie.chosen_by, "plays");
  // three "du hast wurst" clips are 240.0 s long: most plays among those
  const r3 = matchFile("du hast wurst.mp3", 240000, index);
  assert.equal(r3.clip.duration_ms, 240000);
  assert.equal(r3.clip.play_count, 26);
  assert.equal(r3.tie.chosen_by, "length+plays");
  assert.ok(r3.tie.others.length <= 5);
});

test("names that fit nothing stay unmatched; emoji-only names never match", () => {
  assert.equal(matchFile("a song that is not there.mp3", 100000, index).kind, "none");
  assert.equal(matchFile("🔥.mp3", 100000, index).kind, "none");
  assert.equal(matchFile("(1).mp3", 100000, index).kind, "none");
});

test("two files for the same clip: the first keeps it", () => {
  const rs = matchAll(
    [
      { name: "morpheus", duration_ms: 209600 },
      { name: "morpheus (1)", duration_ms: 209600 },
      { name: "half price", duration_ms: 219760 },
    ],
    index,
  );
  assert.deepEqual(rs.map((r) => r.kind), ["matched", "taken", "matched"]);
  const again = matchAll([{ name: "half price", duration_ms: 219760 }], index, [rs[2].clip.id]);
  assert.equal(again[0].kind, "taken");
});

test("each clip goes to its own profile", () => {
  assert.equal(matchFile("house on the moon.mp3", 183960, index).clip.handle, "xperimentalist");
  assert.equal(matchFile("half (ruins).mp3", 138440, index).clip.handle, "funkfuture");
});

test("size plans", () => {
  assert.equal(fitKbps(MB20, 600, 320, 96), 256);
  assert.equal(fitKbps(MB20, 35 * 60, 320, 96), null);
  // a normal mp3 is kept as it is, with no car copy at 128 kbps
  let p = planFile({ bytes: 4_000_000, duration_ms: 200_000, kind: "mp3" });
  assert.deepEqual([p.main.mode, p.car, p.wide], ["asis", null, false]);
  // a 320 kbps mp3 gets a 128 kbps car copy
  p = planFile({ bytes: 8_000_000, duration_ms: 200_000, kind: "mp3" });
  assert.equal(p.car.kbps, 128);
  // a wav up to 64 MB is kept, with a car copy
  p = planFile({ bytes: 40_000_000, duration_ms: 230_000, kind: "wav" });
  assert.deepEqual([p.main.mode, p.kind, p.car.kbps, p.wide], ["asis", "wav", 128, false]);
  // a 12 minute wav (120 MB) becomes an MP3 that fits 20 MB
  p = planFile({ bytes: 127_000_000, duration_ms: 720_000, kind: "wav" });
  assert.equal(p.main.mode, "mp3");
  assert.ok((p.main.kbps * 1000 * 720) / 8 <= MB20);
  assert.equal(p.wide, false);
  // a 35 minute wav: 96 kbps can't fit 20 MB, so the import limit (64 MB) is used
  p = planFile({ bytes: 370_000_000, duration_ms: 35 * 60_000, kind: "wav" });
  assert.equal(p.main.mode, "mp3");
  assert.equal(p.wide, true);
  assert.ok(p.main.kbps >= 96 && (p.main.kbps * 1000 * 2100) / 8 <= MB64);
  assert.ok(p.car.kbps >= 48 && (p.car.kbps * 1000 * 2100) / 8 <= MB20);
  // a 35 minute mp3 at 192 kbps (50 MB) is kept as it is on the import limit
  p = planFile({ bytes: 50_400_000, duration_ms: 35 * 60_000, kind: "mp3" });
  assert.deepEqual([p.main.mode, p.wide], ["asis", true]);
  // a 70 minute song: car copy at 48 kbps is over 20 MB, so it uses the import limit
  p = planFile({ bytes: 700_000_000, duration_ms: 70 * 60_000, kind: "wav" });
  assert.equal(p.car.kbps, 48);
  assert.equal(p.wide, true);
  // with a smaller wav limit (plan runs), a 37 MB wav becomes a 320 kbps mp3 and a 19 MB one stays
  p = planFile({ bytes: 36_760_000, duration_ms: 191_000, kind: "wav" }, MB20);
  assert.deepEqual([p.main.mode, p.main.kbps, p.kind, p.car.kbps], ["mp3", 320, "mp3", 128]);
  assert.equal(planFile({ bytes: 19_600_000, duration_ms: 102_000, kind: "wav" }, MB20).main.mode, "asis");
  // too short, too long, and flac (always converted)
  assert.ok(planFile({ bytes: 100, duration_ms: 20_000, kind: "mp3" }).skip);
  assert.ok(planFile({ bytes: 100, duration_ms: 5 * 3600_000, kind: "mp3" }).skip);
  p = planFile({ bytes: 30_000_000, duration_ms: 240_000, kind: null });
  assert.deepEqual([p.main.mode, p.main.kbps, p.kind, p.car.kbps], ["mp3", 320, "mp3", 128]);
});
