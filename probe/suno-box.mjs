// Temporary: what Suno's official player tells the page around it, and what it accepts.
import { chromium } from "playwright"; import { createServer } from "node:http"; import { mkdirSync } from "node:fs";
mkdirSync("out", { recursive: true });
const ID = "e67ec028-172b-4e2d-89fb-08f079e8d463";
createServer((q, r) => { r.setHeader("content-type", "text/html"); const u = new URL(q.url, "http://x"); r.end(`<body style="margin:0;background:#111"><h1 style="color:#fff">page</h1><iframe id=f src="https://suno.com/embed/${ID}${u.search}" width=700 height=240 allow="autoplay; encrypted-media; fullscreen" style="border:0"></iframe><script>window.got=[];addEventListener("message",e=>got.push([Date.now(),e.origin,typeof e.data==="string"?e.data.slice(0,300):JSON.stringify(e.data).slice(0,300)]));window.foc=[];addEventListener("blur",()=>foc.push("blur"));addEventListener("focus",()=>foc.push("focus"));</script>`); }).listen(5055);
const b = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=user-gesture-required"] }); const ctx = await b.newContext({ viewport: { width: 900, height: 500 } });
// Watches (in this test only) whether the box ever speaks to its parent or listens for messages.
await ctx.addInitScript(() => { window.__l = []; const a = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (t, f, ...r) { if (t === "message" && this === window) window.__l.push(String(f).slice(0, 400)); return a.call(this, t, f, ...r); }; });
const p = await ctx.newPage(); const js = new Map();
p.on("response", async (r) => { try { if (/javascript/.test(r.headers()["content-type"] ?? "") && /suno/.test(new URL(r.url()).host)) js.set(r.url(), await r.text()); } catch {} });
const frame = () => p.frames().find((f) => f.url().includes("/embed/"));
const st = () => frame().evaluate(() => { const a = [...document.querySelectorAll("audio,video")].find((x) => x.currentSrc) ?? document.querySelector("audio,video"); return a ? { paused: a.paused, t: +a.currentTime.toFixed(1), d: a.duration } : null; });
const heard = async (what) => { await p.waitForTimeout(1500); console.log("##", what, "| box:", JSON.stringify(await st()), "| page heard:", JSON.stringify(await p.evaluate(() => got.splice(0))), "| focus:", JSON.stringify(await p.evaluate(() => foc.splice(0)))); };
await p.goto("http://localhost:5055/"); await p.waitForTimeout(6000); await heard("loaded");
const play = frame().locator("button").first();
await play.click(); await p.waitForTimeout(3000); await heard("play pressed in the box"); await p.screenshot({ path: "out/play.png" });
await play.click(); await heard("pause pressed in the box"); await play.click(); await heard("play again");
const cmds = [{ context: "player.js", version: "0.0.11", method: "pause" }, { context: "player.js", version: "0.0.11", method: "addEventListener", value: "pause" }, { type: "pause" }, { type: "PAUSE" }, { event: "command", func: "pauseVideo", args: "" }, { method: "pause" }, { action: "pause" }, { command: "pause" }, { type: "suno:pause" }, "pause", { type: "togglePlay" }];
for (const c of cmds) { await p.evaluate((c) => { const w = document.getElementById("f").contentWindow; w.postMessage(c, "*"); w.postMessage(JSON.stringify(c), "*"); }, c); await p.waitForTimeout(700); const s = await st(); if (s?.paused) { console.log("!! accepted", JSON.stringify(c)); await play.click(); } }
await heard("after all commands");
await frame().evaluate(() => { const a = [...document.querySelectorAll("audio,video")].find((x) => x.currentSrc); a.currentTime = a.duration - 3; }).catch((e) => console.log(String(e).slice(0, 200))); await p.waitForTimeout(6000); await heard("past the end");
for (const f of p.frames()) console.log("listens for messages:", f.url().slice(0, 60), JSON.stringify(await f.evaluate(() => window.__l ?? []).catch(() => "?")).slice(0, 1500));
// What its own public page code says about messages and about address settings.
console.log("scripts:", js.size); const seen = new Set();
for (const [u, t] of js) for (const re of [/.{90}postMessage\(.{120}/g, /.{60}addEventListener\("message".{160}/g, /.{100}(?:searchParams|useSearchParams|URLSearchParams)[^;]{0,160}/g, /.{120}autoplay.{160}/gi, /.{60}(?:player\.js|playerjs).{60}/g]) for (const m of t.match(re) ?? []) { const k = m.slice(40, 120); if (!seen.has(k)) { seen.add(k); console.log("::", u.split("/").pop().slice(0, 24), re.source.slice(0, 26), "|", m.replace(/\s+/g, " ")); } }
for (const q of ["?autoplay=1&t=60", "?autoplay=1&start=60", "?autoplay=1&time=60", "?autoplay=1#t=60"]) { await p.goto("http://localhost:5055/" + q); await p.waitForTimeout(6000); console.log("starts at", q, JSON.stringify(await st().catch(() => null))); }
// What the page itself can see without the box's help.
console.log("page sees:", JSON.stringify(await p.evaluate(() => ({ mediaSession: navigator.mediaSession?.playbackState, audioSession: String(navigator.audioSession?.state), oembed: null }))));
await b.close(); process.exit(0);
