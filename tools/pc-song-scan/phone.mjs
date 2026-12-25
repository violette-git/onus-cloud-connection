#!/usr/bin/env node
/**
 * Lists the songs Windows shows from the owner's phone over Wi-Fi (Phone Link's CrossDevice folder). Owner-only tool.
 *
 *   node phone.mjs <plan.json of the phone songs> <out folder> [CrossDevice folder]
 *
 * Names and sizes only: no file is opened, so nothing is downloaded from the phone. The folder can fill in slowly, so it
 * looks three times, 20 seconds apart. Prints how many of the plan's songs it sees; the full list goes to phone-files.txt.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { baseName, buildIndex, matchFile } from "./match.mjs";

const [planPath, out, root = join(homedir(), "CrossDevice")] = process.argv.slice(2);
if (!planPath || !out) throw new Error("Usage: node phone.mjs <plan.json> <out folder> [CrossDevice folder]");
const plan = JSON.parse(readFileSync(planPath, "utf8"));
const AUDIO = /\.(mp3|wav|m4a|flac|aac|ogg|opus)$/i;
const seen = new Map();
const folders = new Map();
const problems = new Map();
const look = (dir) => {
  let list;
  try {
    list = readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    problems.set(dir, e.code ?? String(e));
    return;
  }
  folders.set(dir, list.length);
  for (const e of list) {
    const p = join(dir, e.name);
    let s = null;
    try {
      s = statSync(p);
    } catch (err) {
      problems.set(p, err.code ?? String(err));
      continue;
    }
    if (s.isDirectory()) look(p);
    else if (AUDIO.test(e.name)) seen.set(p, s.size);
  }
};
const wait = Number(process.env.PHONE_WAIT_MS ?? 20000);
for (let i = 0; i < 3; i++) {
  if (i) await new Promise((r) => setTimeout(r, wait));
  look(root);
  console.log(`look ${i + 1}: ${seen.size} audio files in ${folders.size} folders`);
}
const index = buildIndex(plan.clips);
const hit = new Map();
for (const [p, size] of seen) {
  // a WAV's length follows from its size; other files are matched by name alone
  const ms = /\.wav$/i.test(p) ? (size / 192000) * 1000 : null;
  const m = matchFile(baseName(p), ms, index);
  if (m.kind === "matched" && m.clip.file === "wants") hit.set(m.clip.id, { title: m.clip.title, path: p, size });
}
const download = [...folders].filter(([d]) => /[\\/]download$/i.test(d));
console.log(`Download folder: ${download.length ? download.map(([d, n]) => `${relative(root, d)} (${n} items)`).join(", ") : "not seen"}`);
console.log(`Songs still needing audio that show on the phone: ${hit.size}`);
for (const h of hit.values()) console.log(`  ${h.title}  ${(h.size / 1e6).toFixed(1)} MB  ${relative(root, h.path)}`);
if (problems.size) console.log(`Could not look at ${problems.size} items, for example: ${[...problems].slice(0, 5).map(([p, c]) => `${relative(root, p)} (${c})`).join(", ")}`);
writeFileSync(join(out, "phone-files.txt"), [...seen].map(([p, s]) => `${s}\t${relative(root, p)}`).join("\n") + "\n");
