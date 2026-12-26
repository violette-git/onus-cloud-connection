// Lists every sentence the radio hosts can say in the voices the owner picked, and which of them still
// need recording. Reads only what any visitor can read (the publishable key).
//
//   node --experimental-strip-types scripts/host-clips/lines.mjs <clips folder> <out folder> [shards]
//
// Writes <out>/todo-<n>.json (what each recorder makes), <out>/want.json (every file each voice should
// have) and prints shards=[...] for the workflow.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIRST_CAST, pickHosts, readCast } from "../../src/radio/cast.ts";
import { clipHash, hostSentences, secondSentences } from "../../src/radio/hostLines.ts";
import { isLive, voiceById } from "../../src/radio/voices.ts";

const [clips, out, shardsRaw] = process.argv.slice(2);
if (!clips || !out) throw new Error("usage: lines.mjs <clips folder> <out folder> [shards]");
const SHARDS = Number(shardsRaw ?? 6);
const env = Object.fromEntries([...readFileSync(new URL("../../.env.production", import.meta.url), "utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
const URL_ = env.VITE_SUPABASE_URL;
const headers = { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" };

async function rows(path) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    const r = await fetch(`${URL_}/rest/v1/${path}`, { headers: { ...headers, range: `${from}-${from + 999}`, "range-unit": "items" } });
    if (!r.ok) throw new Error(`${path.split("?")[0]} answered ${r.status}`);
    const page = await r.json();
    all.push(...page);
    if (page.length < 1000) return all;
  }
}
async function call(name) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: "POST", headers, body: "{}" });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${name} answered ${r.status}`);
  return r.json();
}

const cast = readCast(await call("radio_hosts_cast")) ?? FIRST_CAST;
const [templates, tracks, lineup, said] = await Promise.all([rows("radio_host_lines?select=line&order=id"), rows("radio_tracks?select=song_id,uploader_id&status=eq.active&order=id"), call("radio_lineup"), call("radio_remarks")]);
// Only on this branch: the new wording, before the database has it.
for (const l of templates) {
  l.line = l.line.replaceAll("Vesper", "{host}").replace("That was {prev_title}, and this is {title}.", "That was {prev_title}. And this is {title}.");
  if (l.line === "{handle} sent us {title}. Let's hear it.") l.line = "{handle} sent us this one. It's called {title}.";
  if (l.line === "{title}. That's the name. {handle} made it. Here it is.") l.line = "{title}. That's the name, and {handle} made it.";
}
const songIds = [...new Set(tracks.map((t) => t.song_id))];
const byId = new Map();
for (let i = 0; i < songIds.length; i += 100) for (const s of await rows(`songs?select=id,title,genres&id=in.(${songIds.slice(i, i + 100).join(",")})`)) byId.set(s.id, s);
const people = new Map((await rows(`profiles?select=id,handle&id=in.(${[...new Set(tracks.map((t) => t.uploader_id))].join(",")})`)).map((p) => [p.id, p.handle]));
const remarks = new Map((said ?? []).map((r) => [r.song_id, r]));
const songs = tracks.filter((t) => byId.has(t.song_id)).map((t) => {
  const s = byId.get(t.song_id);
  return { songId: s.id, title: s.title, handle: people.get(t.uploader_id) ?? null, genres: s.genres ?? [], remarks: remarks.get(s.id)?.line ?? [], tags: remarks.get(s.id)?.tag ?? [] };
});

const channels = lineup?.channels ?? [];
/** Every show name of a channel. */
function shows(c) {
  const found = new Set();
  const names = (x) => {
    if (Array.isArray(x)) x.forEach(names);
    else if (x && typeof x === "object") {
      if (typeof x.name === "string") found.add(x.name);
      Object.values(x).forEach(names);
    }
  };
  names([c.blocks, c.block_now, c.block_next]);
  return [...found];
}
if (!songs.length || !channels.length) throw new Error("no songs or no stations: nothing is recorded rather than the wrong thing");

// What each host can be asked to say: the songs, stations and shows of the channels they talk on. A channel
// that names no genres can play any song.
const norm = (g) => g.trim().toLowerCase();
const plays = (c, s) => !c.genres?.length || s.genres.some((g) => c.genres.some((w) => norm(w) === norm(g)));
const jobs = new Map(cast.hosts.map((h) => [h.id, { stations: new Set(), blocks: new Set(), songs: new Set(), before: new Set() }]));
const besides = { songs: new Set(), names: new Set() };
for (const c of channels) {
  const pool = songs.filter((s) => plays(c, s));
  for (const s of pool) {
    const who = pickHosts(cast, c.id, s.genres);
    const j = jobs.get(who.host);
    j.stations.add(c.name);
    shows(c).forEach((b) => j.blocks.add(b));
    j.songs.add(s);
    pool.forEach((b) => j.before.add(b));
    if (who.second) {
      besides.songs.add(s);
      besides.names.add(cast.hosts.find((h) => h.id === who.host).name);
    }
  }
}

const want = {};
const todo = new Map();
for (const h of cast.hosts) {
  const v = voiceById(h.voice);
  if (!v || isLive(v)) continue;
  const j = jobs.get(h.id);
  const lines = new Set(j.songs.size ? hostSentences({ host: h.name, templates: templates.map((t) => t.line), stations: [...j.stations], blocks: [...j.blocks], songs: [...j.songs], before: [...j.before] }) : []);
  if (cast.second === h.id || cast.cast.some((c) => c.second === h.id)) secondSentences([...besides.songs], [...besides.names]).forEach((l) => lines.add(l));
  if (!lines.size) continue;
  want[v.id] ??= [];
  for (const text of lines) {
    const hash = await clipHash(text);
    if (!want[v.id].includes(hash)) want[v.id].push(hash);
    if (!existsSync(join(clips, v.id, hash.slice(0, 2), `${hash}.mp3`))) todo.set(`${v.id}/${hash}`, { voice: v.id, hash, text });
  }
}
// The voices before the last change may still be on air: their files stay.
const keep = cast.hosts.map((h) => h.prev_voice).filter((x) => voiceById(x));
const list = [...todo.values()];
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "want.json"), JSON.stringify({ want, keep }));
const n = Math.min(SHARDS, Math.ceil(list.length / 40));
for (let i = 0; i < n; i++) writeFileSync(join(out, `todo-${i}.json`), JSON.stringify(list.filter((_, k) => k % n === i)));
console.error(`${songs.length} songs, ${remarks.size} with remarks, ${channels.length} stations; ${Object.entries(want).map(([k, v]) => `${k} ${v.length}`).join(", ")}; ${list.length} to record`);
console.log(`shards=${JSON.stringify([...Array(n).keys()])}`);
