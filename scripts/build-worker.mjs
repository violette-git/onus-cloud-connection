// Builds the link preview worker for a Cloudflare Pages direct upload.
//
//   npm run build:worker        (after npm run build; `npm run build:pages` runs both)
//
// Writes, next to the static site in dist/:
//   dist/_worker.js    advanced-mode Pages worker, one ES module, no WASM, no imports
//   dist/_routes.json  only the link preview, radio and song cover routes run the worker; everything else stays static
//   dist/embed-assets/ the two fonts of the player for other websites, under an address that never changes
//
// Neither file may be uploaded as a static asset: see DEPLOY-NOTES in
// /mnt/project-files/onus/design/link-previews.md (and the README section "Link previews").
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");

function env(file) {
  const out = {};
  for (const line of readFileSync(join(root, file), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

const e = env(".env.production");
const url = e.VITE_SUPABASE_URL;
const key = e.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url ?? "")) throw new Error("VITE_SUPABASE_URL missing or unexpected in .env.production");
// Only the publishable (anon) key may ever be inlined; never a secret or service key.
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY must be an sb_publishable_ key");

if (!existsSync(join(dist, "index.html"))) throw new Error("dist/index.html is missing: run npm run build first");
const html = readFileSync(join(dist, "index.html"), "utf8");
if (!html.includes("<!--og:start-->") || !html.includes("<!--og:end-->")) throw new Error("dist/index.html lost the <!--og:start--> / <!--og:end--> markers");
if (!existsSync(join(dist, "og-default.png"))) throw new Error("dist/og-default.png is missing");

export const ROUTES = {
  version: 1,
  description: "ONUS link previews, the player for other websites, ONUS Radio, song covers, chat, Discord and account (/api/*), and /sitemap.xml: only these paths run _worker.js",
  include: ["/songs/*", "/u/*", "/requests/*", "/collabs/*", "/og/*", "/radio/*", "/api/*", "/collab/*", "/embed/*", "/sitemap.xml"],
  exclude: [],
};

const define = { __SUPABASE_URL__: JSON.stringify(url), __SUPABASE_KEY__: JSON.stringify(key) };

/** The code inside the player for other websites (src/embed/client.ts), as text: the worker writes it into that page. */
async function embedClient() {
  const file = join(root, "node_modules", ".cache", "embed", "client.js");
  mkdirSync(dirname(file), { recursive: true });
  await build({ input: join(root, "src/embed/client.ts"), platform: "browser", logLevel: "warn", transform: { define }, output: { file, format: "iife", minify: true, codeSplitting: false } });
  const js = readFileSync(file, "utf8").trim();
  if (js.length > 60_000) throw new Error(`the embed player is ${js.length} characters: it must not pull in the site's libraries`);
  return js;
}

export async function bundleWorker(outFile, minify = true) {
  await build({
    input: join(root, "src/og/worker.ts"),
    platform: "browser",
    logLevel: "warn",
    transform: { define: { ...define, __EMBED_JS__: JSON.stringify(await embedClient()) } },
    output: { file: outFile, format: "esm", minify, codeSplitting: false },
  });
}

await bundleWorker(join(dist, "_worker.js"));
mkdirSync(join(dist, "embed-assets"), { recursive: true });
for (const [name, from] of [["archivo", "archivo/files/archivo-latin-wdth-normal"], ["jetbrains-mono", "jetbrains-mono/files/jetbrains-mono-latin-wght-normal"]])
  copyFileSync(join(root, "node_modules/@fontsource-variable", `${from}.woff2`), join(dist, "embed-assets", `${name}.woff2`));
// The public API described for other programs, at /developers/openapi.json: a plain file, so reading it costs no call.
mkdirSync(join(dist, "developers"), { recursive: true });
copyFileSync(join(root, "src/publicApi/openapi.json"), join(dist, "developers", "openapi.json"));
writeFileSync(join(dist, "_routes.json"), `${JSON.stringify(ROUTES, null, 2)}\n`);

const js = readFileSync(join(dist, "_worker.js"));
if (/(^|[;\n}])\s*import\s*[\w{*"']/.test(js.toString("utf8"))) throw new Error("dist/_worker.js still imports other modules; it must be a single file");
const kib = (n) => `${(n / 1024).toFixed(1)} KiB`;
console.log(`dist/_worker.js   ${kib(statSync(join(dist, "_worker.js")).size)} (gzip ${kib(gzipSync(js).length)}); Workers limit 64 MiB uncompressed`);
console.log(`dist/_routes.json include ${ROUTES.include.join(" ")}`);
