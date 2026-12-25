// Play and pause say the same everywhere on the built website: the bar at the bottom, song rows, the song's page
// and the media keys. A song with its own file is followed exactly. For a song in Suno's player no button may
// claim to know. Asks Suno's player only whether it is playing.
//   node scripts/play-state-check.mjs <chrome|firefox|phone> <out dir>        (the site is already on port 4173)
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, firefox } from "playwright";
const [kind, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const rows = []; let failed = 0;
const say = (name, ok, more = "") => { rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`); if (!ok) failed++; console.log(ok ? "pass" : "FAIL", name, more); };
const browser = kind === "firefox" ? await firefox.launch() : await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext(kind === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 820 } });
await ctx.addInitScript(() => {
  try { localStorage.setItem("onus.noTrack", "1"); } catch { /* another site's frame */ }
  // Keeps the lock screen's handlers, so the test can press them.
  window.__keys = {}; const set = MediaSession.prototype.setActionHandler; MediaSession.prototype.setActionHandler = function (a, f) { window.__keys[a] = f; return set.call(this, a, f); };
});
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
const press = (l) => (kind === "phone" ? l.tap() : l.click());
let n = 0; const picture = (name) => page.screenshot({ path: `${out}/state-${String(++n).padStart(2, "0")}-${name}.png` });
const until = async (f, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await page.waitForTimeout(150); } return false; };
const to = async (path) => { await page.evaluate((p) => { history.pushState({ idx: 1 }, "", p); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); }, path); await page.waitForTimeout(1200); };
const bar = page.locator("#song-bar");
const sounds = () => page.evaluate(() => [...document.querySelectorAll("audio")].some((a) => a.src && !a.paused && a.currentTime > 0));
/** Every button about this song on the page, in words, and the truth. */
const words = (title) => page.evaluate((t) => [...document.querySelectorAll("button[aria-label]")].filter((b) => b.offsetParent !== null || b.closest("#song-bar")).map((b) => b.getAttribute("aria-label")).filter((l) => l === `Play ${t}` || l === `Pause ${t}` || l === `Show the player for ${t}` || l.startsWith(`Play ${t} (`)), title);
const agree = async (name, title, word, sound, least = 2) => {
  const ok = await until(async () => { const w = await words(title); return w.length >= least && w.every((l) => l.startsWith(word)) && (sound === null || (await sounds()) === sound); });
  say(name, ok, `${JSON.stringify(await words(title))}, ${(await sounds()) ? "sound" : "quiet"}, tape: ${JSON.stringify(await page.locator("main .listening-tape:visible").allInnerTexts())}`); await picture(name.replace(/\W+/g, "-").toLowerCase());
};

/* ---- a song with its own file ---- */
let own = null;
await page.goto("http://localhost:4173/explore?tab=trending");
for (const path of ["/explore?tab=trending", "/explore?tab=new", "/explore?tab=new&made_with=suno&model=v6", "/explore?tab=new&made_with=suno&model=v5.5", "/explore?tab=new&made_with=suno&model=v4.5"]) { await to(path); if (await until(() => page.locator('main button[data-own="true"]:visible').count(), 9000)) { own = path; break; } }
if (!own) { say("a list with a song that has its own file", false); await picture("no-own-file"); } else {
  const b = page.locator('main button[data-own="true"]:visible').first();
  const title = (await b.getAttribute("aria-label")).replace(/^Play /, ""); console.log("own file:", title, own);
  await press(b); await agree("List - one press plays", title, "Pause", true);
  await press(bar.getByRole("button", { name: `Pause ${title}` })); await agree("List - paused in the bar", title, "Play", false);
  const covered = await page.evaluate(() => [...document.querySelectorAll("main .card .listening-tape")].filter((t) => t.offsetParent).flatMap((t) => { const r = t.getBoundingClientRect(); return [...t.closest(".card").querySelectorAll('a[href^="/u/"], a[href^="/songs/"]')].filter((a) => a.innerText.trim()).filter((a) => { const b = a.getBoundingClientRect(), w = a.querySelector("span.truncate"); return (b.right > r.left + 2 && b.left < r.right - 2 && b.bottom > r.top + 2 && b.top < r.bottom - 2) || (w && w.clientWidth < 20); }).map((a) => a.innerText.trim()); }));
  say("The mark covers no words in the list", covered.length === 0, covered.join(", "));
  await press(page.locator('main button[data-own="true"]:visible').first()); await agree("List - play from the row", title, "Pause", true);
  await press(bar.locator('a[href^="/songs/"]:visible').last()); await page.waitForTimeout(2500); await agree("Song page - playing", title, "Pause", true);
  const radio = await page.locator("main p", { hasText: /ONUS Radio/ }).first().innerText(); say("The page knows the song has its file", !/once the artist adds/.test(radio), radio);
  await press(bar.getByRole("button", { name: `Pause ${title}` })); await agree("Song page - paused in the bar", title, "Play", false);
  await press(page.locator("main").getByRole("button", { name: `Play ${title}`, exact: true })); await agree("Song page - play from the page", title, "Pause", true);
  await press(page.locator("main").getByRole("button", { name: `Pause ${title}`, exact: true })); await agree("Song page - paused from the page", title, "Play", false);
  await page.evaluate(() => window.__keys.play?.()); await agree("Lock screen - play", title, "Pause", true);
  await page.evaluate(() => window.__keys.pause?.()); await agree("Lock screen - pause", title, "Play", false);
  say("The lock screen says paused", (await page.evaluate(() => navigator.mediaSession.playbackState)) === "paused", await page.evaluate(() => navigator.mediaSession.metadata?.title));
  await press(bar.getByRole("button", { name: `Play ${title}` })); await until(sounds);
  const t0 = await page.evaluate(() => [...document.querySelectorAll("audio")].find((a) => a.src).currentTime); await to("/forum"); await page.waitForTimeout(2000);
  const t1 = await page.evaluate(() => [...document.querySelectorAll("audio")].find((a) => a.src).currentTime); say("It plays on when the page changes", (await sounds()) && t1 > t0 + 2, `${t0.toFixed(1)} to ${t1.toFixed(1)} s`);
  await bar.locator('input[type="range"]').evaluate((i) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, String(Number(i.max) - 2)); i.dispatchEvent(new Event("input", { bubbles: true })); });
  await to(own); await agree("The song ends by itself", title, "Play", false);
  // The radio takes over, then the song again.
  await to("/"); await page.waitForTimeout(2500); await press(page.locator("main button:visible").filter({ hasText: "Tune in" }).first()); await page.waitForTimeout(2500);
  say("The radio closes the song's bar", (await bar.count()) === 0); await to(own); await until(() => page.locator('main button[data-own="true"]:visible').count());
  await press(page.locator('main button[data-own="true"]:visible').first()); await page.waitForTimeout(2500);
  say("The song closes the radio's bar", (await bar.count()) === 1 && (await page.locator('section[aria-label="Radio player"]').count()) === 0 && (await page.evaluate(() => [...document.querySelectorAll("audio")].filter((a) => !a.paused).length)) === 1);
}

/* ---- a song that is only on Suno ---- */
await to("/explore?tab=new"); await page.locator('main button[data-own="false"]:visible').first().waitFor();
const s = page.locator('main button[data-own="false"]:visible').first(); const title = (await s.getAttribute("aria-label")).replace(/^Play /, "");
const suno = async () => { const f = page.frames().filter((x) => x.url().startsWith("https://suno.com/embed/")).pop(); return f ? f.evaluate(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 0)).catch(() => null) : null; };
await press(s); say("Suno song - one press plays", await until(async () => (await suno()) === true, 20000)); await agree("Suno song - the row points at the player", title, "Show the player for", null, 1);
say("The song with a file is quiet", !(await sounds())); say("The list is no wider than the screen", await page.evaluate(() => document.documentElement.scrollWidth <= screen.width));
await press(bar.locator('a[href^="/songs/"]')); await page.waitForTimeout(2500); await agree("Suno song - its page while it plays", title, "Show the player for", null, 1);
const box = page.frameLocator("#song-bar iframe").locator("button").first(); await press(box); say("Suno song - pause in Suno's box", await until(async () => (await suno()) === false)); await agree("Suno song - its page after the pause", title, "Show the player for", null, 1);
await press(page.locator("main").getByRole("button", { name: `Show the player for ${title}` })); await page.waitForTimeout(300); say("The page's button lights up the player", (await bar.getAttribute("data-shown")) !== null && (await page.evaluate(() => document.activeElement?.id)) === "song-bar"); await picture("suno-lit");
writeFileSync(`${out}/state.md`, `## Play and pause, ${kind}: ${browser.version()}\n\n| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n`);
await browser.close(); process.exit(failed ? 1 : 0);
