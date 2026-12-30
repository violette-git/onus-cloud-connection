// "What I use ONUS for" in Chrome, with demo data: switch things off, see them leave every menu, open one from a link, bring it back.
// Nothing live is read or changed.   npm run build && node scripts/my-onus-check.mjs out      (KIND=app for the phone app)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = await import("playwright");
const { STORAGE_KEY, SUPABASE, fakeSession, mockRest } = await import("./mock-data.mjs");
const OUT = process.argv[2] ?? "out", APP = process.env.KIND === "app", BASE = "http://localhost:4173";
mkdirSync(OUT, { recursive: true });
const up = () => fetch(BASE).then((r) => r.ok, () => false);
const server = (await up()) ? null : spawn("npx", ["vite", "preview", "--host", "localhost", "--port", "4173", "--strictPort"], { stdio: "ignore", detached: true });
for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
const lines = [];
let bad = 0;
const want = (what, ok, more = "") => {
  if (!ok) bad++;
  lines.push(`${ok ? "ok " : "BAD"} ${what}${more && !ok ? `: ${more}` : ""}`);
};
const browser = await chromium.launch();
const SIZES = [["phone-small", 323, 792], ["phone", 390, 844], ["flip-outside", 360, 374], ["fold-open", 690, 829], ["computer", 1366, 860]];

for (const [name, w, h] of SIZES) {
  let off = null; // what the account holds
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, isMobile: w < 700, hasTouch: w < 1200, reducedMotion: "reduce" });
  await ctx.addInitScript(([k, v, app]) => { window.localStorage.setItem(k, v); if (app) window.sessionStorage.setItem("onus:app-look", "1"); }, [STORAGE_KEY, JSON.stringify(fakeSession()), APP]);
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", fakeSession().user, req.postData() ?? null);
    if (new URL(req.url()).pathname.endsWith("/rest/v1/my_onus") && req.method() !== "OPTIONS") {
      if (req.method() === "POST") off = JSON.parse(req.postData()).off;
      return route.fulfill({ status: 200, headers: { ...res.headers, "content-type": "application/json" }, body: JSON.stringify(off ? [{ off }] : []) });
    }
    return route.fulfill({ status: res.status, headers: res.headers, body: res.body ?? undefined });
  });
  await ctx.route("https://radio.onus.social/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await ctx.route(/suno\.com|suno\.ai|youtube|tiktok|vimeo/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<body>player</body>" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => want(`${name}: no page errors`, false, String(e).slice(0, 200)));
  const links = (to) => page.locator(`a[href="${to}"], a[href^="${to}/"], a[href^="${to}?"], a[href^="${to}#"]`).count();
  const fits = async (what) => want(`${name}: ${what} fits the width`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  const PLACES = APP ? ["/", "/explore", "/community", "/library", "/you", "/play", "/make"] : ["/", "/explore", "/play", "/make", "/radio"];
  const go = async (path) => {
    await page.goto(`${BASE}${path}`);
    await page.locator("#main").waitFor({ timeout: 20000 });
    await page.waitForLoadState("networkidle").catch(() => undefined);
  };
  try {
    const before = {};
    for (const p of PLACES) { await go(p); before[p] = [await links("/collabs"), await links("/lineups"), await links("/chat")]; }
    want(`${name}: everything shows to begin with`, Object.values(before).some((b) => b[0]) && Object.values(before).some((b) => b[1]), JSON.stringify(before));

    await go(APP ? "/you" : "/settings");
    await page.getByRole("link", { name: /What I use ONUS for|Choose what shows/ }).first().click();
    await page.getByRole("heading", { name: "What I use ONUS for", level: 1 }).waitFor();
    await fits("the switches");
    want(`${name}: 25 switches, all on`, (await page.locator("main [role=switch][aria-checked=true]").count()) === 25, String(await page.locator("main [role=switch][aria-checked=true]").count()));
    for (const s of ["Collabs", "Take Lineups", "Chat rooms"]) await page.getByRole("switch", { name: s, exact: true }).click();
    await page.waitForTimeout(400);
    want(`${name}: the account holds the choice`, JSON.stringify(off) === '["collabs","lineups","chat"]', JSON.stringify(off));
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/switches-${name}.png`, fullPage: name === "phone" || name === "computer" });

    for (const p of PLACES) {
      await go(p);
      const left = [await links("/collabs"), await links("/lineups"), await links("/chat")];
      want(`${name}: none of the three on ${p}`, left.every((n) => n === 0), left.join());
      if (p === "/community" || p === "/play" || p === "/") await page.screenshot({ path: `${OUT}/after${p === "/" ? "-home" : p.replace("/", "-")}-${name}.png` });
    }
    want(`${name}: the rest is still there`, (await links(APP ? "/recipes" : "/")) > 0 || APP);
    if (!APP && w < 1280) {
      await go("/");
      await page.getByRole("button", { name: /menu/i }).first().click();
      await page.waitForTimeout(300);
      want(`${name}: gone from the menu, the forum stays`, (await links("/collabs")) === 0 && (await page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Forum", exact: true }).count()) === 1);
      await page.screenshot({ path: `${OUT}/menu-${name}.png` });
    }

    await go("/collabs");
    await page.getByText("You switched off Collabs").waitFor({ timeout: 8000 });
    await fits("a page that is off");
    await page.screenshot({ path: `${OUT}/opened-from-a-link-${name}.png` });
    await page.getByRole("button", { name: "Show it again" }).click();
    await page.getByText("You switched off Collabs").waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    want(`${name}: one press brings it back`, JSON.stringify(off) === '["lineups","chat"]', JSON.stringify(off));
    await go("/settings/my-onus");
    await page.getByRole("button", { name: "Show everything" }).click();
    await page.waitForTimeout(400);
    want(`${name}: show everything`, JSON.stringify(off) === "[]" && (await page.locator("main [role=switch][aria-checked=true]").count()) === 25, JSON.stringify(off));
  } catch (e) {
    want(`${name}: got to the end`, false, String(e).slice(0, 400));
    await page.screenshot({ path: `${OUT}/stuck-${name}.png` }).catch(() => undefined);
  }
  await ctx.close();
}
await browser.close();
if (server) process.kill(-server.pid);
writeFileSync(`${OUT}/report.md`, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
process.exit(bad ? 1 : 0);
