// Every sentence the database put on air must be one the recorder would have recorded.
//   node --experimental-strip-types scripts/host-scripts-said.mjs <said.json>
import { readFileSync } from "node:fs";
import { hostSentences, sentences } from "../src/radio/hostLines.ts";
const d = JSON.parse(readFileSync(process.argv[2], "utf8"));
let bad = 0;
for (const [id, name] of Object.entries(d.hosts)) {
  const all = hostSentences({ host: name, templates: d.scripts.filter((s) => s.host === id && s.kind !== "tag").map((s) => s.line), stations: d.stations, blocks: d.blocks, songs: d.songs, before: d.songs });
  for (const s of d.said.filter((x) => x.host === id)) for (const t of sentences(s.text)) if (!all.has(t)) { if (bad++ < 20) console.log(`not recorded (${name}): ${t}`); }
}
if (bad) process.exit(1);
console.log(`${d.said.length} different breaks, every sentence has a recording`);
