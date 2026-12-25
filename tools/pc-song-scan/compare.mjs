#!/usr/bin/env node
/**
 * Compares the scan's result with the songs on ONUS (owner-only tool, runs on his own PC, offline).
 *
 *   node compare.mjs <the scan's --out folder>
 *
 * Reads pc-songs-result.json.gz there and onus-songs.json here (the public song list of onus.social with
 * which songs have audio, made by hand from the database: see made_at). Writes songs-to-pick.txt (what is
 * worth a decision), songs-full.txt (everything) and compared.json into the same folder.
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { baseName, buildIndex, lengthSlackMs, matchFile, normalizeTitle, stripCopies } from "./match.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2];
if (!out) throw new Error("Usage: node compare.mjs <the scan's --out folder>");
const res = JSON.parse(gunzipSync(readFileSync(join(out, "pc-songs-result.json.gz"))));
const list = JSON.parse(readFileSync(join(HERE, "onus-songs.json"), "utf8"));
const onus = list.songs.map((s) => ({ ...s, suno: s.id }));
const coming = new Set(onus.filter((s) => s.coming).map((s) => s.id));
// names he already said to leave out, kept as fingerprints because this repository is public
const leftOut = new Set(list.left_out);
const isDeclined = (n) => leftOut.has(createHash("sha256").update(normalizeTitle(stripCopies(n))).digest("hex").slice(0, 16));

const bySuno = new Map(onus.filter((s) => s.suno).map((s) => [s.suno, s]));
// his Suno titles as the Dec 21 import saved them on the PC, plus what ONUS lists
const clips = [];
for (const im of res.imports) for (const h of ["funkfuture", "xperimentalist"]) clips.push(...(im.suno?.[h]?.clips ?? []));
const listDate = res.imports.map((i) => i.suno?.funkfuture?.fetched_at).filter(Boolean).sort().pop() ?? null;
for (const s of onus) if (s.suno) clips.push({ id: s.suno, title: s.title, handle: s.who, duration_ms: s.ms ?? null, play_count: 0 });
const index = buildIndex(clips);
const uploaded = new Map(); // size|name -> suno id of the Dec 21 upload
for (const im of res.imports) for (const [k, e] of Object.entries(im.done?.entries ?? {})) { const [rel, size] = k.split("|"); uploaded.set(`${size}|${rel.split(/[\\/]/).pop().toLowerCase()}`, e.suno_id); }

const HIS = /funk\s*future|xperimentalist|glover/i;
const RUSH = /\bd\s?(n|&|and|'n')\s?b\b|drum\s?('?n'?|&|and)\s?bass|hard\s?style|raw\s?style|\bjungle\b/i;
const SAMPLE = /(sample|loops?|one.?shots?|drum.?kit|splice|presets?|soundfont|sfx|sound.?effects?|sound.?pack|stock.?audio|impulse|acapella.?pack)/i;
const STEM = /[\s_([-](vocals?|instrumental|drums?|bass|other|guitar|piano|synth|backing.?vocals?|percussion|strings|fx|stem)s?[\s)\]]*(\(\d+\))?$/i;
const APP = /[\\/](steamapps|steamlibrary|epic games|xboxgames|riot games|minecraft|appdata|programdata|\.vscode|unity|godot|unreal|assets|resources|android|ringtones?|notifications|alarms)([\\/]|$)/i;
const REC = /(^|[\s_-])(recording|voice|memo|rec|zoom|meeting|call|audio.?20\d\d|ptt-|aud-|new recording)\b/i;

const groups = new Map();
const loose = [];
for (const f of res.files) (f.kind === "song-length" ? groups.has(f.group) ? groups.get(f.group) : groups.set(f.group, []).get(f.group) : loose).push(f);

const name = (f) => baseName(f.path);
function place(fs) {
  const r = { files: fs.map((f) => f.path), names: [...new Set(fs.map(name))], ms: fs.find((f) => f.ms)?.ms ?? null, tags: fs.map((f) => f.tags).find((t) => t && (t.title || t.artist)) ?? {} };
  const best = [...fs].sort((a, b) => (/(wav|flac)$/i.test(b.path) - /(wav|flac)$/i.test(a.path)) || (b.kbps ?? 0) - (a.kbps ?? 0) || a.path.length - b.path.length)[0];
  r.best = best.path; r.size = best.size;
  const hint = (t) => RUSH.test(t ?? "");
  const finish = (where, how, song, clip) => {
    const id = song?.suno ?? clip?.id ?? r.suno ?? null;
    r.rush = !!song?.rush || hint(r.tags.genre) || r.names.some(hint) || r.files.some((p) => hint(p.split(/[\\/]/).slice(0, -1).join(" ")));
    return Object.assign(r, { where, how, title: song?.title ?? clip?.title ?? r.tags.title ?? r.names[0], suno: id, who: song?.who ?? clip?.handle ?? null, onus_id: song?.id ?? null, phone: id ? coming.has(id) : false, asked: song?.asked ?? false });
  };
  const onOnus = (song, how) => finish(song.audio ? "on-onus" : "needs-audio", how, song);
  for (const f of fs) { const s = bySuno.get(uploaded.get(`${f.size}|${f.path.split(/[\\/]/).pop().toLowerCase()}`)); if (s) return onOnus(s, "uploaded on Dec 21"); }
  // the Suno link in it
  const ids = [...new Set(fs.map((f) => f.suno).filter(Boolean))];
  r.suno = ids[0] ?? null;
  for (const id of ids) if (bySuno.has(id)) return onOnus(bySuno.get(id), "Suno link in the file");
  for (const id of ids) if (index.byId.has(id)) return finish("not-on-onus", "Suno link in the file", null, index.byId.get(id));
  if (r.names.some(isDeclined)) return finish("declined", "you left this one out", null, null);
  if (ids.length && fs.some((f) => f.suno && HIS.test(f.tags?.artist ?? ""))) return finish("not-on-onus", "Suno link and your name in the file", null, null);
  if (ids.length) return finish("suno-unknown", `Suno link that was not on your two pages${listDate ? ` on ${listDate.slice(0, 10)}` : ""}`, null, null);
  // the name, with the length as the check
  let near = null;
  for (const n of [...r.names, r.tags.title].filter(Boolean)) {
    if (normalizeTitle(stripCopies(n)).length < 2) continue;
    const m = matchFile(n, r.ms, index);
    if (m.kind !== "matched") continue;
    if (m.how === "title-suffix" && STEM.test(stripCopies(n))) return finish("part", `a stem of ${m.clip.title}`, null, null);
    const c = m.clip;
    const fits = r.ms && c.duration_ms && Math.abs(c.duration_ms - r.ms) <= lengthSlackMs(r.ms);
    if (fits) { const s = bySuno.get(c.id); return s ? onOnus(s, "name and length") : finish("not-on-onus", "name and length", null, c); }
    near ??= c;
  }
  const stem = r.names.find((n) => STEM.test(stripCopies(n)));
  if (stem) return finish("part", "a stem (one part of a song)", null, null);
  if (near) return finish("other-version", "same name as one of your songs, different length", bySuno.get(near.id) ?? null, near);
  const artist = r.tags.artist || r.tags.album_artist || "";
  if (HIS.test(artist)) return finish("not-on-onus", "your name in the file", null, null);
  if (fs.every((f) => SAMPLE.test(f.path))) return finish("sample", "in a sample folder", null, null);
  if (fs.every((f) => APP.test(f.path))) return finish("app", "belongs to a game or app", null, null);
  if (artist && (r.tags.album || r.tags.track || r.tags.date)) return finish("other-people", `by ${artist}`, null, null);
  if (r.names.some((n) => REC.test(n))) return finish("recording", "looks like a recording", null, null);
  if (fs.some((f) => f.saysSuno)) return finish("suno-unknown", "made with Suno, no song link in it", null, null);
  return finish("cant-tell", artist ? `by ${artist}` : "no link, no name match", null, null);
}
const songs = [...groups.values()].map(place);
// several files that turned out to be one ONUS or Suno song count once
const merged = new Map();
for (const s of songs) {
  const k = s.suno && ["on-onus", "needs-audio", "not-on-onus"].includes(s.where) ? `${s.where}|${s.suno}` : `x${merged.size}`;
  const m = merged.get(k);
  if (m) { m.files.push(...s.files); m.names = [...new Set([...m.names, ...s.names])]; } else merged.set(k, s);
}
const all = [...merged.values()];
const pcHas = new Set(all.filter((s) => s.where === "needs-audio").map((s) => s.onus_id));

// names inside zips and online-only files: only the name can be compared
const nameOnly = (n, ms) => { const m = matchFile(n, ms, index); return m.kind === "matched" ? { clip: m.clip, song: bySuno.get(m.clip.id) ?? null } : null; };
const tell = (n) => { const x = nameOnly(n, null); if (!x) return isDeclined(n) ? "declined" : "cant-tell"; return x.song ? (x.song.audio ? "on-onus" : "needs-audio") : "not-on-onus"; };
const online = loose.filter((f) => f.kind === "online-only").map((f) => ({ path: f.path, size: f.size, where: tell(name(f)), title: nameOnly(name(f), null)?.clip.title ?? name(f), onus_id: nameOnly(name(f), null)?.song?.id ?? null }));
const zipped = res.zips.flatMap((z) => (z.songs ?? []).filter((s) => s.size >= 150 * 1024 && !STEM.test(baseName(s.name)) && !SAMPLE.test(`${z.path}/${s.name}`)).map((s) => ({ zip: z.path, name: s.name, size: s.size, where: tell(s.name), onus_id: nameOnly(s.name, null)?.song?.id ?? null })));

const time = (ms) => (ms ? `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000) % 60).padStart(2, "0")}` : "?");
const line = (s) => `[ ] ${s.title}  (${time(s.ms)})${s.rush ? "  ** ONUS Rush **" : ""}${s.phone ? "  (also coming from your phone)" : ""}${s.asked ? "  (asked you about this one: other people's music in it)" : ""}${s.files.length > 1 ? `  ${s.files.length} copies` : ""}\n      ${s.best}${s.how ? `\n      how I know: ${s.how}` : ""}`;
const pick = (w) => all.filter((s) => s.where === w).sort((a, b) => b.rush - a.rush || String(a.title).localeCompare(String(b.title)));
const SECTIONS = [["not-on-onus", "YOUR SONGS THAT ARE NOT ON ONUS"], ["needs-audio", "ON ONUS AS A LINK ONLY: YOUR PC HAS THE AUDIO"], ["suno-unknown", "MADE WITH SUNO, BUT NOT FOUND ON YOUR TWO PAGES"], ["other-version", "SAME NAME AS ONE OF YOUR SONGS, DIFFERENT LENGTH"], ["cant-tell", "CAN'T TELL WHOSE THESE ARE"], ["declined", "YOU ALREADY SAID TO LEAVE THESE OUT"], ["recording", "RECORDINGS"], ["part", "PARTS OF SONGS (STEMS)"], ["other-people", "OTHER PEOPLE'S MUSIC"], ["sample", "SAMPLES"], ["app", "GAMES AND APPS"], ["on-onus", "ALREADY ON ONUS WITH AUDIO"]];
const counts = `Songs on this PC compared with ONUS (${onus.length} songs there, ${onus.filter((s) => s.audio).length} with audio)\n${SECTIONS.map(([k, t]) => `${pick(k).length}  ${t.toLowerCase()}`).join("\n")}\n`;
const SHORT = new Set(["not-on-onus", "needs-audio", "suno-unknown", "other-version", "cant-tell", "declined", "recording"]);
let full = counts;
let short = counts;
for (const [k, t] of SECTIONS) {
  const l = pick(k);
  if (!l.length) continue;
  const block = `\n\n${t} (${l.length})\n\n${l.map(line).join("\n")}\n`;
  full += block;
  if (SHORT.has(k)) short += block;
}
let extra = "";
const nz = zipped.filter((z) => ["not-on-onus", "needs-audio"].includes(z.where));
if (nz.length) extra += `\n\nINSIDE ZIP FILES (by name only)\n\n${nz.map((z) => `[ ] ${z.name}  (${z.where === "needs-audio" ? "on ONUS, no audio yet" : "not on ONUS"})\n      ${z.zip}`).join("\n")}\n`;
const no = online.filter((z) => z.where !== "on-onus");
if (no.length) extra += `\n\nKEPT ONLINE ONLY, NOT OPENED (by name only)\n\n${no.map((z) => `[ ] ${z.title}  (${z.where})\n      ${z.path}`).join("\n")}\n`;
if (res.videos.length) extra += `\n\nSUNO VIDEOS\n\n${res.videos.map((v) => `[ ] ${bySuno.get(v.suno)?.title ?? index.byId.get(v.suno)?.title ?? baseName(v.path)}  (${bySuno.has(v.suno) ? (bySuno.get(v.suno).audio ? "on ONUS with audio" : "on ONUS, no audio yet") : "not on ONUS"})\n      ${v.path}`).join("\n")}\n`;
writeFileSync(join(out, "songs-full.txt"), full + extra);
writeFileSync(join(out, "songs-to-pick.txt"), short + extra);
writeFileSync(join(out, "compared.json"), JSON.stringify({ made_at: new Date().toISOString(), onus_list_from: list.made_at, suno_list_from: listDate, summary: res.summary, songs: all, online, zipped }, null, 1));
console.log(`Suno titles saved on this PC: ${clips.length - onus.length} (${listDate ?? "none found"})`);
console.log(Object.fromEntries(SECTIONS.map(([k]) => [k, pick(k).length])));
console.log("Rush, not on ONUS or needs audio:", all.filter((s) => s.rush && ["not-on-onus", "needs-audio", "suno-unknown", "cant-tell", "other-version"].includes(s.where)).map((s) => `${s.title} [${s.where}]${s.phone ? " phone" : ""}`));
console.log("not on ONUS, with a Suno id:", all.filter((s) => s.suno && s.where === "not-on-onus").length);
console.log("online only:", online.length, "zip songs that matter:", nz.length, "ONUS songs still without audio after this:", onus.filter((s) => !s.audio && !pcHas.has(s.id)).length);
