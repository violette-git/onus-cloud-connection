// Measures every song on ONUS that has its own file, for the radio's visualizer (src/lib/levels/measure.mjs).
// Reads only what any visitor can read. A song already measured from the same file is left alone, and the
// levels of a song that is gone are removed.
//
//   node scripts/levels/make.mjs <levels folder>        needs ffmpeg
//
// Writes <folder>/<first two of the id>/<song id>, <folder>/index.json, { song id: the file it was measured from }, and
// <folder>/feel.json, { song id: how it feels and where its beats are } (src/lib/levels/feel.mjs).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { feel } from "../../src/lib/levels/feel.mjs";
import { RATE, measure } from "../../src/lib/levels/measure.mjs";

const out = process.argv[2];
if (!out) throw new Error("usage: make.mjs <levels folder>");
const SITE = "https://onus.social";
const AT_ONCE = 6;
const env = Object.fromEntries([...readFileSync(new URL("../../.env.production", import.meta.url), "utf8").matchAll(/^([A-Z_]+)=(.*)$/gm)].map((m) => [m[1], m[2].trim()]));

const tracks = [];
for (let from = 0; ; from += 1000) {
  const r = await fetch(`${env.VITE_SUPABASE_URL}/rest/v1/radio_tracks?select=song_id,r2_key,car_r2_key,content_type&status=eq.active&order=created_at.desc,id`, {
    headers: { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY, range: `${from}-${from + 999}`, "range-unit": "items" },
  });
  if (!r.ok) throw new Error(`radio_tracks answered ${r.status}`);
  const page = await r.json();
  tracks.push(...page);
  if (page.length < 1000) break;
}
if (!tracks.length) throw new Error("no songs: nothing is removed on an empty answer");

/** The newest file of each song; a WAV's smaller copy, like the player (playKey). */
const want = new Map();
for (const t of tracks) if (!want.has(t.song_id)) want.set(t.song_id, t.content_type === "audio/wav" && t.car_r2_key ? t.car_r2_key : t.r2_key);

const indexFile = join(out, "index.json");
const have = existsSync(indexFile) ? JSON.parse(readFileSync(indexFile, "utf8")) : {};
const feelFile = join(out, "feel.json");
const feels = existsSync(feelFile) ? JSON.parse(readFileSync(feelFile, "utf8")) : {};
const path = (id) => join(out, id.slice(0, 2), id);

function decode(file) {
  return new Promise((done, bad) => {
    const p = spawn("ffmpeg", ["-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", String(RATE), "-f", "f32le", "-"]);
    const parts = [];
    let said = "";
    p.stdout.on("data", (d) => parts.push(d));
    p.stderr.on("data", (d) => (said += d));
    p.stdin.on("error", () => undefined);
    p.on("error", bad);
    p.on("close", (code) => {
      const b = Buffer.concat(parts);
      if (code || b.length < 4 * RATE) return bad(new Error(said.trim().slice(0, 200) || "no sound in the file"));
      done(new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))));
    });
    p.stdin.end(file);
  });
}

const todo = [...want].filter(([id, key]) => have[id] !== key || !existsSync(path(id)) || !(id in feels));
let made = 0;
const missed = [];
await Promise.all(
  Array.from({ length: AT_ONCE }, async () => {
    for (let job; (job = todo.pop()); ) {
      const [id, key] = job;
      try {
        const r = await fetch(`${SITE}/radio/audio/${key.replace(/^radio\//, "")}`);
        if (!r.ok) throw new Error(`the file answered ${r.status}`);
        const pcm = await decode(Buffer.from(await r.arrayBuffer()));
        const levels = measure(pcm);
        feels[id] = feel(pcm);
        mkdirSync(dirname(path(id)), { recursive: true });
        writeFileSync(path(id), levels);
        have[id] = key;
        made++;
      } catch (e) {
        missed.push(`${id}: ${e.message}`);
      }
    }
  }),
);
for (const id of Object.keys(have)) if (!want.has(id)) delete have[id];
for (const id of Object.keys(feels)) if (!have[id]) delete feels[id];
for (const d of readdirSync(out, { withFileTypes: true })) if (d.isDirectory() && /^[0-9a-f]{2}$/.test(d.name)) for (const f of readdirSync(join(out, d.name))) if (!have[f]) rmSync(join(out, d.name, f));
writeFileSync(indexFile, JSON.stringify(Object.fromEntries(Object.entries(have).sort())));
writeFileSync(feelFile, JSON.stringify(Object.fromEntries(Object.entries(feels).sort())).replace(/\],/g, "],\n"));
console.log(`${made} measured, ${Object.keys(have).length} of ${want.size} songs have levels`);
if (missed.length) console.log(`Next run tries these again:\n${missed.join("\n")}`);
if (missed.length > want.size / 4) process.exitCode = 1;
