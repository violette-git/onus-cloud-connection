// Runs every look in scripts/looks/*.mjs on the built site or app with demo data, in Chrome, and saves pictures and
// results.md. Nothing live is touched. A look is `export default async ({ open, say, picture, seen, APP, BASE, out, sideways }) => {}`.
//   npx vite build && node scripts/build-worker.mjs && node scripts/new-features-check.mjs <site|app> <out dir> [only this look, or 2/4 for the second of four parts]
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { STORAGE_KEY, SUPABASE, fakeSession, mockRest } from "./mock-data.mjs";
const [where = "site", out = "out", only] = process.argv.slice(2);
const APP = where === "app";
const PORT = Number(process.env.PORT ?? 4173);
const BASE = `http://localhost:${PORT}`;
mkdirSync(out, { recursive: true });

// The built files, with the real worker in front of the paths in _routes.json, as Cloudflare Pages runs them.
const DIST = "dist";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
const file = (path) => {
  const p = join(DIST, decodeURIComponent(path));
  return p.startsWith(DIST) && existsSync(p) && statSync(p).isFile() ? p : null;
};
const asset = (path) => {
  const p = file(path === "/" ? "/index.html" : path) ?? join(DIST, "index.html");
  return new Response(readFileSync(p), { headers: { "content-type": TYPES[extname(p)] ?? "application/octet-stream" } });
};
const worker = (await import(pathToFileURL(join(process.cwd(), DIST, "_worker.js")).href)).default;
const routes = JSON.parse(readFileSync(join(DIST, "_routes.json"), "utf8")).include.map((r) => r.replace(/\*$/, ""));
// The worker's own calls to the database get the demo answers too; looks can add more with workerFetch.
export const workerFetch = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === "string" ? input : input.url;
  for (const f of workerFetch) {
    const r = await f(url, init);
    if (r) return r;
  }
  if (url.startsWith(SUPABASE)) {
    const r = mockRest(init.method ?? "GET", url, new Headers(init.headers).get("accept") ?? "", fakeSession().user, init.body ?? null);
    return new Response(r.body, { status: r.status, headers: r.headers });
  }
  return realFetch(input, init);
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, BASE);
    const mine = routes.some((r) => url.pathname.startsWith(r));
    const answer = mine
      ? await worker.fetch(new Request(url, { method: req.method, headers: req.headers }), { ASSETS: { fetch: async (u) => asset(new URL(typeof u === "string" ? u : u.url).pathname) } }, { waitUntil() {}, passThroughOnException() {} })
      : asset(url.pathname);
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  } catch (e) {
    res.writeHead(500);
    res.end(String(e));
  }
}).listen(PORT);

const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
let bad = 0;
const [part, parts] = /^\d+\/\d+$/.test(only ?? "") ? only.split("/").map(Number) : [1, 1];
for (const f of readdirSync("scripts/looks").filter((x) => x.endsWith(".mjs") && (!only || parts > 1 || x === `${only}.mjs`)).sort().filter((_, i) => i % parts === part - 1)) {
  const name = f.replace(/\.mjs$/, "");
  const rows = [];
  const faults = [];
  const say = (what, ok, more = "") => {
    rows.push(`| ${what} | ${ok ? "pass" : "FAIL"} | ${String(more).replace(/\|/g, "/").replace(/\s+/g, " ").slice(0, 300)} |`);
    if (!ok) bad++;
    console.log(ok ? "pass" : "FAIL", `${name}: ${what}`, more);
  };
  const contexts = [];
  // What one look answers for the worker is not left for the next one.
  workerFetch.length = 0;
  /** A fresh page with demo data. opts: signedIn, wide, size [w, h], app (false = the plain website even in an app run), routes [[glob, handler]] */
  const open = async (path, opts = {}) => {
    const { signedIn = true, wide = false, size, routes: more = [] } = opts;
    const [width, height] = size ?? (wide ? [1280, 900] : [390, 844]);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: wide ? 1 : 2, isMobile: !wide, hasTouch: !wide, acceptDownloads: true });
    contexts.push(ctx);
    ctx.setDefaultTimeout(15000);
    await ctx.addInitScript(([key, session]) => {
      try {
        if (session) localStorage.setItem(key, session);
        localStorage.setItem("onus.noTrack", "1");
      } catch { /* another site's frame */ }
    }, [STORAGE_KEY, signedIn ? JSON.stringify(fakeSession()) : null]);
    await ctx.route(`${SUPABASE}/**`, (route) => {
      const q = route.request();
      const r = mockRest(q.method(), q.url(), q.headers()["accept"] ?? "", fakeSession().user, q.postData() ?? null);
      return route.fulfill({ status: r.status, headers: r.headers, body: r.body ?? undefined });
    });
    await ctx.route("**/radio/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ on: true, uploads: true }) }));
    await ctx.route("https://radio.onus.social/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
    for (const [glob, handler] of more) await ctx.route(glob, handler);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => faults.push(`${path}: ${e.message}`));
    if (APP && opts.app !== false) await page.goto(`${BASE}/?app=1`);
    await page.goto(BASE + path);
    return page;
  };
  const seen = (l) => l.first().waitFor({ state: "visible" }).then(() => true, () => false);
  const picture = (l, shot) => l.screenshot({ path: `${out}/${where}-${name}-${shot}.png` }).catch((e) => say(`picture ${shot}`, false, e.message));
  const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  try {
    await (await import(pathToFileURL(join(process.cwd(), "scripts/looks", f)).href)).default({ open, say, picture, seen, sideways, APP, BASE, SUPABASE, out, browser, workerFetch });
  } catch (e) {
    say("finished", false, e.stack ?? e.message);
    for (const [i, c] of contexts.entries()) for (const p of c.pages()) await picture(p, `stopped-${i}`);
  }
  workerFetch.length = 0; // a look that stopped halfway leaves nothing for the next one
  say("no errors on the pages", faults.length === 0, faults.join("; "));
  for (const c of contexts) await c.close().catch(() => undefined);
  writeFileSync(`${out}/${where}-${name}-results.md`, `## ${name}\n\n| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n`);
}
await browser.close();
server.close();
process.exit(bad ? 1 : 0);
