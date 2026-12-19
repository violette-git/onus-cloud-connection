// Backfill songs.style (and genres for songs that have none) from each song's public Suno page.
// Reads a JSON list of { song_id, clip_id } and PRINTS SQL to stdout. It never touches the database:
// review the output, then run it yourself (for example in the Supabase SQL editor).
//
//   node scripts/backfill-styles.mjs songs.json > backfill.sql
//
// One Suno request per second. A song gets its style only while style is null, and its genres only
// while it has none (picked from the style with src/lib/genres.ts and the site's GENRE_PRESETS).
// A quick list to feed it: select id as song_id, suno_song_id as clip_id from public.songs
//   where style is null and suno_song_id is not null;
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/backfill-styles.mjs <list.json>");
  process.exit(2);
}
const list = JSON.parse(readFileSync(file, "utf8"));
if (!Array.isArray(list)) {
  console.error("The file must hold a JSON list of { song_id, clip_id }.");
  process.exit(2);
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "backfill-styles");
mkdirSync(tmp, { recursive: true });
const stamp = Date.now();
const out = { lyrics: join(tmp, `lyrics-${stamp}.mjs`), genres: join(tmp, `genres-${stamp}.mjs`), constants: join(tmp, `constants-${stamp}.mjs`) };
await build({ input: join(root, "src/radio/lyrics.ts"), platform: "node", logLevel: "warn", output: { file: out.lyrics, format: "esm" } });
await build({ input: join(root, "src/lib/genres.ts"), platform: "node", logLevel: "warn", output: { file: out.genres, format: "esm" } });
await build({ input: join(root, "src/lib/constants.ts"), platform: "node", logLevel: "warn", output: { file: out.constants, format: "esm" } });
const { styleFromClip } = await import(pathToFileURL(out.lyrics).href);
const { pickGenres } = await import(pathToFileURL(out.genres).href);
const { GENRE_PRESETS } = await import(pathToFileURL(out.constants).href);

/** A dollar-quoted literal whose tag does not occur in the text. */
function dollar(text) {
  let tag = "x";
  while (text.includes(`$${tag}$`)) tag += "x";
  return `$${tag}$${text}$${tag}$`;
}
const sqlText = (s) => `'${String(s).replace(/'/g, "''")}'`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log("-- songs.style backfill, made by scripts/backfill-styles.mjs. Review before running.");
console.log("begin;");
let done = 0;
let skipped = 0;
for (let i = 0; i < list.length; i++) {
  const row = list[i] ?? {};
  const songId = String(row.song_id ?? "").trim().toLowerCase();
  const clipId = String(row.clip_id ?? "").trim().toLowerCase();
  if (!UUID.test(songId) || !UUID.test(clipId)) {
    console.log(`-- skipped row ${i}: song_id and clip_id must both be ids`);
    skipped++;
    continue;
  }
  if (i > 0) await sleep(1000);
  let style = "";
  try {
    const res = await fetch(`https://studio-api.prod.suno.com/api/clip/${clipId}`, { headers: { accept: "application/json" } });
    if (!res.ok) {
      console.log(`-- skipped ${songId}: Suno answered ${res.status}`);
      skipped++;
      continue;
    }
    style = styleFromClip(await res.json());
  } catch (e) {
    console.log(`-- skipped ${songId}: Suno did not answer (${String(e?.message ?? e).replace(/\s+/g, " ").slice(0, 80)})`);
    skipped++;
    continue;
  }
  if (!style) {
    console.log(`-- skipped ${songId}: no style on the Suno page`);
    skipped++;
    continue;
  }
  const genres = pickGenres(style, GENRE_PRESETS);
  const genreSet = genres.length
    ? `, genres = case when coalesce(array_length(genres, 1), 0) = 0 then array[${genres.map(sqlText).join(", ")}]::text[] else genres end`
    : "";
  console.log(`update public.songs set style = ${dollar(style)}${genreSet} where id = '${songId}' and style is null;`);
  done++;
}
console.log("commit;");
console.log(`-- ${done} updates, ${skipped} skipped`);
console.error(`${done} updates, ${skipped} skipped`);
