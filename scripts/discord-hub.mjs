/**
 * Draws the ONUS Discord Server Hub images to tools/discord-setup/hub/.
 *   node scripts/discord-hub.mjs [outDir]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "discord-hub");
mkdirSync(tmp, { recursive: true });
async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}
const hub = await bundle("src/og/hub.ts", "hub");
const plate = await bundle("src/lib/plate.ts", "plate");

/** The first seed whose plate has this ink and pattern. */
function seedFor(ink, pattern, start = 0) {
  for (let i = start; i < 20000; i++) {
    const s = `onus-hub-${i}`;
    const spec = plate.plateSpec(s);
    if (spec.ink === ink && (!pattern || spec.pattern === pattern)) return s;
  }
  return "onus-hub";
}

const out = process.argv[2] || join(root, "tools", "discord-setup", "hub");
mkdirSync(out, { recursive: true });
const deflate = (b) => deflateSync(b, { level: 9 });
const save = async (name, raster) => {
  const png = await hub.encode(raster, deflate);
  writeFileSync(join(out, `${name}.png`), png);
  console.log(`${name}.png ${png.length} bytes`);
};

await save("hub-banner", hub.drawHubBanner(seedFor("#D7FF3F", "interlock")));

const cards = [
  { slug: "card-radio", kicker: "ONUS / Radio", lines: ["ONUS Radio", "live 24/7"], ink: "#D7FF3F", tags: ["24/7", "Heavy", "Beats", "Drift"], footer: "ONUS.SOCIAL/RADIO", pattern: "grooves" },
  { slug: "card-get-on-radio", kicker: "ONUS / Your songs", lines: ["Get your songs", "on the radio"], ink: "#FF5AA8", tags: ["add a song", "radio on"], footer: "ONUS.SOCIAL/SONGS/NEW", pattern: "roll" },
  { slug: "card-collab", kicker: "ONUS / Collabs", lines: ["Find a", "collab"], ink: "#7CC8FF", tags: ["vocals", "lyrics", "covers", "video"], footer: "ONUS.SOCIAL/COLLABS", pattern: "wave" },
  { slug: "card-challenges", kicker: "ONUS / Challenges", lines: ["Song", "challenges"], ink: "#FF8A3D", tags: ["one theme", "one week"], footer: "ONUS.SOCIAL/CHALLENGES", pattern: "halftone" },
  { slug: "card-rules", kicker: "ONUS / House rules", lines: ["Be kind.", "Make", "something."], ink: "#C9A7FF", tags: ["read #rules"], footer: "ONUS.SOCIAL", pattern: "glyph" },
];
for (const c of cards) await save(c.slug, hub.drawHubCard({ ...c, seed: seedFor(c.ink, c.pattern) }));
