// The paid spot in Chrome, with demo data: off means nothing anywhere; on, it stands in its few places and leaves when music plays or the X is pressed.
// Nothing live is read or changed.   npm run build && node scripts/paid-spot-check.mjs out      (KIND=app for the phone app)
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
const want = (what, ok, more = "") => { if (!ok) bad++; lines.push(`${ok ? "ok " : "BAD"} ${what}${more && !ok ? `: ${more}` : ""}`); };
const browser = await chromium.launch();
// A made-up sponsor with a drawn picture.
const draw = await browser.newPage();
const picture = await draw.evaluate(() => {
  const c = document.createElement("canvas"); c.width = c.height = 160; const x = c.getContext("2d");
  x.fillStyle = "#ff8a3d"; x.fillRect(0, 0, 160, 160); x.fillStyle = "#0e0d0b";
  for (let i = 0; i < 6; i++) x.fillRect(28 + i * 20, 0, 4, 160);
  for (let i = 0; i < 3; i++) x.fillRect(0, 34 + i * 46, 160, 7);
  x.beginPath(); x.arc(78, 80, 15, 0, 7); x.fill();
  return c.toDataURL("image/jpeg", 0.9);
});
await draw.close();
const SPOT = { id: "5d6f0c1e-0000-4000-8000-000000000001", kind: "ad", name: "Cedar Row Guitar Repair", line: "Setups and fret work in Birmingham.", link_text: "See prices", url: "https://example.com/prices", picture };
const SIZES = [["phone", 390, 844], ["phone-small", 323, 792], ["fold-open", 690, 829], ["computer", 1366, 900]];
const YES = APP ? ["/community"] : ["/", "/explore", "/forum"];
const NO = APP ? ["/", "/explore", "/library", "/you", "/radio", "/chat"] : ["/radio", "/community", "/library", "/you", "/chat", "/collabs", "/songs/new", "/settings"];

await Promise.all(SIZES.map(async ([name, w, h]) => {
  let on = false, webOnly = false, asked = 0;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, isMobile: w < 700, hasTouch: w < 1200, reducedMotion: "reduce" });
  await ctx.addInitScript(([k, v, app]) => { window.localStorage.setItem(k, v); if (app) window.sessionStorage.setItem("onus:app-look", "1"); }, [STORAGE_KEY, JSON.stringify(fakeSession()), APP]);
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", fakeSession().user, req.postData() ?? null);
    const say = (v) => route.fulfill({ status: 200, headers: { ...res.headers, "content-type": "application/json" }, body: JSON.stringify(v) });
    if (req.method() !== "OPTIONS") {
      if (path.endsWith("/rpc/paid_spot_now")) { asked++; return say(on || webOnly ? SPOT : null); }
      if (path.endsWith("/rpc/admin_paid_spots")) return say({ today: "2027-01-12", spots: [{ ...SPOT, id: "2", name: "Sample coffee bar", starts_on: "2027-02-01", ends_on: "2027-02-28" }, { ...SPOT, starts_on: "2027-01-01", ends_on: "2027-01-31" }] });
      if (path.endsWith("/feature_flags")) return say([{ key: "discord_link", enabled: true, label: "Discord link", description: "", updated_at: null, updated_by: null }, { key: "paid_spot", enabled: on || webOnly, label: "Paid spot", description: "", updated_at: null, updated_by: null }, { key: "paid_spot_app", enabled: on, label: "Paid spot in the app", description: "", updated_at: null, updated_by: null }]);
    }
    return route.fulfill({ status: res.status, headers: res.headers, body: res.body ?? undefined });
  });
  await ctx.route("https://radio.onus.social/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await ctx.route(/suno\.com|suno\.ai|youtube|tiktok|vimeo/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<body>player</body>" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => want(`${name}: no page errors`, false, String(e).slice(0, 200)));
  const card = page.locator(".spot:visible");
  const go = async (path) => {
    const root = path.startsWith("/admin") ? "h1" : "#main"; // the console has a frame of its own
    await page.goto(`${BASE}${path}`);
    await page.locator(root).first().waitFor({ timeout: 20000 });
    await page.waitForLoadState("networkidle", { timeout: 2500 }).catch(() => undefined);
    await page.waitForTimeout(250);
  };
  const shot = (what, full = false) => page.screenshot({ path: `${OUT}/${what}-${name}.png`, fullPage: full });
  try {
    for (const p of [...YES, ...NO]) { await go(p); want(`${name}: off, nothing on ${p}`, (await page.locator(".spot").count()) === 0); }
    want(`${name}: off, the site never even asks`, asked === 0, String(asked));
    await go("/privacy");
    want(`${name}: off, the privacy page says no ads`, (await page.getByText("we do not run ads").count()) === 1 && (await page.getByText("No money changes hands, ever").count()) === (APP ? 0 : 1));

    if (APP) {
      webOnly = true;
      await go("/community");
      want(`${name}: on for the website only, nothing in the app`, (await page.locator(".spot").count()) === 0);
      webOnly = false;
    }
    on = true;
    for (const p of YES) {
      await go(p);
      want(`${name}: on, one card on ${p}`, (await card.count()) === 1, String(await card.count()));
      await card.first().scrollIntoViewIfNeeded();
      want(`${name}: ${p} fits the width`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
      await shot(`on${p === "/" ? "-home" : p.replace("/", "-")}`);
    }
    want(`${name}: it says Paid ad and marks the link as sponsored`, (await card.getByText("Paid ad", { exact: true }).count()) === 1 && /sponsored/.test((await card.locator("a").getAttribute("rel")) ?? ""));
    const song = await (await go("/explore"), page.locator('#main a[href^="/songs/"]:not([href="/songs/new"])').first().getAttribute("href").catch(() => null));
    for (const p of [...NO, ...(song ? [song] : [])]) { await go(p); want(`${name}: on, never on ${p}`, (await page.locator(".spot").count()) === 0); }
    await go("/privacy");
    want(`${name}: on, the privacy page tells it`, (await page.getByText("one small card from a sponsor").count()) === 1 && (await page.getByText("do not run ads").count()) === 0);
    await page.getByText("one small card from a sponsor").scrollIntoViewIfNeeded();
    await shot("privacy-on");

    await go(APP ? "/explore" : "/forum");
    if (!APP) {
      await go("/");
      const play = page.locator("#main").getByRole("button", { name: /^play.*night bus home/i }).locator("visible=true").first();
      want(`${name}: there is a song to play`, (await play.count()) === 1);
      if (await play.count()) {
        await play.click();
        await page.waitForTimeout(500);
        want(`${name}: music on, the card leaves`, (await page.locator('iframe[src*="suno"]').count()) === 1 && (await page.locator(".spot").count()) === 0);
        await shot("playing");
      }
    }
    await go(YES.at(-1));
    await page.getByRole("button", { name: "Hide this for 30 days" }).first().click();
    want(`${name}: the X takes it away`, (await page.locator(".spot").count()) === 0);
    await go(YES[0]);
    want(`${name}: it stays away after a reload`, (await page.locator(".spot").count()) === 0);

    if (name !== "phone-small") {
      await go("/admin/paid-spot");
      await page.getByRole("heading", { name: "Paid spot", level: 1 }).waitFor({ timeout: 15000 });
      await page.waitForTimeout(400);
      await page.getByRole("button", { name: "Change" }).last().click();
      await page.waitForTimeout(300);
      want(`${name}: the owner's page holds the sponsor`, (await page.getByLabel("Name", { exact: true }).inputValue()) === SPOT.name);
      want(`${name}: the owner's page fits`, (await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
      await shot("admin", true);
    }
  } catch (e) {
    want(`${name}: got to the end`, false, String(e).slice(0, 400));
    await shot("stuck").catch(() => undefined);
  }
  await ctx.close();
}));
await browser.close();
if (server) process.kill(-server.pid);
lines.sort();
writeFileSync(`${OUT}/report.md`, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
process.exit(bad ? 1 : 0);
