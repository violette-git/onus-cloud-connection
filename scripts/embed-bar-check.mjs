// Plays songs on the built website in real browsers, with real presses: one press starts a song, it plays on
// from page to page, and only one thing sounds at a time. Asks Suno's player only whether it is playing.
//   node scripts/embed-bar-check.mjs <chrome|firefox|phone> <out dir>        (the site is already on port 4173)
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, firefox } from "playwright";
const [kind, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const rows = []; let failed = 0;
const say = (name, ok, more = "") => { rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`); if (!ok) failed++; console.log(ok ? "pass" : "FAIL", name, more); };
const browser = kind === "firefox" ? await firefox.launch() : await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext(kind === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 820 } });
await ctx.addInitScript(() => { try { localStorage.setItem("onus.noTrack", "1"); } catch { /* another site's frame */ } });
const page = await ctx.newPage();
const press = (l) => (kind === "phone" ? l.tap() : l.click());
let n = 0; const picture = (name) => page.screenshot({ path: `${out}/${String(++n).padStart(2, "0")}-${name}.png` });
const suno = async () => {
  const f = page.frames().filter((x) => x.url().startsWith("https://suno.com/embed/")).pop();
  if (!f) return null;
  return f.evaluate(() => { const m = [...document.querySelectorAll("audio")]; const a = m.find((x) => !x.paused) ?? m[0]; window.__mark ??= Math.random(); return { on: !!a && !a.paused && a.readyState > 2, t: a?.currentTime ?? 0, mark: window.__mark }; }).catch(() => null);
};
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await f(); if (v) return { v, ms: Date.now() - t0 }; await page.waitForTimeout(200); } return null; };
let last = null, at = 0;
const starts = async (name, go) => {
  const before = (await suno())?.mark; await go(); const hit = await until(async () => { const s = await suno(); return s?.on && s.t > 0.2 && s.mark !== before && s; });
  say(name, Boolean(hit), hit ? `one press, sound after ${(hit.ms / 1000).toFixed(1)} s` : "no sound 20 s after the press"); if (!hit) { const f = page.frames().filter((x) => x.url().startsWith("https://suno.com/embed/")).pop(); if (f) { await press(f.locator("button").first()).catch(() => {}); await page.waitForTimeout(4000); console.log("a second press, in Suno's box:", JSON.stringify(await suno()), "can play mp3:", await f.evaluate(() => document.createElement("audio").canPlayType("audio/mpeg")).catch(() => "?")); } }
  last = await suno(); at = Date.now(); await picture(name.replace(/\W+/g, "-").toLowerCase());
};
const goesOn = async (name, go) => {
  await go(); await page.waitForTimeout(2000); const s = await suno(), now = Date.now(); const lost = s && last ? (now - at) / 1000 - (s.t - last.t) : NaN;
  say(name, Boolean(s?.on && s.mark === last?.mark && Math.abs(lost) < 2), s ? `${new URL(page.url()).pathname}, at ${s.t.toFixed(1)} s, ${lost.toFixed(1)} s lost` : "no player"); last = s; at = now; await picture(name.replace(/\W+/g, "-").toLowerCase());
};
const bars = () => page.locator('section[aria-label*="player: "] iframe').count();
const link = async (path) => { const a = page.locator(`a[href="${path}"]:visible`).first(); if (kind !== "phone" && (await a.count())) await press(a); else await page.evaluate((p) => { history.pushState({ idx: 1 }, "", p); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); }, path); };

await page.goto("http://localhost:4173/explore?tab=new");
const play = page.locator('main button[aria-label^="Play "]:visible');
await play.first().waitFor({ timeout: 30000 });
const wide = () => page.evaluate(() => { const W = screen.width; const kept = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== "visible") return true; return false; }; return JSON.stringify({ page: document.documentElement.scrollWidth, window: innerWidth, screen: W, out: [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > W + 1 && !kept(e)).slice(0, 8).map((e) => `${e.tagName}.${String(e.className).slice(0, 90)} ${Math.round(e.getBoundingClientRect().right)} ${getComputedStyle(e).position}`) }); });
const drift = async () => page.evaluate(async () => { const a = [...document.querySelectorAll('footer a[href="/forum"]')].pop(); const y = []; for (let i = 0; i < 8; i++) { y.push(Math.round(a.getBoundingClientRect().y)); await new Promise((r) => setTimeout(r, 250)); } return y; });
await page.waitForTimeout(2000);
console.log("width before:", await wide());
console.log("footer before:", JSON.stringify(await drift()));
await starts("Press play on a song in a list", () => press(play.nth(0)));
console.log("width:", await wide());
console.log("footer after:", JSON.stringify(await drift()));
await goesOn("Move to the forum", () => link("/forum"));
await goesOn("Move to collabs", () => link("/collabs"));
await goesOn("Move to help", () => link("/help"));
await goesOn("Back to the list", () => link("/explore?tab=new"));
await play.first().waitFor({ timeout: 30000 });
console.log("width, back on the list:", await wide()); await picture("back-on-the-list");
await starts("Another song", () => press(play.nth(1)));
say("Only one player at a time", (await bars()) === 1);
await press(page.locator('section[aria-label*="player: "] a[href^="/songs/"]')); await page.waitForTimeout(2500);
say("The song's page shows it is playing", (await page.locator('main button[aria-label^="Stop "]').count()) > 0); await picture("song-page");
await press(page.locator('button[aria-label$="close its player"]')); await page.waitForTimeout(500);
say("Close the bar", (await bars()) === 0);
await starts("Press play on the song's own page", () => press(page.locator('main button[aria-label*="loads the Suno player"]').first()));
// The radio takes over, and the other way round.
await link("/radio"); await page.waitForTimeout(3000);
const tune = page.locator('main button:visible').filter({ hasText: /tune in|play|listen/i }).first();
await picture("radio-page"); console.log("radio buttons:", JSON.stringify(await page.locator("main button:visible").allTextContents()));
await press(tune); await page.waitForTimeout(3000); await picture("radio");
say("The radio takes over", (await bars()) === 0);
await link("/explore?tab=new"); await play.first().waitFor({ timeout: 30000 });
say("The radio's bar is there", (await page.locator('section[aria-label="Radio player"]').count()) === 1);
await starts("From the radio to a song", () => press(play.nth(2)));
say("The radio's bar gave its place", (await page.locator('section[aria-label="Radio player"]').count()) === 0);
say("The radio is quiet", await page.evaluate(() => [...document.querySelectorAll("audio")].every((a) => a.paused)));
writeFileSync(`${out}/results.md`, `## ${kind}: ${browser.version()}\n\n| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n`);
await browser.close();
process.exit(failed ? 1 : 0);
