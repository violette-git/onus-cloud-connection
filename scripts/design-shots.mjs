// Design review screenshots: a short fixed set of pages, so art direction passes can be compared before and after.
//
//   npm run build && node scripts/design-shots.mjs <out-dir>
//
// Uses the same clearly fake demo data as screenshots.mjs --mock. "empty" shots answer every table with no rows,
// to show empty states. "simple" and "large" shots turn on the Display settings.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { STORAGE_KEY, SUPABASE, fakeSession, mockRest, uuid, P2 } from "./mock-data.mjs";

const OUT = process.argv[2] ?? "/mnt/project-files/onus/screenshots/design/latest";
const PORT = Number(process.env.PORT ?? 4173);
const BASE = `http://localhost:${PORT}`;

const desktop = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 };
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const narrow = { viewport: { width: 500, height: 900 }, deviceScaleFactor: 1 };

// Profile extras: pick the custom color, then type a dark one (keyboard only, so focus rings show).
const customDark = async (page) => {
  await page.getByRole("radio", { name: "Custom" }).focus();
  await page.keyboard.press("Enter");
  const hex = page.getByLabel("Hex code");
  await hex.fill("#2b4a8c");
  await hex.focus();
};

// [name, path, size, options]
const SHOTS = [
  ["landing", "/", desktop, { signedOut: true }],
  ["landing-phone", "/", phone, { signedOut: true }],
  ["landing-empty", "/", desktop, { signedOut: true, empty: true }],
  ["explore", "/explore", desktop, {}],
  ["song", `/songs/${uuid(702)}`, desktop, {}],
  ["song-phone", `/songs/${uuid(702)}`, phone, {}],
  ["requests", "/requests", desktop, {}],
  ["request-chip-in", `/requests/${uuid(101)}`, desktop, {}],
  ["make", "/make", desktop, {}],
  ["play", "/play", desktop, {}],
  ["vault", "/vault", desktop, {}],
  ["profile", `/u/${P2.handle}`, desktop, {}],
  ["explore-empty", "/explore", desktop, { empty: true }],
  ["requests-empty", "/requests", desktop, { empty: true }],
  ["vault-empty-phone", "/vault", phone, { empty: true }],
  ["song-new-form", "/songs/new?tool=suno", desktop, {}],
  ["landing-simple", "/", desktop, { signedOut: true, prefs: { simple: true } }],
  ["landing-large-phone", "/", phone, { signedOut: true, prefs: { largeText: true } }],
  ["explore-simple-large", "/explore", desktop, { prefs: { simple: true, largeText: true } }],
  /* profile extras (ONLY=^px-) */
  ["px-profile-featured-own", `/u/demo_you`, desktop, {}],
  ["px-profile-featured-custom-color", `/u/${P2.handle}`, desktop, {}],
  ["px-profile-featured-500", `/u/${P2.handle}`, narrow, {}],
  ["px-profile-featured-phone", `/u/demo_you`, phone, {}],
  ["px-profile-collaborators", `/u/demo_you?tab=collaborators`, desktop, {}],
  ["px-profile-collaborators-other-500", `/u/${P2.handle}?tab=collaborators`, narrow, {}],
  ["px-profile-collaborators-empty", `/u/demo_newcomer?tab=collaborators`, desktop, {}],
  ["px-profile-collaborators-empty-own", `/u/demo_you?tab=collaborators`, desktop, { empty: true }],
  ["px-settings-featured", "/settings", desktop, { selector: "#featured" }],
  [
    "px-settings-featured-moved-keyboard",
    "/settings",
    narrow,
    {
      selector: "#featured",
      act: async (page) => {
        await page.getByRole("button", { name: "Move Demo video: visualizer up" }).focus();
        await page.keyboard.press("Enter");
      },
    },
  ],
  ["px-settings-color-presets", "/settings", desktop, { selector: "section:has(> div > h2:text('Look and links'))" }],
  ["px-settings-color-custom-dark", "/settings", desktop, { selector: "section:has(> div > h2:text('Look and links'))", act: customDark }],
  [
    "px-settings-color-custom-fixed",
    "/settings",
    narrow,
    {
      selector: "section:has(> div > h2:text('Look and links'))",
      act: async (page) => {
        await customDark(page);
        await page.getByRole("button", { name: "Use the nearest readable shade" }).click();
      },
    },
  ],
  ["px-explore-open-collabs", "/explore?tab=musicians&open=collabs", desktop, {}],
  ["px-collabs-board", "/collabs", narrow, {}],
];

async function serverUp() {
  try {
    return (await fetch(BASE)).ok;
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
  const browser = await chromium.launch();
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  try {
    for (const [name, path, size, opts] of SHOTS) {
      if (only && !only.test(name)) continue;
      const context = await browser.newContext({ ...size, colorScheme: "dark", reducedMotion: "reduce" });
      const session = fakeSession();
      await context.addInitScript(
        ([key, value, prefs]) => {
          if (value) window.localStorage.setItem(key, value);
          if (prefs) window.localStorage.setItem("onus:display", prefs);
        },
        [STORAGE_KEY, opts.signedOut ? null : JSON.stringify(session), opts.prefs ? JSON.stringify(opts.prefs) : null],
      );
      await context.route(`${SUPABASE}/**`, async (route) => {
        const req = route.request();
        const url = new URL(req.url());
        if (opts.empty && url.pathname.startsWith("/rest/v1/") && !url.pathname.startsWith("/rest/v1/rpc/") && !url.pathname.endsWith("/profiles")) {
          const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
          return route.fulfill({
            status: 200,
            headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-type": "application/json", "content-range": "*/0" },
            body: single ? "null" : "[]",
          });
        }
        const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", opts.signedOut ? null : session.user, req.postData() ?? null);
        return route.fulfill({ status: res.status, headers: res.headers, body: res.body ?? undefined });
      });
      const stub = (label, height) => (route) =>
        route.fulfill({
          status: 200,
          contentType: "text/html",
          body: `<body style="margin:0;height:${height};display:flex;align-items:center;justify-content:center;background:#1B1A15;color:#B3AB99;font:14px system-ui">${label} (mocked in screenshots)</body>`,
        });
      await context.route("https://suno.com/embed/**", stub("Suno player loads here", "240px"));
      await context.route("https://www.youtube-nocookie.com/embed/**", stub("YouTube player loads here", "100vh"));
      const page = await context.newPage();
      const problems = [];
      page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
      await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 20000 }).catch(() => problems.push("still loading"));
      await page.evaluate(() => document.fonts.ready);
      if (opts.act) {
        await opts.act(page);
        await page.waitForTimeout(300);
      }
      await page.waitForTimeout(500);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (overflow > 0) problems.push(`horizontal overflow ${overflow}px`);
      if (opts.selector) await page.locator(opts.selector).first().screenshot({ path: join(OUT, `${name}.png`) });
      else await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });
      console.log(`${problems.length ? "!!" : "ok"} ${name} ${problems.join(" | ")}`);
      await context.close();
    }
  } finally {
    await browser.close();
    preview?.kill();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
