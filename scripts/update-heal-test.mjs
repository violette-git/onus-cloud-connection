// npm run test:update-heal (needs a build in dist/ and a Chromium for Playwright)
// Plays the minute after an update: site files are answered with the home page, which the browser may keep for
// 4 hours. The page has to come back by itself once the real files are there.
import { createServer } from "node:http";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright";

const root = join(import.meta.dirname, "..", "dist");
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const index = readFileSync(join(root, "index.html"));
const entry = /src="(\/assets\/[^"]+\.js)"/.exec(String(index))[1];
const lazy = readdirSync(join(root, "assets")).filter((f) => /^(ChildSafety|Terms)-.*\.js$/.test(f)).map((f) => `/assets/${f}`);
let wrong = new Set();
const server = createServer((req, res) => {
  const path = req.url.split("?")[0];
  const file = join(root, path);
  if (wrong.has(path) || path === "/" || !existsSync(file) || !extname(path)) {
    res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": path.startsWith("/assets/") ? "public, max-age=14400" : "no-cache" });
    return res.end(index);
  }
  res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "cache-control": path === "/sw.js" ? "no-cache" : "public, max-age=14400" });
  res.end(readFileSync(file));
}).listen(0);
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch();
let failed = 0;
for (const [name, files] of [["a lazy screen's file", lazy], ["the first file", [entry]]]) {
  const page = await (await browser.newContext()).newPage();
  wrong = new Set(files);
  setTimeout(() => (wrong = new Set()), 8000);
  // While it waits, the page may only say that ONUS updated, never that something broke.
  let snag = false;
  await page.exposeFunction("sawSnag", () => (snag = true));
  await page.addInitScript(() => new MutationObserver(() => { if (document.body?.innerText.includes("hit a snag")) window.sawSnag(); }).observe(document, { childList: true, subtree: true }));
  const t = Date.now();
  await page.goto(`${base}/terms`);
  const ok = await page.getByText("Be decent").first().waitFor({ timeout: 45000 }).then(() => true, () => false);
  console.log(`${ok && files.length ? "ok  " : "FAIL"} ${name} was wrong for 8 s: ${ok ? `the page came back after ${((Date.now() - t) / 1000).toFixed(1)} s` : "still stuck"}`);
  if (snag) console.log(`FAIL ${name}: the page said it hit a snag`);
  if (!ok || !files.length || snag) failed++;
}
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
