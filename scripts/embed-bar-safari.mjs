// The same first question in Apple's own Safari: does one press start the song, and does it play on after a page change.
//   node scripts/embed-bar-safari.mjs <mac|iphone> <out dir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const [kind, out] = process.argv.slice(2); mkdirSync(out, { recursive: true });
spawn("safaridriver", ["-p", "4555"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); await sleep(2000);
const wd = async (method, path, body) => { const r = await (await fetch(`http://localhost:4555${path}`, { method, body: body && JSON.stringify(body), headers: { "content-type": "application/json" } })).json(); if (r.value?.error) throw new Error(`${path}: ${r.value.error} ${r.value.message}`); return r.value; };
const caps = kind === "iphone" ? { browserName: "Safari", platformName: "iOS", "safari:useSimulator": true, "safari:deviceUDID": process.env.UDID } : { browserName: "Safari" };
let v; for (let i = 0; !v; i++) v = await wd("POST", "/session", { capabilities: { alwaysMatch: caps } }).catch((e) => { console.log(String(e).slice(0, 300)); if (i > 1) throw e; }); const S = `/session/${v.sessionId}`;
const run = (script, ...args) => wd("POST", `${S}/execute/sync`, { script, args });
const find = async (css) => Object.values(await wd("POST", `${S}/element`, { using: "css selector", value: css }))[0];
const rows = []; const say = (n, ok, more) => { rows.push(`| ${n} | ${ok ? "yes" : "NO"} | ${more} |`); console.log(ok ? "yes" : "NO", n, more); };
const suno = async () => { try { await wd("POST", `${S}/frame`, { id: { "element-6066-11e4-a52e-4f735466cecf": await find('section[aria-label*="player: "] iframe') } }); return await run(`var m=[].slice.call(document.querySelectorAll("audio")); var a=m.filter(function(x){return !x.paused})[0]||m[0]; return {on: !!a && !a.paused && a.readyState>2, t: a?a.currentTime:0, n: m.length}`); } catch (e) { return { on: false, t: 0, e: String(e).slice(0, 100) }; } finally { await wd("POST", `${S}/frame`, { id: null }); } };
const shot = async (n) => writeFileSync(`${out}/${n}.png`, Buffer.from(await wd("GET", `${S}/screenshot`), "base64"));
await wd("POST", `${S}/url`, { url: "http://localhost:4173/explore?tab=new" });
await run(`localStorage.setItem("onus.noTrack","1")`);
for (let i = 0; i < 30 && !(await run(`return document.querySelectorAll('main button[aria-label^="Play "]').length`)); i++) await sleep(1000);
const el = (id) => ({ "element-6066-11e4-a52e-4f735466cecf": id });
const look = () => run(`var a=[].slice.call(document.querySelectorAll("audio")).filter(function(x){return x.src})[0]; var b=document.querySelector("#song-bar"); return {main:(document.querySelector("main")||document.body).innerText.length, bar:b?b.innerText.slice(0,80):null, on:!!a&&!a.paused&&a.readyState>2, t:a?a.currentTime:0, words:[].slice.call(document.querySelectorAll("main button[aria-label], #song-bar button[aria-label]")).map(function(x){return x.getAttribute("aria-label")}).filter(function(l){return /^Pause /.test(l)})}`);
// First a song with its own file: ONUS's own player, and every button says the same.
for (let i = 0; i < 12 && !(await run(`return document.querySelectorAll('main button[data-own="true"]').length`)); i++) await sleep(1000);
if (await run(`return document.querySelectorAll('main button[data-own="true"]').length`)) {
  const own = await find('main button[data-own="true"]'); await run(`arguments[0].scrollIntoView({block:"center"})`, el(own)); await sleep(500); await wd("POST", `${S}/element/${own}/click`, {});
  let l = {}; for (let i = 0; i < 30; i++) { l = await look(); if (l.on && l.t > 0.2) break; await sleep(500); }
  await shot("0-own-file"); say("Own file: one press plays, the row and the bar say Pause", l.on && l.words.length === 2, JSON.stringify(l));
  await wd("POST", `${S}/element/${await find('#song-bar button[aria-label^="Pause "]')}/click`, {}); await sleep(1000); l = await look(); await shot("0-own-file-paused");
  say("Own file: paused in the bar, no button says Pause", !l.on && l.words.length === 0, JSON.stringify(l));
} else say("a song with its own file in the list", false, "");
const btn = await find('main button[data-own="false"]');
await run(`arguments[0].scrollIntoView({block:"center"})`, { "element-6066-11e4-a52e-4f735466cecf": btn }); await sleep(500);
await wd("POST", `${S}/element/${btn}/click`, {});
let s = {}; const t0 = Date.now(); while (Date.now() - t0 < 25000) { s = await suno(); if (s.on && s.t > 0.2) break; await sleep(500); }
await shot("1-pressed"); say("One press starts the song", s.on, JSON.stringify(s));
if (!s.on) { try { await wd("POST", `${S}/frame`, { id: { "element-6066-11e4-a52e-4f735466cecf": await find('section[aria-label*="player: "] iframe') } }); await wd("POST", `${S}/element/${await find("button")}/click`, {}); } finally { await wd("POST", `${S}/frame`, { id: null }); } await sleep(4000); s = await suno(); say("A second press, in Suno's box, starts it", s.on, JSON.stringify(s)); }
await run(`document.querySelector('a[href="/forum"],a[href="/radio"],a[href="/help"]').click()`); await sleep(3000);
const b = await suno(); await shot("2-other-page"); say("It plays on after a page change", b.on && b.t > s.t, `${await run("return location.pathname")} ${JSON.stringify(b)}`);
writeFileSync(`${out}/results.md`, `## Safari, ${kind}: ${v.capabilities.browserVersion} ${v.capabilities["safari:deviceName"] ?? ""}\n\n| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n`);
await wd("DELETE", S); process.exit(0);
