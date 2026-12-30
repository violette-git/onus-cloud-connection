// Looks at the top 20 on Home and the top 100 on Explore in Chrome, on phones, folds and a computer, with demo data,
// and checks what the site sends for trending. Nothing live is read or changed.
//   npm run build && node scripts/trending-check.mjs out
// LONG_CHART=1 gives every demo song a rank; without it five rank and the rest fill the list.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
process.env.MANY_SONGS ??= "120";
const { chromium } = await import("playwright");
const { STORAGE_KEY, SUPABASE, fakeSession, mockRest, uuid } = await import("./mock-data.mjs");

const OUT = `${process.argv[2] ?? "out"}/${process.env.LONG_CHART === "1" ? "full" : "today"}`;
const BASE = "http://localhost:4173";
mkdirSync(OUT, { recursive: true });
const SIZES = [
  ["phone-small", 323, 792], ["flip-outside", 360, 374], ["fold-closed", 474, 678], ["phone", 390, 844], ["flip", 412, 1004], ["fold-open", 690, 829], ["fold-wide", 884, 1104], ["fold-turned", 1104, 790], ["computer", 1366, 860],
];
const up = () => fetch(BASE).then((r) => r.ok, () => false);
const server = (await up()) ? null : spawn("npx", ["vite", "preview", "--host", "localhost", "--port", "4173", "--strictPort"], { stdio: "ignore", detached: true });
for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));

const lines = [];
let bad = 0;
const want = (what, ok, more = "") => {
  if (!ok) bad++;
  lines.push(`${ok ? "ok " : "BAD"} ${what}${more ? `: ${more}` : ""}`);
};

const browser = await chromium.launch();
async function open(width, height) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5, isMobile: width < 700, hasTouch: width < 1200, reducedMotion: "reduce" });
  await ctx.addInitScript(([k, v]) => window.localStorage.setItem(k, v), [STORAGE_KEY, JSON.stringify(fakeSession())]);
  const sent = [];
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    if (req.url().includes("/rpc/note_signal")) sent.push(JSON.parse(req.postData()));
    const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", fakeSession().user, req.postData() ?? null);
    return route.fulfill({ status: res.status, headers: res.headers, body: res.body ?? undefined });
  });
  await ctx.route("https://radio.onus.social/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await ctx.route(/suno\.com|suno\.ai|youtube|tiktok|vimeo/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<body style='background:#222;color:#999'>player</body>" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => want("no page errors", false, String(e).slice(0, 200)));
  return { ctx, page, sent };
}
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// The artist's own page, and a song's page with its tags.
async function numbers(page, name, file) {
  await page.goto(`${BASE}/stats`);
  const h = page.getByRole("heading", { name: "On trending, and why" });
  await h.waitFor({ timeout: 20000 });
  await h.evaluate((e) => e.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(200);
  want(`${name}: Your numbers fits the width`, (await wide(page)) <= 0, String(await wide(page)));
  await page.screenshot({ path: `${OUT}/${file}-${name}.png` });
  await page.goto(`${BASE}/songs/${uuid(703)}`);
  await page.getByText("Split the room").first().waitFor({ timeout: 20000 });
  want(`${name}: the song page fits the width`, (await wide(page)) <= 0, String(await wide(page)));
}

async function site([name, w, h]) {
    const { ctx, page } = await open(w, h);
    await page.goto(`${BASE}/`);
    const box = page.locator(w >= 1024 ? "aside [role=group][aria-label^='Trending songs']" : "section:has(> div h2)").first();
    await box.waitFor({ timeout: 20000 });
    const n = await box.locator("li").count();
    want(`${name}: Home has 20 songs`, n === 20, String(n));
    want(`${name}: Home fits the width`, (await wide(page)) <= 0, String(await wide(page)));
    await page.screenshot({ path: `${OUT}/home-${name}.png` });
    if (w < 1024) {
      await box.locator("li").last().scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await page.screenshot({ path: `${OUT}/home-${name}-end.png` });
    }
    const t0 = Date.now();
    await page.goto(`${BASE}/explore`);
    await page.getByText("How trending works").first().waitFor({ timeout: 20000 });
    const rows = page.locator("ol[aria-label='Top 100'] > li, section:has(h3) ul.space-y-0\\.5 > li");
    await rows.first().waitFor();
    want(`${name}: Explore has 100 songs`, (await rows.count()) === 100, `${await rows.count()}, drawn after ${Date.now() - t0} ms`);
    want(`${name}: Explore fits the width`, (await wide(page)) <= 0, String(await wide(page)));
    await page.screenshot({ path: `${OUT}/explore-${name}.png` });
    const five = rows.nth(6);
    await five.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${OUT}/explore-${name}-more.png` });
    await rows.nth(99).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    want(`${name}: the last row is really drawn`, ((await rows.nth(99).boundingBox())?.height ?? 0) > 50);
    want(`${name}: still fits at the end`, (await wide(page)) <= 0, String(await wide(page)));
    for (const [chart, words] of [["rising", "Rising now"], ["genre&of=beats", "Top on Beats"], ["all_time", "All time"]]) {
      await page.goto(`${BASE}/explore?chart=${chart}`);
      await page.getByRole("heading", { name: words, exact: true }).waitFor({ timeout: 20000 });
      await page.locator("[aria-busy=true]").waitFor({ state: "detached", timeout: 15000 });
      want(`${name}: ${words} fits the width`, (await wide(page)) <= 0, String(await wide(page)));
      await page.screenshot({ path: `${OUT}/chart-${chart.split("&")[0]}-${name}.png` });
    }
    await page.goto(`${BASE}/`);
    const look = page.locator("section", { has: page.getByRole("heading", { name: "Second look", exact: true }) }).last();
    await look.scrollIntoViewIfNeeded();
    want(`${name}: Second look has 12 songs`, (await look.locator("li").count()) === 12);
    await numbers(page, name, "stats");
    await page.screenshot({ path: `${OUT}/second-look-${name}.png` });
    await ctx.close();
}

// The app: the song picker on Listen, the Explore tab and the top 100.
async function app([name, w, h]) {
  const { ctx, page } = await open(w, h);
  await ctx.addInitScript(() => window.sessionStorage.setItem("onus:app-look", "1"));
  const total = async (where) => page.locator("main .oa-rows > li").count().then((n) => [n, where]);
  await page.goto(`${BASE}/`);
  await page.getByRole("button", { name: "Songs", exact: true }).first().click({ timeout: 15000 });
  await page.locator(".oa-pick .oa-rows > li").nth(19).waitFor({ state: "attached", timeout: 20000 });
  want(`${name}: Listen offers 20 songs and 6 for Second look`, (await total())[0] === 26, String((await total())[0]));
  want(`${name}: Listen fits the width`, (await wide(page)) <= 0);
  await page.screenshot({ path: `${OUT}/app-listen-${name}.png` });
  await page.goto(`${BASE}/explore`);
  await page.locator("main .oa-rows > li").first().waitFor({ timeout: 20000 });
  want(`${name}: Explore tab fits the width`, (await wide(page)) <= 0);
  await page.screenshot({ path: `${OUT}/app-explore-${name}.png` });
  await page.goto(`${BASE}/explore?tab=trending`);
  await page.locator("main .oa-rows > li").nth(99).waitFor({ state: "attached", timeout: 20000 });
  want(`${name}: the top 100 has 100 songs`, (await total())[0] === 100, String((await total())[0]));
  await page.screenshot({ path: `${OUT}/app-top100-${name}.png` });
  await page.locator("main .oa-rows > li").nth(8).scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${OUT}/app-top100-${name}-more.png` });
  await page.locator("main .oa-rows > li").nth(99).scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  want(`${name}: the last row is really drawn`, ((await page.locator("main .oa-rows > li").nth(99).boundingBox())?.height ?? 0) > 50);
  want(`${name}: still fits at the end`, (await wide(page)) <= 0);
  await page.screenshot({ path: `${OUT}/app-top100-${name}-end.png` });
  for (const [chart, words] of [["rising", "Rising now"], ["genre&of=beats", "Top on Beats"], ["all_time", "All time"]]) {
    await page.goto(`${BASE}/explore?tab=trending&chart=${chart}`);
    await page.getByRole("heading", { name: words, exact: true }).waitFor({ timeout: 20000 });
    await page.locator("main [aria-busy=true]").first().waitFor({ state: "detached", timeout: 15000 });
    want(`${name}: ${words} fits the width`, (await wide(page)) <= 0, String(await wide(page)));
    await page.screenshot({ path: `${OUT}/app-chart-${chart.split("&")[0]}-${name}.png` });
  }
  await page.goto(`${BASE}/explore`);
  const look = page.getByRole("heading", { name: "Second look", exact: true });
  await look.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${OUT}/app-second-look-${name}.png` });
  await numbers(page, name, "app-stats");
  await ctx.close();
}
const APP = process.env.KIND === "app";
await Promise.all(SIZES.map((size) => (APP ? app(size) : site(size)).catch((e) => want(`${size[0]}: opened`, false, String(e).slice(0, 300)))));

// What the site sends: a play pressed on the chart, one from elsewhere, a shared link.
if (!APP) {
  const { ctx, page, sent } = await open(1366, 860);
  const last = async (kind) => {
    for (let i = 0; i < 30 && !sent.some((s) => s.p_kind === kind); i++) await page.waitForTimeout(100);
    return sent.filter((s) => s.p_kind === kind).pop();
  };
  await page.goto(`${BASE}/explore`);
  const row = page.locator("ol[aria-label='Top 100'] > li").first();
  await row.waitFor();
  await row.getByRole("button", { name: /^Play / }).click();
  let s = await last("play");
  want("a play from the chart says so", s?.p_from_chart === true && Boolean(s?.p_song), JSON.stringify(s));
  sent.length = 0;
  await page.goto(`${BASE}/songs/${uuid(702)}?via=share`);
  s = await last("share");
  want("a shared link counts the visit", s?.p_song === uuid(702), JSON.stringify(s));
  want("and leaves the address clean", !page.url().includes("via="), page.url());
  await page.waitForTimeout(300);
  await page.reload();
  await page.waitForTimeout(1200);
  want("once", sent.filter((x) => x.p_kind === "share").length === 1);
  await page.getByRole("button", { name: /Play/ }).first().click();
  s = await last("play");
  want("a play from the song page is not the chart's", s?.p_from_chart === false, JSON.stringify(s));
  // With usage counts switched off nothing goes out at all.
  sent.length = 0;
  await page.evaluate(() => localStorage.setItem("onus.noTrack", "1"));
  await page.goto(`${BASE}/songs/${uuid(703)}?via=share`);
  await page.waitForTimeout(1500);
  want("usage counts off: nothing is sent", sent.length === 0, JSON.stringify(sent));
  await page.goto(`${BASE}/admin/analytics`);
  await page.locator("section[aria-labelledby=an-trending-h]").waitFor({ timeout: 15000 }).catch(() => undefined);
  await page.locator("section[aria-labelledby=an-trending-h]").screenshot({ path: `${OUT}/admin-votes-left-out.png` }).catch(async (e) => want("the owner's panel shows", false, `${String(e).slice(0, 160)} ${(await page.locator("body").innerText()).replace(/\s+/g, " ").slice(230, 1100)}`));
  await page.goto(`${BASE}/privacy`);
  await page.getByText("Trending has its own count").waitFor();
  await page.goto(`${BASE}/explore`);
  await page.getByText("How trending works").first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/how-trending-works.png` });
  await ctx.close();
}
await browser.close();
if (server) process.kill(-server.pid);
writeFileSync(`${OUT}/report.md`, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
process.exit(bad ? 1 : 0);
