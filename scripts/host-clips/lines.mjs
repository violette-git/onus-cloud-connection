// Lists every sentence the radio hosts can say in the voices the owner picked, and which of them still
// need recording. Reads only what any visitor can read (the publishable key).
//
//   node --experimental-strip-types scripts/host-clips/lines.mjs <clips folder> <out folder> [shards]
//
// Writes <out>/todo-<n>.json (what each recorder makes), <out>/want.json (every file each voice should
// have) and prints shards=[...] for the workflow. HOST_VOICES="a,b" replaces the owner's choice.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { clipHash, rookSentences, vesperSentences } from "../../src/radio/hostLines.ts";
import { DEFAULT_VOICE_A, DEFAULT_VOICE_B, isLive, voiceById } from "../../src/radio/voices.ts";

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

const choice = process.env.HOST_VOICES ? { voice_a: process.env.HOST_VOICES.split(",")[0], voice_b: process.env.HOST_VOICES.split(",")[1] } : ((await call("radio_host_voice")) ?? { voice_a: DEFAULT_VOICE_A, voice_b: DEFAULT_VOICE_B });
const [templates, tracks, lineup] = await Promise.all([rows("radio_host_lines?select=line&order=id"), rows("radio_tracks?select=song_id,uploader_id&status=eq.active&order=id"), call("radio_lineup")]);
const songIds = [...new Set(tracks.map((t) => t.song_id))];
const byId = new Map();
for (let i = 0; i < songIds.length; i += 100) for (const s of await rows(`songs?select=id,title,genres,share_lyrics,hosts_may_use_lyrics&id=in.(${songIds.slice(i, i + 100).join(",")})`)) byId.set(s.id, s);
const people = new Map((await rows(`profiles?select=id,handle&id=in.(${[...new Set(tracks.map((t) => t.uploader_id))].join(",")})`)).map((p) => [p.id, p.handle]));
const open = [...byId.values()].filter((s) => s.share_lyrics === true && s.hosts_may_use_lyrics === true).map((s) => s.id);
const lyrics = new Map();
for (let i = 0; i < open.length; i += 100) for (const l of await rows(`song_lyrics?select=song_id,lyrics&song_id=in.(${open.slice(i, i + 100).join(",")})`)) lyrics.set(l.song_id, l.lyrics);

const channels = lineup?.channels ?? [];
const blocks = new Set();
const names = (x) => {
  if (Array.isArray(x)) x.forEach(names);
  else if (x && typeof x === "object") {
    if (typeof x.name === "string" && ("start_hour" in x || "starts_ms" in x || "tagline" in x || "days" in x)) blocks.add(x.name);
    Object.values(x).forEach(names);
  }
};
names(channels.map((c) => [c.blocks, c.block_now, c.block_next]));
const src = {
  templates: templates.map((t) => t.line),
  stations: channels.map((c) => c.name),
  blocks: [...blocks],
  songs: tracks.filter((t) => byId.has(t.song_id)).map((t) => {
    const s = byId.get(t.song_id);
    return { songId: s.id, title: s.title, handle: people.get(t.uploader_id) ?? null, genres: s.genres ?? [], lyrics: lyrics.get(s.id) ?? null };
  }),
};
if (!src.songs.length || !src.stations.length) throw new Error("no songs or no stations: nothing is recorded rather than the wrong thing");

const want = {};
const todo = [];
for (const [id, make] of [[choice.voice_a, vesperSentences], [choice.voice_b, rookSentences]]) {
  const v = voiceById(id);
  if (!v || isLive(v)) continue;
  const list = [];
  for (const text of make(src)) list.push({ hash: await clipHash(text), text });
  want[id] = [...new Set([...(want[id] ?? []), ...list.map((x) => x.hash)])];
  for (const x of list) if (!existsSync(join(clips, id, x.hash.slice(0, 2), `${x.hash}.mp3`))) todo.push({ voice: id, ...x });
}
// The voices before the last change may still be on air: their files stay.
const keep = [choice.prev_a, choice.prev_b].filter((x) => voiceById(x));
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "want.json"), JSON.stringify({ want, keep }));
const n = Math.min(SHARDS, Math.ceil(todo.length / 40));
for (let i = 0; i < n; i++) writeFileSync(join(out, `todo-${i}.json`), JSON.stringify(todo.filter((_, k) => k % n === i)));
console.error(`${src.songs.length} songs, ${src.stations.length} stations, ${src.blocks.length} shows; ${Object.entries(want).map(([k, v]) => `${k} ${v.length}`).join(", ")}; ${todo.length} to record`);
console.log(`shards=${JSON.stringify([...Array(n).keys()])}`);
