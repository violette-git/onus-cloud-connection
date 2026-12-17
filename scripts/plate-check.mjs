// Checks the generative cover plates (src/lib/plate.ts) without a browser:
//   - the same id always gives the same plate (snapshot of 3 ids in scripts/plate-snapshots.json)
//   - every pattern and every ink shows up, and all 36 pairs are reachable
//   - each plate is under 2 KB of SVG
//
//   node scripts/plate-check.mjs           check
//   UPDATE=1 node scripts/plate-check.mjs  rewrite the snapshot after an intended change
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "vite";

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
const { plateSvg, plateSpec, PLATE_INKS, PLATE_PATTERNS } = await vite.ssrLoadModule("/src/lib/plate.ts");
await vite.close();

const problems = [];
const SNAP = new URL("./plate-snapshots.json", import.meta.url);
const ids = ["00000000-0000-4000-8000-000000000001", "6f1d2c3b-9a8e-4d7c-b6a5-0f1e2d3c4b5a", "a-fixed-landing-seed"];
const snap = Object.fromEntries(ids.map((id) => [id, createHash("sha256").update(plateSvg({ seed: id, title: "Night bus home" })).digest("hex").slice(0, 16)]));
// Rendering twice must give the same string.
for (const id of ids) if (plateSvg({ seed: id, title: "x" }) !== plateSvg({ seed: id, title: "x" })) problems.push(`not deterministic: ${id}`);
if (process.env.UPDATE) {
  writeFileSync(SNAP, JSON.stringify(snap, null, 2) + "\n");
  console.log("plate snapshot written");
} else {
  const saved = JSON.parse(readFileSync(SNAP, "utf8"));
  for (const id of ids) if (saved[id] !== snap[id]) problems.push(`snapshot changed for ${id}: ${saved[id]} -> ${snap[id]}`);
}

const pairs = new Set();
let biggest = 0;
for (let i = 0; i < 3000; i++) {
  const seed = `song-${i}`;
  const s = plateSpec(seed);
  pairs.add(`${s.pattern}|${s.ink}`);
  const title = i % 2 ? "A very long title with many words and letters" : "";
  for (const mode of ["art", "flat"]) biggest = Math.max(biggest, Buffer.byteLength(plateSvg({ seed, title }, mode)));
}
if (pairs.size !== PLATE_INKS.length * PLATE_PATTERNS.length) problems.push(`only ${pairs.size} of 36 pattern and ink pairs reached`);
if (biggest >= 2048) problems.push(`largest plate is ${biggest} bytes (limit 2048)`);

console.log(`plates: ${PLATE_PATTERNS.length} patterns x ${PLATE_INKS.length} inks, ${pairs.size} pairs reached, largest ${biggest} bytes, ${problems.length} problems`);
for (const p of problems) console.log("  " + p);
process.exit(problems.length ? 1 : 0);
