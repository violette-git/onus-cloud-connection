// Looks at how the official song players of other sites behave in a frame: do they start from the press
// that opened them, what do they tell the page, and how small can they be drawn. Reads no audio, only
// whether the player says it is playing.
import { createServer } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
mkdirSync("out", { recursive: true });
const SUNO = "https://suno.com/embed/e67ec028-172b-4e2d-89fb-08f079e8d463";
const CASES = [
  ["suno-plain", SUNO, 360, 240],
  ["suno-auto-240", `${SUNO}?autoplay=1`, 360, 240],
  ["suno-auto-176", `${SUNO}?autoplay=1`, 360, 176],
  ["suno-auto-120", `${SUNO}?autoplay=1`, 360, 120],
  ["suno-auto-88", `${SUNO}?autoplay=1`, 360, 88],
  ["suno-auto-wide", `${SUNO}?autoplay=1`, 640, 120],
  ["youtube", "https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?autoplay=1&playsinline=1&enablejsapi=1", 360, 203],
  ["soundcloud", "https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fforss%2Fflickermood&auto_play=true", 360, 166],
];
const html = `<!doctype html><meta name=viewport content="width=device-width"><body style="margin:0;background:#0E0D0B">
<button id=go style="width:100%;height:60px">Play</button><div id=box></div><script>
window.log=[];addEventListener("message",e=>log.push([Math.round(performance.now()),e.origin,typeof e.data==="string"?e.data.slice(0,300):JSON.stringify(e.data).slice(0,300)]));
const q=new URLSearchParams(location.search);go.onclick=()=>{const f=document.createElement("iframe");f.src=q.get("src");f.allow="autoplay; encrypted-media; fullscreen";f.width=q.get("w");f.height=q.get("h");f.style.border=0;box.append(f)}
</script>`;
createServer((_, r) => r.writeHead(200, { "content-type": "text/html" }).end(html)).listen(4199);
const browser = await chromium.launch({ channel: "chrome", ignoreDefaultArgs: ["--mute-audio"] });
const media = () => [...document.querySelectorAll("audio,video")].map((m) => ({ paused: m.paused, t: Math.round(m.currentTime * 10) / 10, d: Math.round(m.duration || 0), err: m.error?.code ?? null }));
const one = async ([name, src, w, h]) => {
  const ctx = await browser.newContext({ viewport: { width: Math.max(w, 360), height: 700 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:4199/?w=${w}&h=${h}&src=${encodeURIComponent(src)}`);
  await page.click("#go");
  await page.waitForTimeout(12000);
  const seen = async () => Object.fromEntries(await Promise.all(page.frames().slice(1).map(async (f) => [f.url().slice(0, 90), await f.evaluate(media).catch((e) => String(e).slice(0, 80))])));
  const out = { name, media: await seen() };
  await page.locator("iframe").screenshot({ path: `out/${name}.png` }).catch(() => {});
  if (name === "suno-auto-240") {
    const f = page.frames().find((x) => x.url().includes("suno.com/embed"));
    const btn = f.locator("button").first();
    await btn.click(); await page.waitForTimeout(1500); out.afterPause = await seen();
    await btn.click(); await page.waitForTimeout(1500); out.afterResume = await seen();
    // Near the end: what does it do, and does it say so?
    await f.evaluate(() => { const a = [...document.querySelectorAll("audio")].find((m) => m.duration > 30); if (a) a.currentTime = a.duration - 3; }).catch(() => {});
    await page.waitForTimeout(8000); out.afterEnd = await seen();
    await page.locator("iframe").screenshot({ path: `out/${name}-end.png` });
  }
  out.messages = (await page.evaluate(() => window.log)).slice(0, 40);
  await ctx.close();
  return out;
};
const results = await Promise.all(CASES.map((c) => one(c).catch((e) => ({ name: c[0], error: String(e).slice(0, 300) }))));
writeFileSync("out/report.json", JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
await browser.close();
process.exit(0);
