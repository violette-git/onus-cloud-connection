// Puts new recordings into the clips folder, drops the ones nobody needs any more, and writes each
// voice's index.json ({ done, total }), which is how the site knows a voice is ready.
//
//   node scripts/host-clips/publish.mjs <clips folder> <want.json> <new recordings folder>...
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [clips, wantFile, ...fresh] = process.argv.slice(2);
const { want, keep } = JSON.parse(readFileSync(wantFile, "utf8"));
mkdirSync(clips, { recursive: true });
for (const dir of fresh) if (existsSync(dir)) cpSync(dir, clips, { recursive: true });
for (const voice of readdirSync(clips, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z0-9]+-[a-z0-9]+$/.test(d.name)).map((d) => d.name)) {
  if (!want[voice] && !keep.includes(voice)) rmSync(join(clips, voice), { recursive: true });
}
for (const [voice, hashes] of Object.entries(want)) {
  const need = new Set(hashes);
  const dir = join(clips, voice);
  mkdirSync(dir, { recursive: true });
  let done = 0;
  for (const ab of readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const f of readdirSync(join(dir, ab.name))) {
      if (need.has(f.replace(/\.mp3$/, ""))) done++;
      else rmSync(join(dir, ab.name, f));
    }
  }
  writeFileSync(join(dir, "index.json"), JSON.stringify({ done, total: need.size }));
  console.log(`${voice}: ${done} of ${need.size}`);
}
