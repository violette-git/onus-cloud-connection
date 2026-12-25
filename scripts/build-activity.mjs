// Builds the ONUS Radio player that runs inside Discord (a Discord Activity).
//
//   npm run build:activity                    -> dist-activity/index.html, ONE self-contained file
//   ONUS_DISCORD_CLIENT_ID=<app id> npm run build:activity
//   node scripts/build-activity.mjs --split   -> index.html + app.js + app.css + fonts, in case Discord's
//                                                policy ever refuses inline scripts or data: fonts
//
// The page is deployed on its own (a small Cloudflare Pages project), never with the main site, and
// Discord serves it from https://<client_id>.discordsays.com/ through the root URL mapping. Every call
// it makes goes through the URL mappings listed in activity/README.md.
import { readFileSync, writeFileSync, mkdirSync, rmSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "dist-activity");
const split = process.argv.includes("--split");

function env(file) {
  const o = {};
  for (const line of readFileSync(join(root, file), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) o[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return o;
}
const e = env(".env.production");
const url = e.VITE_SUPABASE_URL;
const key = e.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url ?? "")) throw new Error("VITE_SUPABASE_URL missing or unexpected in .env.production");
// Only the publishable (anon) key may ever be inlined; never a secret or service key.
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY must be an sb_publishable_ key");
const clientId = process.env.ONUS_DISCORD_CLIENT_ID ?? "";
if (clientId && !/^[0-9]{15,22}$/.test(clientId)) throw new Error("ONUS_DISCORD_CLIENT_ID must be the Discord application id (digits only)");

export const DEFINE = {
  __SUPABASE_URL__: JSON.stringify(url),
  __SUPABASE_KEY__: JSON.stringify(key),
  __ONUS_DISCORD_CLIENT_ID__: JSON.stringify(clientId),
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const tmp = join(root, "node_modules", ".cache", "build-activity");
mkdirSync(tmp, { recursive: true });
const jsFile = join(tmp, "app.js");
await build({
  input: join(root, "activity/src/main.ts"),
  platform: "browser",
  logLevel: "warn",
  transform: { define: DEFINE },
  output: { file: jsFile, format: "iife", minify: true, codeSplitting: false },
});
const js = readFileSync(jsFile, "utf8");

const font = (rel) => readFileSync(join(root, "node_modules", rel));
const ARCHIVO = "@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2";
const JETBRAINS = "@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2";
let css = readFileSync(join(root, "activity/src/styles.css"), "utf8");
const template = readFileSync(join(root, "activity/index.html"), "utf8");
const put = (html, marker, text) => html.replace(marker, () => text);

let html;
if (split) {
  mkdirSync(join(out, "fonts"), { recursive: true });
  writeFileSync(join(out, "fonts/archivo.woff2"), font(ARCHIVO));
  writeFileSync(join(out, "fonts/jetbrains-mono.woff2"), font(JETBRAINS));
  css = css.replace("@ARCHIVO@", "fonts/archivo.woff2").replace("@JETBRAINS@", "fonts/jetbrains-mono.woff2");
  writeFileSync(join(out, "app.css"), css);
  writeFileSync(join(out, "app.js"), js);
  html = put(put(template, "<!--@STYLE@-->", '<link rel="stylesheet" href="app.css" />'), "<!--@SCRIPT@-->", '<script src="app.js"></script>');
} else {
  const b64 = (rel) => `data:font/woff2;base64,${font(rel).toString("base64")}`;
  css = css.replace("@ARCHIVO@", b64(ARCHIVO)).replace("@JETBRAINS@", b64(JETBRAINS));
  // A "</script" or "</style" inside the code would end the tag early.
  const safeJs = js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
  const safeCss = css.replace(/<\/style/gi, "<\\/style");
  html = put(put(template, "<!--@STYLE@-->", `<style>${safeCss}</style>`), "<!--@SCRIPT@-->", `<script>${safeJs}</script>`);
}
writeFileSync(join(out, "index.html"), html);
// Cloudflare Pages: the page may be framed by Discord, and nothing else is cached for long.
writeFileSync(join(out, "_headers"), ["/*", "  Cache-Control: public, max-age=300", "  X-Content-Type-Options: nosniff", "  Referrer-Policy: strict-origin-when-cross-origin", ""].join("\n"));

if (!split && /<script[^>]+src=|<link[^>]+href=/i.test(html)) throw new Error("dist-activity/index.html must not load other files");
const kib = (n) => `${(n / 1024).toFixed(1)} KiB`;
const size = statSync(join(out, "index.html")).size;
console.log(`dist-activity/index.html ${kib(size)} (gzip ${kib(gzipSync(readFileSync(join(out, "index.html"))).length)})${split ? " + app.js, app.css, fonts/" : ", one self-contained file"}`);
console.log(`Discord client id: ${clientId || "not set (ONUS_DISCORD_CLIENT_ID); the page uses a placeholder and Discord will not finish the handshake"}`);
