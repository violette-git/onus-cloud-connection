// Screenshot every route at desktop (1280x800) and phone (390x844) sizes.
//
//   npm run build && node scripts/screenshots.mjs            -> real network (errors and empty states when Supabase is unreachable)
//   npm run build && node scripts/screenshots.mjs --mock     -> Supabase answered with clearly fake demo data and a fake signed-in user
//   SIGNED_OUT=1 ONLY=landing,auth-signup node scripts/screenshots.mjs --mock -> the same demo data, signed out (home page and sign-up)
//
// Output: OUT_DIR (default /mnt/project-files/onus/screenshots/local or .../local-mocked) plus console-report.json.
// The demo data lives only in scripts/mock-data.mjs. The app itself never shows fake data.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { LIVE_ROUTES, MOCK_ROUTES, STORAGE_KEY, SUPABASE, fakeSession, mockRest } from "./mock-data.mjs";
import { adminStreamNowRaw } from "./mock-admin.mjs";

const MOCK = process.argv.includes("--mock");
// SIGNED_OUT=1 with --mock: demo data but no signed-in user, over the signed-out route list (landing, auth-signup ...).
const SIGNED_OUT = process.env.SIGNED_OUT === "1";
const PORT = Number(process.env.PORT ?? 4173);
const BASE = `http://localhost:${PORT}`;
const OUT = process.env.OUT_DIR ?? `/mnt/project-files/onus/screenshots/${MOCK ? "local-mocked" : "local"}`;

async function installMocks(context) {
  if (!SIGNED_OUT) await context.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify(fakeSession())]);
  await context.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", fakeSession().user, req.postData() ?? null);
    return route.fulfill({ status: res.status, headers: res.headers, body: res.body ?? undefined });
  });
  // Stand-ins for the Suno and YouTube players in screenshots, clearly labeled.
  const stub = (label, height) => (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<body style="margin:0;height:${height};display:flex;align-items:center;justify-content:center;background:#16141d;color:#8d8a97;font:14px system-ui">${label} (mocked in screenshots)</body>`,
    });
  // The transmitter is on in mock mode (the Pages worker is not running here), and the live stream is off.
  await context.route("**/radio/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ on: true, uploads: true }) }));
  // The admin pages (/admin/*, routes from scripts/mock-admin.mjs via MOCK_ROUTES) get a demo Tape Deck /now instead.
  await context.route("https://radio.onus.social/**", (route) => {
    const onAdmin = /\/admin(\/|$|\?)/.test(new URL(route.request().frame().url()).pathname);
    if (onAdmin && route.request().url().endsWith("/now")) return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(adminStreamNowRaw()) });
    return route.fulfill({ status: 503, contentType: "application/json", body: "{}" });
  });
  await context.route("https://suno.com/embed/**", stub("Suno player loads here", "240px"));
  await context.route("https://www.youtube-nocookie.com/embed/**", stub("YouTube player loads here", "100vh"));
  await context.route("https://www.tiktok.com/player/**", stub("TikTok player loads here", "100vh"));
  await context.route("https://player.vimeo.com/video/**", stub("Vimeo player loads here", "100vh"));
}

/* ---------------- routes ---------------- */
// ONLY=radio,radio-channel-heavy keeps just those slugs (duplicates by path are dropped).
// The admin console routes (admin-overview ... admin-audit) come in through MOCK_ROUTES and LIVE_ROUTES
// (scripts/mock-admin.mjs); ONLY=admin-overview,admin-analytics shoots just those.
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const ROUTES = (MOCK && !SIGNED_OUT ? MOCK_ROUTES : LIVE_ROUTES).map(([slug, path]) => [slug, path]).filter(([slug]) => !ONLY || ONLY.includes(slug));

const SIZES = [
  { name: "desktop", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false },
  { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

/* ---------------- run ---------------- */
async function serverUp() {
  try {
    const r = await fetch(BASE);
    return r.ok;
  } catch {
    return false;
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  let preview = null;
  if (!(await serverUp())) {
    preview = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
    for (let i = 0; i < 60 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 500));
  }

  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  // CHROMIUM_PATH: a Chromium already on this machine, when Playwright's own download is not available.
  const exe = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ["--no-sandbox", "--no-zygote", "--headless=new"] } : {};
  const browser = await chromium.launch({ ...exe, ...(proxy ? { proxy: { server: proxy, bypass: "localhost,127.0.0.1" } } : {}) });
  const report = [];
  try {
    for (const size of SIZES) {
      const { name, ...ctxOpts } = size;
      const context = await browser.newContext({ ...ctxOpts, colorScheme: "dark", ...(process.env.TZ_ID ? { timezoneId: process.env.TZ_ID } : {}) });
      if (MOCK) await installMocks(context);
      for (const [slug, path] of ROUTES) {
        const page = await context.newPage();
        const problems = [];
        page.on("console", (msg) => {
          if (msg.type() !== "error") return;
          const text = msg.text();
          // Browser-level network failures (Supabase unreachable offline) are expected and handled in the UI.
          if (/Failed to load resource|net::ERR_/i.test(text)) return;
          problems.push(text);
        });
        page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
        await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
        // Wait for loading skeletons to settle into content, empty or error states.
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 25000 }).catch(() => problems.push("still loading after 25s"));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        if (process.env.CLICK) {
          await page.getByRole("button", { name: process.env.CLICK, exact: true }).first().click();
          await page.waitForTimeout(500);
        }
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 0) problems.push(`horizontal overflow of ${overflow}px`);
        const file = join(OUT, `${slug}-${name}.png`);
        await page.screenshot({ path: file, fullPage: true });
        report.push({ route: path, size: name, file, finalUrl: page.url().replace(BASE, ""), problems });
        console.log(`${problems.length ? "!!" : "ok"} ${name.padEnd(7)} ${path}${problems.length ? `  ${problems.join(" | ")}` : ""}`);
        await page.close();
      }
      if (name === "mobile" && !ONLY) {
        const page = await context.newPage();
        await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: /^Menu/ }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(OUT, "menu-drawer-mobile.png") });
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
    preview?.kill();
  }
  writeFileSync(join(OUT, "console-report.json"), JSON.stringify(report, null, 2));
  const bad = report.filter((r) => r.problems.length);
  console.log(`\n${report.length} screenshots in ${OUT}. ${bad.length} with problems.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
