// The radio's visualizer on the built site (or the app's screens), in Chrome, with the real public schedule, sound and
// levels: does it follow what is heard, rest when paused, and fit? Pictures and results.md go to the out folder.
// Nothing live is changed: signed out, and listening is not counted.
//   npx vite build && node scripts/visualizer-check.mjs <site|app> <out dir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
const [where = "site", out = "out"] = process.argv.slice(2);
const APP = where === "app";
const BASE = "http://localhost:4173";
const LIVE = "https://onus.social";
const LEVELS = "https://raw.githubusercontent.com/violette-git/onus-cloud-connection/song-levels";
mkdirSync(out, { recursive: true });
const rows = [];
let failed = 0;
const say = (name, ok, more = "") => {
  rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`);
  if (!ok) failed++;
  console.log(ok ? "pass" : "FAIL", name, more);
};
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", "4173", "--strictPort"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) {
  if (await fetch(BASE).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
const faults = [];
async function open(path, { width = 390, height = 844, dpr = 2, still = false, simple = false, noLevels = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, isMobile: width < 1000, hasTouch: width < 1000, reducedMotion: still ? "reduce" : "no-preference" });
  await ctx.addInitScript((plain) => {
    localStorage.setItem("onus.noTrack", "1");
    if (plain) localStorage.setItem("onus:display", JSON.stringify({ simple: true }));
  }, simple);
  await ctx.route("**/radio/status", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ on: true, uploads: true, hosts: { enabled: false } }) }));
  await ctx.route(`${BASE}/radio/audio/**`, async (r) => {
    const u = new URL(r.request().url());
    await r.fulfill({ response: await r.fetch({ url: LIVE + u.pathname }) }).catch(() => undefined);
  });
  await ctx.route(`${BASE}/radio/levels/*`, async (r) => {
    const id = r.request().url().split("/").pop();
    const a = noLevels ? null : await fetch(`${LEVELS}/${id.slice(0, 2)}/${id}`);
    if (!a?.ok) return r.fulfill({ status: 404 });
    return r.fulfill({ status: 200, contentType: "application/octet-stream", body: Buffer.from(await a.arrayBuffer()) });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => faults.push(`${path}: ${e.message}`));
  if (path.startsWith("/songs/")) last = page;
  if (APP) await page.goto(`${BASE}/?app=1`);
  await page.goto(BASE + path);
  return page;
}
const picture = (p, name) => p.screenshot({ path: `${out}/${where}-${name}.png` });
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const strip = (p) => p.locator("canvas.signal").first();
const sounding = (p) => p.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 0 && a.readyState > 2), null, { timeout: 25000 });
/** How much bright ink is on the strip: dots of the played color. */
const ink = (p, least = 130) =>
  strip(p).evaluate((c, least) => {
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 120 && Math.max(d[i], d[i + 1], d[i + 2]) > least) n++;
    return n / (c.width * c.height);
  }, least);
/** Reads the dots next to the place in the song for a while, beside where the player says it is. */
const watch = (p, seconds) =>
  strip(p).evaluate(async (c, s) => {
    const a = [...document.querySelectorAll("audio")].find((x) => !x.paused);
    const got = [];
    let drawn = 0;
    const until = performance.now() + s * 1000;
    while (performance.now() < until) {
      await new Promise((r) => requestAnimationFrame(r));
      const at = Math.round((a.currentTime / a.duration) * c.width);
      // The first dots on both sides, without the mast between them.
      const w = Math.round((c.width / c.clientWidth) * 15);
      const x = at + w * 1.5 < c.width ? at + 5 : at - w - 5;
      const d = c.getContext("2d").getImageData(Math.max(0, x), 0, w, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) n += d[i];
      got.push([a.currentTime, n]);
      drawn++;
    }
    return { got, fps: drawn / s, src: a.currentSrc };
  }, seconds);
const corr = (a, b) => {
  const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) (ab += (a[i] - ma) * (b[i] - mb)), (aa += (a[i] - ma) ** 2), (bb += (b[i] - mb) ** 2);
  return ab / Math.sqrt(aa * bb + 1e-9);
};
async function follows(p, id, name) {
  const { got, fps } = await watch(p, 20);
  const raw = Buffer.from(await (await fetch(`${LEVELS}/${id.slice(0, 2)}/${id}`)).arrayBuffer());
  const loud = (t) => {
    const f = Math.max(0, Math.min(raw.length / 6 - 1, Math.round(t * 20)));
    let s = 0;
    for (let k = 0; k < 6; k++) s += Math.pow((raw[f * 6 + k] & 15) / 15, 1.7) + Math.pow((raw[f * 6 + k] >> 4) / 15, 1.7);
    return s;
  };
  const by = [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].map((lag) => [lag, corr(got.map((g) => g[1]), got.map((g) => loud(g[0] + lag)))]);
  const best = by.reduce((x, y) => (y[1] > x[1] ? y : x));
  // A steady passage gives a low match everywhere, so what counts is that the right moment beats the wrong ones clearly.
  const off = by.filter(([lag]) => Math.abs(lag) >= 0.4).reduce((x, y) => x + y[1], 0) / 4;
  say(`${name}: the dots follow the sound`, Math.abs(best[0]) <= 0.2 && best[1] > off + 0.15, `best at ${best[0]} s (${best[1].toFixed(2)}, others ${off.toFixed(2)}), ${fps.toFixed(0)} looks a second`);
}
const songOn = (p) => p.evaluate(() => [...document.querySelectorAll('a[href^="/songs/"]')].map((a) => a.getAttribute("href").split("/")[2])[0]);
/** Waits out a host break, so a song is on. */
const songTime = async (p) => {
  for (let i = 0; i < 30; i++) {
    if (!(await p.getByText(/on the mic\. The song starts|is on the mic, then this song/).count())) return;
    await p.waitForTimeout(1000);
  }
};

const jobs = [];
let last = null;
const job = (name, fn) =>
  jobs.push(
    fn().catch(async (e) => {
      say(name, false, e.message.split("\n").slice(0, 4).join(" "));
      await last?.screenshot({ path: `${out}/failed-${name.replace(/\W+/g, "-")}.png` }).catch(() => undefined);
    }),
  );
const go = (p) => (APP ? p.locator(".oa-go") : p.getByRole("button", { name: "Tune in" }).first());
const halt = (p) => (APP ? p.locator(".oa-go") : p.getByRole("button", { name: "Pause" }).first());
const RADIO = (ch) => `/radio?ch=${ch}`;
const SIZES = APP
  ? { phone: [384, 832], small: [360, 640], fold: [768, 830], cover: [360, 300], flip: [412, 360] }
  : { wide: [1280, 900, 1], phone: [384, 832], fold: [768, 830], cover: [360, 300] };

for (const [name, [width, height, dpr]] of Object.entries(SIZES))
  job(`Radio, ${name}`, async () => {
    const p = await open(RADIO(name === "fold" ? "beats" : name === "cover" ? "heavy" : "drift"), { width, height, dpr });
    await strip(p).waitFor();
    await songTime(p);
    if (!APP) await strip(p).evaluate((c) => window.scrollTo(0, c.getBoundingClientRect().top + scrollY - innerHeight * 0.62));
    await p.waitForTimeout(700);
    const spot = async () => {
      const s = await strip(p).boundingBox();
      const b = await (APP ? p.locator(".oa-go") : p.getByRole("button", { name: /^(Tune in|Pause)$/ }).first()).boundingBox();
      return { y: b.y - s.y, height: s.height };
    };
    const before = await spot();
    await picture(p, `${name}-1-before`);
    const rest = await ink(p);
    await go(p).click();
    await sounding(p);
    await p.waitForTimeout(1300);
    const after = await spot();
    await picture(p, `${name}-2-playing`);
    const awake = await ink(p);
    say(`Radio, ${name}: it wakes with the sound`, awake > rest + 0.01, `${rest.toFixed(3)} then ${awake.toFixed(3)}`);
    say(`Radio, ${name}: nothing moves on the page when it starts`, Math.abs(before.y - after.y) < 1.5 && before.height === after.height, `${before.height} px tall`);
    say(`Radio, ${name}: nothing runs off the side`, (await sideways(p)) <= 0);
    if (name === "phone" || name === "wide") await follows(p, await songOn(p), `Radio, ${name}`);
    await halt(p).click();
    await p.waitForTimeout(900);
    say(`Radio, ${name}: paused, it rests`, (await ink(p)) <= rest + 0.004, (await ink(p)).toFixed(3));
  });
job("Less motion", async () => {
  const p = await open(RADIO("drift"), { still: true });
  await strip(p).waitFor();
  await songTime(p);
  await go(p).click();
  await sounding(p);
  await p.waitForTimeout(900);
  const read = () => strip(p).evaluate((c) => c.toDataURL().length);
  const a = await read();
  await p.waitForTimeout(400);
  say("Less motion: the print stands still", Math.abs((await read()) - a) < a * 0.02);
  await picture(p, "still");
});
job("Simpler look", async () => {
  const p = await open(RADIO("drift"), { simple: true });
  await go(p).waitFor();
  await p.waitForTimeout(1200);
  say("Simpler look: the plain bar", !(await strip(p).isVisible()));
});
job("No levels", async () => {
  const p = await open(RADIO("drift"), { noLevels: true });
  await go(p).waitFor();
  await p.waitForTimeout(2500);
  say("A song that is not measured: the plain bar, no gap", (await p.locator("canvas.signal").count()) === 0);
  await picture(p, "no-levels");
});
if (!APP) {
  job("Home", async () => {
    const p = await open("/", { width: 1280, height: 900, dpr: 1 });
    await p.locator("#hero-radio-h").waitFor();
    await p.getByRole("button", { name: "Tune in" }).first().click();
    await p.waitForTimeout(3500);
    await p.locator("section[aria-labelledby=hero-radio-h]").screenshot({ path: `${out}/site-home-card.png` });
    await p.goto(`${BASE}/explore`);
  });
  job("Bars", async () => {
    const p = await open("/radio?ch=beats", { width: 1280, height: 900, dpr: 1 });
    last = p;
    await strip(p).waitFor();
    const id = await songOn(p);
    await go(p).click();
    await sounding(p);
    await p.getByRole("link", { name: "Help" }).first().click();
    await p.getByRole("region", { name: "Radio player" }).waitFor();
    await p.waitForTimeout(1500);
    await p.getByRole("region", { name: "Radio player" }).screenshot({ path: `${out}/site-bar-radio.png` });
    say("The radio's bar has it too", (await strip(p).isVisible()) && (await ink(p)) > 0.01);
    const s = await open(`/songs/${id}`, { width: 1280, height: 900, dpr: 1 });
    // Pressed before its file is known, a song opens in Suno's player instead.
    await s.getByText("This song can play in the ONUS app.").waitFor();
    await s.locator("main").getByRole("button", { name: /^Play / }).first().click();
    await sounding(s);
    await s.waitForTimeout(1500);
    say("A song's own bar has it", (await strip(s).isVisible()) && (await ink(s, 60)) > 0.005, (await ink(s, 60)).toFixed(3));
    say("The song page's cover prints", (await s.locator("main .print-slip").first().evaluate((e) => getComputedStyle(e).opacity)) === "1");
    await picture(s, "song-page");
    await follows(s, id, "Song page");
  });
} else
  job("Song", async () => {
    const p = await open(RADIO("beats"));
    await strip(p).waitFor();
    const id = await songOn(p);
    await p.goto(`${BASE}/songs/${id}`);
    await p.locator("main").getByRole("button", { name: /^Play / }).first().click();
    await sounding(p);
    const mini = p.locator(".oa-mini button, .oa-mini a").first();
    if (await mini.count()) await mini.click();
    await strip(p).waitFor();
    await p.waitForTimeout(1500);
    await picture(p, "song");
    say("A song's player has it", (await ink(p)) > 0.01);
    await follows(p, id, "Song player");
  });
await Promise.all(jobs);
say("No page errors", faults.length === 0, faults.slice(0, 3).join(" / "));
writeFileSync(`${out}/results.md`, `| Check | Result | More |\n| --- | --- | --- |\n${rows.join("\n")}\n`);
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
