// Genre picking from a Suno style prompt (src/lib/genres.ts). Local only, no network.
//   npm run test:genres
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "genres-test");
mkdirSync(tmp, { recursive: true });
const stamp = Date.now();
const gFile = join(tmp, `genres-${stamp}.mjs`);
const cFile = join(tmp, `constants-${stamp}.mjs`);
await build({ input: join(root, "src/lib/genres.ts"), platform: "node", logLevel: "warn", output: { file: gFile, format: "esm" } });
await build({ input: join(root, "src/lib/constants.ts"), platform: "node", logLevel: "warn", output: { file: cFile, format: "esm" } });
const { pickGenres } = await import(pathToFileURL(gFile).href);
const { GENRE_PRESETS } = await import(pathToFileURL(cFile).href);
const K = [...GENRE_PRESETS];

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failures.push(`${name}: ${e?.stack ?? e}`); }
}

test("empty style gives nothing", () => {
  assert.deepEqual(pickGenres("", K), []);
  assert.deepEqual(pickGenres("   ", K), []);
  assert.deepEqual(pickGenres("pop", []), []);
});
test("hip hop spellings and rap", () => {
  assert.deepEqual(pickGenres("Hip-Hop, moody", K), ["Hip hop"]);
  assert.deepEqual(pickGenres("hiphop", K), ["Hip hop"]);
  assert.deepEqual(pickGenres("southern RAP, 808", K), ["Hip hop"]);
  assert.deepEqual(pickGenres("dark trap", K), ["Hip hop"]);
});
test("whole words only", () => {
  assert.deepEqual(pickGenres("grape soda, popping", K), []);
});
test("r&b spellings", () => {
  assert.deepEqual(pickGenres("RnB", K), ["R&B"]);
  assert.deepEqual(pickGenres("r and b slow jam", K), ["R&B"]);
  assert.deepEqual(pickGenres("90s R&B", K), ["R&B"]);
});
test("edm is Electronic", () => {
  assert.deepEqual(pickGenres("EDM", K), ["Electronic"]);
});
test("ONUS Rush genres: drum and bass, hardstyle and jungle, not Electronic as well", () => {
  for (const w of ["liquid dnb", "drum and bass", "Drum & Bass", "drum'n'bass", "Drum-n-Bass", "D&B", "neurofunk"]) assert.deepEqual(pickGenres(w, K), ["Drum and bass"], w);
  for (const w of ["hardstyle", "hard-style", "Euphoric Hardstyle", "rawstyle", "happy hardcore", "gabber"]) assert.deepEqual(pickGenres(w, K), ["Hardstyle"], w);
  for (const w of ["early jungle", "1990s UK jungle"]) assert.deepEqual(pickGenres(w, K), ["Jungle"], w);
  assert.deepEqual(pickGenres("dnb, hardstyle, techno", K), ["Drum and bass", "Hardstyle", "Electronic"]);
  assert.deepEqual(pickGenres("drums and bass guitar", K), []);
});
test("dance hardcore is not Punk, hardcore punk is", () => {
  assert.deepEqual(pickGenres("early jungle, breakbeat hardcore", K), ["Jungle", "Electronic"]);
  assert.deepEqual(pickGenres("hardcore", K), ["Punk"]);
  assert.deepEqual(pickGenres("uk hardcore punk", K), ["Punk"]);
  assert.deepEqual(pickGenres("happy hardcore, punk", K), ["Hardstyle", "Punk"]);
});
test("lo-fi spellings", () => {
  assert.deepEqual(pickGenres("lofi beats", K), ["Lo-fi"]);
  assert.deepEqual(pickGenres("Lo Fi", K), ["Lo-fi"]);
  assert.deepEqual(pickGenres("LO-FI", K), ["Lo-fi"]);
});
test("order by first appearance, cap 3", () => {
  assert.deepEqual(pickGenres("jazz, deep house, soul, pop, metal", K), ["Jazz", "House", "Soul"]);
  assert.deepEqual(pickGenres("metal, pop", K), ["Metal", "Pop"]);
});
test("one style word can name two genres", () => {
  // "indie pop" is both Indie and Pop; both start at the same place, list order breaks the tie.
  assert.deepEqual(pickGenres("indie pop, female vocals", K), ["Pop", "Indie"]);
});
test("k-pop and children's", () => {
  assert.deepEqual(pickGenres("kpop girl group", K), ["K-pop"]);
  assert.deepEqual(pickGenres("childrens song, nursery rhyme", K), ["Children's"]);
});
test("returns the site's own spelling", () => {
  assert.deepEqual(pickGenres("MUSICAL THEATER, broadway", K), ["Musical theatre"]);
});
test("genre with no synonym list matches by name", () => {
  assert.deepEqual(pickGenres("some zydeco groove", ["Zydeco", "Pop"]), ["Zydeco"]);
});
test("max can be lowered", () => {
  assert.deepEqual(pickGenres("pop, rock, jazz", K, 1), ["Pop"]);
});
test("realistic Suno prompt", () => {
  assert.deepEqual(pickGenres("dark synthwave, female vocals, cinematic, 120 bpm, reverb", K), ["Electronic", "Cinematic"]);
});
test("experimental words", () => {
  for (const w of ["experimental", "Avant-Garde", "noise", "noise music", "musique concr\u00e8te", "musique concrete", "sound collage", "plunderphonics", "plunderphonic", "aleatoric", "atonal", "free improvisation", "deconstructed club", "microtonal"]) {
    assert.deepEqual(pickGenres(w, K), ["Experimental"], w);
  }
  assert.deepEqual(pickGenres("noisemaker", K), []);
});
test("glitch is Electronic and Experimental", () => {
  assert.deepEqual(pickGenres("glitch", K), ["Electronic", "Experimental"]);
});
test("the database's genre spelling list matches the site's", () => {
  const sql = readFileSync(join(root, "supabase/migrations/20261225190000_onus_rush.sql"), "utf8");
  const list = /unnest\(array\[([\s\S]*?)\]\) g/.exec(sql)[1];
  assert.deepEqual([...list.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'")), K);
});

if (failures.length) { console.error(failures.join("\n\n")); console.error(`${failures.length} failed, ${passed} passed`); process.exit(1); }
console.log(`genre checks passed (${passed})`);
