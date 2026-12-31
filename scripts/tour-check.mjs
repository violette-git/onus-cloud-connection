// The tour for new members in Chrome, with demo data: it opens for a new account, every stop lights something up, the card
// never covers it, and it does not open again. Nothing live is read or changed.
//   npm run build && node scripts/tour-check.mjs out      (KIND=app for the phone app, ONLY=phone,computer for some sizes)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const { chromium } = await import("playwright");
const { STORAGE_KEY, SUPABASE, fakeSession, mockRest } = await import("./mock-data.mjs");
const OUT = process.argv[2] ?? "out", APP = process.env.KIND === "app", PORT = process.env.PORT ?? "4173", BASE = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });
const up = () => fetch(BASE).then((r) => r.ok, () => false);
const server = (await up()) ? null : spawn("npx", ["vite", "preview", "--host", "localhost", "--port", PORT, "--strictPort"], { stdio: "ignore", detached: true });
for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
const lines = [];
let bad = 0;
const want = (what, ok, more = "") => {
  if (!ok) bad++;
  lines.push(`${ok ? "ok " : "BAD"} ${what}${more && !ok ? `: ${more}` : ""}`);
};
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME, args: (process.env.CHROME_ARGS ?? "").split(" ").filter(Boolean) } : {});
const only = process.env.ONLY?.split(",");
const SIZES = [
  ["phone-small", 323, 792, "listen"],
  ["phone", 390, 844, "listen"],
  ["phone-make", 390, 844, "make"],
  ["flip-outside", 360, 374, "make"],
  ["fold-open", 690, 829, "listen", "flat-vertical"],
  ["fold-make", 829, 690, "make", "flat-vertical"],
  ["phone-turned", 844, 390, "listen"],
  ["computer", 1366, 860, "listen"],
  ["computer-make", 1366, 860, "make"],
].filter((s) => !only || only.includes(s[0]));

for (const [name, w, h, who, fold] of SIZES) {
  const session = fakeSession();
  session.user.created_at = new Date(Date.now() - 60_000).toISOString();
  let meta = {};
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 1200 ? 1 : 1.5, isMobile: w < 1200, hasTouch: w < 1200, reducedMotion: "reduce" });
  await ctx.addInitScript(([k, v, app]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); if (app) sessionStorage.setItem("onus:app-look", "1"); }, [STORAGE_KEY, JSON.stringify(session), APP]);
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    if (new URL(req.url()).pathname === "/auth/v1/user" && req.method() === "PUT") {
      meta = { ...meta, ...JSON.parse(req.postData()).data };
      return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "content-type": "application/json" }, body: JSON.stringify({ ...session.user, user_metadata: meta }) });
    }
    const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", session.user, req.postData() ?? null);
    return route.fulfill({ status: res.status, headers: res.headers, body: res.body ?? undefined });
  });
  await ctx.route("**/radio/status", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ on: true, uploads: true }) }));
  await ctx.route("https://radio.onus.social/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await ctx.route(/suno\.com|suno\.ai|youtube|tiktok|vimeo/, (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<body>player</body>" }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => want(`${name}: no page errors`, false, String(e).slice(0, 200)));
  const shot = (n) => page.screenshot({ path: `${OUT}/${name}-${n}.png` });
  try {
    await page.goto(`${BASE}/${fold ? `?fold=${fold}` : ""}`);
    const poster = page.locator(".tr-poster");
    await poster.waitFor({ timeout: 20000 });
    await page.waitForTimeout(500);
    await shot("0-welcome");
    want(`${name}: the welcome fits the width`, await poster.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.getByRole("button", { name: who === "make" ? /Share my songs/ : /^Listen/ }).click();
    const total = await page.locator(".tr-card .tr-dial button").count();
    want(`${name}: a handful of stops, the challenge one of them`, total > 2 && total <= 7 && (await page.locator(".tr-card .tr-dial").textContent()).includes("Challenge"), String(total));
    for (let i = 1; i <= total; i++) {
      await page.waitForFunction(() => { const r = document.querySelector(".tr-ring"); return r && !r.hidden; }, null, { timeout: 9000 }).catch(() => undefined);
      await page.waitForTimeout(700);
      await page.waitForFunction(() => !document.querySelector(".tr-ring").hidden, null, { timeout: 5000 }).catch(() => undefined);
      const see = await page.evaluate(() => {
        const box = (q) => { const el = document.querySelector(q); if (!el || el.hidden) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
        return { ring: box(".tr-ring"), card: box(".tr-card"), w: innerWidth, h: innerHeight, title: document.querySelector("#tour-h").textContent };
      });
      const [a, b] = [see.ring, see.card];
      want(`${name}: stop ${i} (${see.title}) lights something up`, Boolean(a), JSON.stringify(see));
      want(`${name}: stop ${i} card is on screen`, b[0] >= 0 && b[1] >= 0 && b[2] <= see.w && b[3] <= see.h, JSON.stringify(see));
      if (a) want(`${name}: stop ${i} card is not on the light`, b[0] >= a[2] - 1 || b[2] <= a[0] + 1 || b[1] >= a[3] - 1 || b[3] <= a[1] + 1, JSON.stringify(see));
      await shot(`${i}-stop`);
      if (i === 1) {
        // The real button, through the light.
        await page.locator('[data-tour="play"]:visible').click({ timeout: 5000 });
        const live = await page.getByRole("heading", { name: "You're live" }).waitFor({ timeout: 4000 }).then(() => true, () => false);
        want(`${name}: pressing the lit play button starts the radio`, live);
        await shot("1b-live");
      }
      await page.locator(".tr-next").click();
    }
    await page.locator('.tr-poster[data-ink="flare"]').waitFor({ timeout: 4000 });
    await page.waitForTimeout(400);
    await shot("9-end");
    want(`${name}: the account knows`, Boolean(meta.onus_tour), JSON.stringify(meta));
    const door = page.locator(".tr-doors button").first();
    await door.click();
    await page.waitForTimeout(600);
    want(`${name}: the first door opens its page`, page.url().includes(who === "make" ? "/songs/new" : "/explore"), page.url());
    await page.goto(`${BASE}/`);
    await page.waitForTimeout(1500);
    want(`${name}: it does not open again`, (await poster.count()) === 0);
    await page.goto(`${BASE}/help`);
    await page.getByRole("button", { name: "Show me around" }).click();
    await poster.waitFor({ timeout: 4000 });
    want(`${name}: Help starts it again`, true);
    await page.getByRole("button", { name: /^Listen/ }).click();
    await page.waitForTimeout(500);
    await page.waitForTimeout(500);
    await page.goBack();
    await page.locator(".tr-walk").waitFor({ state: "detached", timeout: 5000 }).catch(() => undefined);
    want(`${name}: the back button closes it`, (await page.locator(".tr-walk").count()) === 0);
  } catch (e) {
    want(`${name}: got to the end`, false, String(e).slice(0, 400));
    await shot("stuck").catch(() => undefined);
  }
  await ctx.close();
}
await browser.close();
if (server) process.kill(-server.pid);
writeFileSync(`${OUT}/report.md`, `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
process.exit(bad ? 1 : 0);
