// Checks the song file matcher (src/lib/fileMatch.ts) with the owner's real Suno titles as fixtures
// (scripts/fixtures/song-titles.json, from his public Suno profile list of 2026-12-18).
//
//   npm run test:file-match
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { baseName, fileTitles, matchFiles, matchOne, matchTitle, newSongTitle, normalizeTitle, sunoIdInName, withoutSuffix } from "../src/lib/fileMatch.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fixtures = JSON.parse(readFileSync(join(root, "scripts/fixtures/song-titles.json"), "utf8"));
// ONUS ids are made up here; Suno ids are the real public ones.
const songs = fixtures.map((s, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, title: s.title, suno_song_id: s.id }));
const byTitle = (t) => {
  const s = songs.find((x) => x.title === t);
  assert.ok(s, `fixture has ${t}`);
  return s.id;
};

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log(`ok ${n} ${name}`);
};

t("normalize ignores case, punctuation, apostrophes, emoji and spaces", () => {
  assert.equal(normalizeTitle("Don't Fake It!"), "dontfakeit");
  assert.equal(normalizeTitle("dont_fake_it"), "dontfakeit");
  assert.equal(normalizeTitle("\u{1F352} make me\u{1F34C}"), "makeme");
  assert.equal(normalizeTitle("piano/trance"), "pianotrance");
  assert.equal(normalizeTitle("Caf\u00e9 N\u00famero"), "cafenumero");
  assert.equal(normalizeTitle("\u{1F64F}\u{1F64F}\u{1F64F}\u{1F64F}"), "");
});

t("baseName drops folders and audio extensions only", () => {
  assert.equal(baseName("C:\\Music\\soon..mp3"), "soon.");
  assert.equal(baseName("downloads/sleep now.WAV"), "sleep now");
  assert.equal(baseName("prague.m4a"), "prague");
  assert.equal(baseName("notes.txt"), "notes.txt");
});

t("withoutSuffix leaves off one trailing bracket group", () => {
  assert.equal(withoutSuffix("suppose we'll meet again (Remastered)"), "suppose we'll meet again");
  assert.equal(withoutSuffix("[Eighty Mill]"), null);
  assert.equal(withoutSuffix("soon."), null);
});

t("exact titles match, with punctuation and emoji ignored", () => {
  const cases = {
    "soon..mp3": "soon.",
    "might be, maybe..mp3": "might be, maybe.",
    "SLEEP NOW.mp3": "sleep now",
    "make me.mp3": "\u{1F352} make me\u{1F34C}",
    "\u{1F352} make me\u{1F34C}.wav": "\u{1F352} make me\u{1F34C}",
    "piano_trance.mp3": "piano/trance",
    "dont fake it.mp3": "don't fake it",
    "ORACLE - THE MUSICAL.mp3": "ORACLE: THE MUSICAL",
    "Eighty Mill.mp3": "[Eighty Mill]",
    "imposter (disco mix).mp3": "imposter (disco mix)",
    "mirror me (0.84x).mp3": "mirror me (0.84x)",
    "baby dont let me down.mp3": "baby dont let me down ",
  };
  for (const [file, title] of Object.entries(cases)) {
    assert.deepEqual(matchOne(file, songs), { kind: "matched", songId: byTitle(title), how: "title" }, file);
  }
});

t("the plain title wins over its own remix", () => {
  assert.deepEqual(matchOne("imposter.mp3", songs), { kind: "matched", songId: byTitle("imposter"), how: "title" });
  assert.deepEqual(matchOne("mirror me.mp3", songs), { kind: "matched", songId: byTitle("mirror me"), how: "title" });
});

t("a Suno id in the name matches even when the title is different", () => {
  const s = fixtures.find((x) => x.title === "fever dream");
  assert.deepEqual(matchOne(`${s.id}.mp3`, songs), { kind: "matched", songId: byTitle("fever dream"), how: "suno-id" });
  assert.deepEqual(matchOne(`my export ${s.id.toUpperCase()}.wav`, songs), { kind: "matched", songId: byTitle("fever dream"), how: "suno-id" });
});

t("an unknown id falls back to the title around it", () => {
  assert.deepEqual(matchOne("prague 11111111-2222-4333-8444-555555555555.mp3", songs), { kind: "matched", songId: byTitle("prague"), how: "title" });
});

t("a browser copy counter is tried off", () => {
  assert.deepEqual(matchOne("prague (1).mp3", songs), { kind: "matched", songId: byTitle("prague"), how: "title" });
});

t("(Remastered) style groups are left off only when one song fits", () => {
  assert.deepEqual(matchOne("suppose we'll meet again.mp3", songs), {
    kind: "matched",
    songId: byTitle("suppose we'll meet again (Remastered)"),
    how: "title-suffix",
  });
  assert.deepEqual(matchOne("cashout (Remastered).mp3", songs), { kind: "matched", songId: byTitle("cashout"), how: "title-suffix" });
  // imposter (live) fits both "imposter" and "imposter (disco mix)": never guessed
  const r = matchOne("imposter (live).mp3", songs);
  assert.equal(r.kind, "ambiguous");
  assert.deepEqual(new Set(r.songIds), new Set([byTitle("imposter"), byTitle("imposter (disco mix)")]));
});

t("two songs with the same name are never guessed", () => {
  // "zoom zoom" and "zoom zoom?" are the same once punctuation is ignored
  const r = matchOne("zoom zoom.mp3", songs);
  assert.equal(r.kind, "ambiguous");
  assert.deepEqual(new Set(r.songIds), new Set([byTitle("zoom zoom"), byTitle("zoom zoom?")]));
});

t("no match is reported as none, never a near guess", () => {
  assert.deepEqual(matchOne("zoom.mp3", songs), { kind: "none" });
  assert.deepEqual(matchOne("sleep.mp3", songs), { kind: "none" });
  assert.deepEqual(matchOne("track 01.mp3", songs), { kind: "none" });
  assert.deepEqual(matchOne(".mp3", songs), { kind: "none" });
  // emoji-only titles have no key, so an emoji-only name matches nothing
  assert.deepEqual(matchOne("\u{1F64F}\u{1F64F}.mp3", songs), { kind: "none" });
});

t("a song that already has a file is never a target", () => {
  const withFile = songs.map((s) => (s.title === "sleep now" ? { ...s, hasFile: true } : s));
  assert.deepEqual(matchOne("sleep now.mp3", withFile), { kind: "has-file", songId: byTitle("sleep now") });
  const s = fixtures.find((x) => x.title === "sleep now");
  assert.deepEqual(matchOne(`${s.id}.mp3`, withFile), { kind: "has-file", songId: byTitle("sleep now") });
});

t("two files for one song: the first keeps it", () => {
  const r = matchFiles(["prague.mp3", "prague.wav", "soon..mp3"], songs);
  assert.equal(r[0].kind, "matched");
  assert.deepEqual(r[1], { kind: "taken", songId: byTitle("prague") });
  assert.equal(r[2].kind, "matched");
  const again = matchFiles(["prague.mp3"], songs, [byTitle("prague")]);
  assert.deepEqual(again[0], { kind: "taken", songId: byTitle("prague") });
});

t("the id inside a file beats its name, and keeps another take with the same title apart", () => {
  const s = fixtures.find((x) => x.title === "fever dream");
  assert.deepEqual(matchOne("prague.mp3", songs, { title: "prague", sunoId: s.id }), { kind: "matched", songId: byTitle("fever dream"), how: "suno-id" });
  const other = "11111111-2222-4333-8444-555555555555";
  assert.deepEqual(matchOne("prague.mp3", songs, { title: "prague", sunoId: other }), { kind: "none" });
  const noId = songs.map((x) => (x.title === "prague" ? { ...x, suno_song_id: null } : x));
  assert.deepEqual(matchOne("prague.mp3", noId, { title: "prague", sunoId: other }), { kind: "matched", songId: byTitle("prague"), how: "title" });
});

t("the title inside a file is tried before its name", () => {
  assert.deepEqual(matchOne("track 07.mp3", songs, { title: "Prague" }), { kind: "matched", songId: byTitle("prague"), how: "title" });
  assert.deepEqual(matchOne("prague.mp3", songs, { title: "a name nobody has" }), { kind: "matched", songId: byTitle("prague"), how: "title" });
});

t("a song made with another tool is pointed at, never matched", () => {
  const treblo = songs.map((x) => (x.title === "prague" ? { ...x, suno_song_id: null, otherTool: true } : x));
  assert.deepEqual(matchOne("prague.mp3", treblo), { kind: "other-tool", songId: byTitle("prague") });
  assert.deepEqual(matchOne("prague.mp3", treblo, { title: "prague", sunoId: "11111111-2222-4333-8444-555555555555" }), { kind: "none" });
  const both = [...songs, { id: "x", title: "Prague!", otherTool: true }];
  assert.deepEqual(matchOne("prague.mp3", both), { kind: "matched", songId: byTitle("prague"), how: "title" });
});

t("a file's names are its inside title, its own name, and that without a counter or an id", () => {
  assert.deepEqual(fileTitles("Demo take (2).mp3", "Demo inside"), ["Demo inside", "Demo take (2)", "Demo take"]);
  assert.deepEqual(fileTitles("Demo take 11111111-2222-4333-8444-555555555555.wav"), ["Demo take"]);
});

t("with its tool known, a file finds the one song with its whole title", () => {
  const own = [{ id: "a", title: "Demo Alley" }, { id: "b", title: "Demo Bridge", hasFile: true }, { id: "c", title: "Demo Canal" }, { id: "d", title: "demo canal!" }, { id: "e", title: "Demo Dock" }, { id: "f", title: "Demo dock", hasFile: true }];
  const find = (name, inside) => matchTitle(fileTitles(name, inside), own);
  assert.deepEqual(find("demo_alley (1).mp3"), { kind: "matched", songId: "a", how: "title" });
  assert.deepEqual(find("track 07.mp3", "Demo Alley"), { kind: "matched", songId: "a", how: "title" });
  assert.deepEqual(find("Demo Bridge.wav"), { kind: "has-file", songId: "b" });
  assert.deepEqual(find("Demo Canal.wav"), { kind: "ambiguous", songIds: ["c", "d"] });
  assert.deepEqual(find("Demo Dock.wav"), { kind: "matched", songId: "e", how: "title" });
  assert.deepEqual(find("Demo Alley (live).mp3"), { kind: "none" }, "a near title is another song");
  assert.deepEqual(matchTitle([], own), { kind: "none" });
});

t("every real title finds itself from a plain Suno style download name", () => {
  const keys = new Map();
  for (const s of songs) {
    const k = normalizeTitle(s.title);
    keys.set(k, (keys.get(k) ?? 0) + 1);
  }
  let checked = 0;
  for (const s of songs) {
    const k = normalizeTitle(s.title);
    if (!k || keys.get(k) > 1) continue;
    const safe = s.title.replace(/[\\/:*?"<>|]/g, "_").trim();
    const r = matchOne(`${safe}.mp3`, songs);
    assert.deepEqual(r, { kind: "matched", songId: s.id, how: "title" }, s.title);
    checked++;
  }
  assert.ok(checked >= 60, `checked ${checked}`);
});

t("new song titles come from the file name, without ids, counters or underscores", () => {
  assert.equal(newSongTitle("Brand New Thing.mp3"), "Brand New Thing");
  assert.equal(newSongTitle("C:\\Music\\brand_new_thing (1).wav"), "brand new thing");
  assert.equal(newSongTitle("Night Drive 1a2b3c4d-1111-4222-8333-123456789abc.mp3"), "Night Drive");
  assert.equal(newSongTitle("1a2b3c4d-1111-4222-8333-123456789abc.mp3"), "");
  assert.equal(newSongTitle(`${"x".repeat(200)}.mp3`).length, 120);
  assert.equal(newSongTitle("Harbor Lights (Remastered).mp3"), "Harbor Lights (Remastered)");
});

t("a Suno id in a file name is found for the new song's link", () => {
  assert.equal(sunoIdInName("Night Drive 1A2B3C4D-1111-4222-8333-123456789ABC.mp3"), "1a2b3c4d-1111-4222-8333-123456789abc");
  assert.equal(sunoIdInName("Night Drive.mp3"), null);
});

console.log(`\n${n} checks passed`);
