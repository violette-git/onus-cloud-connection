#!/usr/bin/env node
/**
 * Gets the songs he picked ready for the import tool (owner-only tool, runs on his own PC, offline).
 *
 *   node pick.mjs <the scan's --out folder> <new folder> [--only "title one;title two"]
 *
 * Takes the songs compare.mjs found that are not on ONUS, or are there without audio, copies one file of each into
 * <new folder>\songs and writes <new folder>\plan.json for tools/suno-import (--plan). His own files stay as they are.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const [from, to, flag, names] = process.argv.slice(2);
if (!from || !to || (flag && (flag !== "--only" || !names))) throw new Error('Usage: node pick.mjs <scan folder> <new folder> [--only "title;title"]');
const { songs } = JSON.parse(readFileSync(join(from, "compared.json"), "utf8"));
const scan = JSON.parse(gunzipSync(readFileSync(join(from, "pc-songs-result.json.gz"))));
const suno = new Map();
for (const im of scan.imports) for (const p of Object.values(im.suno ?? {})) for (const c of p?.clips ?? []) suno.set(c.id, c);
const only = names ? new Set(names.split(";").map((s) => s.trim().toLowerCase())) : null;

const dir = join(resolve(to), "songs");
mkdirSync(dir, { recursive: true });
const clips = [];
for (const s of songs) {
  if (!["not-on-onus", "needs-audio"].includes(s.where)) continue;
  if (only && !only.has(String(s.title).toLowerCase())) continue;
  if (!s.suno) {
    console.log(`LEFT OUT  ${s.title}: no Suno id`);
    continue;
  }
  const artist = `${s.tags?.artist ?? ""} ${s.tags?.album_artist ?? ""}`;
  const handle = s.who ?? (/xperimentalist/i.test(artist) ? "xperimentalist" : "funkfuture");
  const how = s.who ? "" : `  (account from the name in the file: "${artist.trim()}")`;
  // the import tool reads the Suno id from the file name, so files with odd names still go to the right song
  const copy = join(dir, `${s.suno}${extname(s.best).toLowerCase()}`);
  const size = statSync(s.best).size;
  if (!existsSync(copy) || statSync(copy).size !== size) copyFileSync(s.best, copy);
  clips.push({ id: s.suno, title: String(s.title).trim(), handle, duration_ms: s.ms, explicit: suno.get(s.suno)?.explicit === true, play_count: 0, file: "wants" });
  console.log(`${String(clips.length).padStart(2)}. ${s.title}  -> ${handle}, ${s.where === "needs-audio" ? "on ONUS, needs audio" : "new on ONUS"}, ${s.suno}, ${Math.round(s.ms / 1000)} s, ${(size / 1e6).toFixed(1)} MB${how}`);
}
writeFileSync(join(resolve(to), "plan.json"), `${JSON.stringify({ made_at: new Date().toISOString(), clips }, null, 1)}\n`);
console.log(`${clips.length} songs ready. PLAN: ${join(resolve(to), "plan.json")}  FOLDER: ${dir}`);
