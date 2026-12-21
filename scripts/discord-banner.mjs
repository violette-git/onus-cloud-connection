/**
 * Draws the ONUS Discord banner (1920 x 1080 PNG) to tools/discord-setup/onus-discord-banner.png.
 *   node scripts/discord-banner.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "discord-banner");
mkdirSync(tmp, { recursive: true });

async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}

const banner = await bundle("src/og/banner.ts", "banner");
const plate = await bundle("src/lib/plate.ts", "plate");

// The acid interlock tile, same as the default link preview.
let seed = "onus-signal";
for (let i = 0; i < 5000; i++) {
  const s = `onus-signal-${i}`;
  const spec = plate.plateSpec(s);
  if (spec.ink === "#D7FF3F" && spec.pattern === "interlock") { seed = s; break; }
}

const out = process.argv[2] || join(root, "tools", "discord-setup", "onus-discord-banner.png");
const png = await banner.renderBanner({ seed }, (b) => deflateSync(b, { level: 9 }));
writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes, seed ${seed})`);
