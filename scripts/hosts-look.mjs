// The radio hosts on the built site with demo data, in Chrome: the channel's host speaks in the break, the second one over the next
// song with the song turned down, the device's own speech is never used, and the owner's voice picker works.
// Sounds are made-up tones. Pictures and results.md go to the out folder. Nothing live is touched.
//   npx vite build && node scripts/hosts-look.mjs <out dir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { STORAGE_KEY, SUPABASE, fakeSession, mockRest, uuid } from "./mock-data.mjs";
const [out = "out"] = process.argv.slice(2);
const BASE = "http://localhost:4173";
mkdirSync(out, { recursive: true });
const rows = [];
let failed = 0;
const say = (name, ok, more = "") => {
  rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`);
  if (!ok) failed++;
  console.log(ok ? "pass" : "FAIL", name, more);
};
function tone(seconds, hz) {
  const rate = 8000, n = Math.round(seconds * rate), b = Buffer.alloc(44 + n);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(60 * Math.sin((2 * Math.PI * hz * i) / rate));
  return b;
}
const SONG = tone(130, 220), LINE = tone(4, 440), TAG = tone(2.5, 330);
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", "4173", "--strictPort"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) {
  if (await fetch(BASE).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: "chrome" }), args: ["--mute-audio"] });
const faults = [];
const HOSTS_ON = { enabled: true, second_host: true, chars_today: 0, max_chars_per_day: 3400, live_voices: true, hosts: ["kokoro-aoede", "kokoro-nicole", "supertonic-f2", "supertonic-m5"].map((v, i) => ({ id: ["main", "chill", "loud", "second"][i], on_air: v, recorded: { done: 900, total: 900 } })) };
/** Song A has 10 s left, then a 7 s break, then song B. */
function plan(t0) {
  const track = (n, title) => ({ id: uuid(2200 + n), song_id: uuid(700 + n), title, handle: "demo_creator", audio_key: `radio/${String(n).repeat(32)}.mp3`, content_type: "audio/mpeg", duration_ms: 120000, first_upload: false, explicit: false, car_audio_key: null });
  const line = "Demo line: that was one, and this is two.";
  return [
    { id: 1, kind: "song", starts_ms: t0 - 110000, ends_ms: t0 + 10000, line: null, track: track(1, "Demo one") },
    { id: 2, kind: "host", starts_ms: t0 + 10000, ends_ms: t0 + 17000, line, host: { id: "chill", name: "Hush" }, track: track(2, "Demo two") },
    { id: 3, kind: "song", starts_ms: t0 + 17000, ends_ms: t0 + 137000, line, track: track(2, "Demo two") },
  ];
}
/** into: how far the plan has run when the page opens (ms). slow: how long the server takes for every answer about the songs after the first (ms). */
async function open(path, { hosts = HOSTS_ON, wide = false, pref = null, into = 0, slow = 0 } = {}) {
  const asked = [];
  let t0 = 0;
  let answers = 0;
  const ctx = await browser.newContext(wide ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(([key, session, p]) => {
    window.__said = [];
    window.__device = 0;
    window.__level = [];
    window.__moves = [];
    window.__sound = [];
    try {
      localStorage.setItem(key, session);
      localStorage.setItem("onus.noTrack", "1");
      if (p) localStorage.setItem("onus:radio:hosts", p);
    } catch { /* another site's frame */ }
    if (window.speechSynthesis) window.speechSynthesis.speak = () => { window.__device++; };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) {
      if (this.buffer && this.buffer.duration > 0.3) window.__said.push({ at: Date.now(), s: this.buffer.duration, state: this.context.state });
      return start.apply(this, a);
    };
    const time = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "currentTime");
    Object.defineProperty(HTMLMediaElement.prototype, "currentTime", { ...time, set(v) { if (!this.paused && this.readyState > 2) window.__moves.push({ at: Date.now(), from: time.get.call(this), to: v }); time.set.call(this, v); } });
    addEventListener("playing", (e) => window.__sound.push({ at: Date.now(), t: e.target.currentTime, v: e.target.volume, src: e.target.currentSrc.slice(-36) }), true);
    const set = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "volume");
    Object.defineProperty(HTMLMediaElement.prototype, "volume", { ...set, set(v) { window.__level.push({ at: Date.now(), v }); set.set.call(this, v); } });
  }, [STORAGE_KEY, JSON.stringify(fakeSession()), pref]);
  await ctx.route(`${SUPABASE}/**`, async (route) => {
    const q = route.request();
    if (/rpc\/radio_(channel_)?now/.test(q.url())) {
      t0 ||= Date.now() - into;
      if (answers++ && slow) await new Promise((go) => setTimeout(go, slow));
      const t = Date.now();
      return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify({ server_now_ms: t, on_air: true, track_count: 2, host: { name: "Dez" }, channel: { id: "onus", name: "ONUS Radio", live: true }, block: null, next_block: null, items: plan(t0).filter((x) => x.ends_ms > t) }) });
    }
    const r = mockRest(q.method(), q.url(), q.headers()["accept"] ?? "", fakeSession().user, q.postData() ?? null);
    return route.fulfill({ status: r.status, headers: r.headers, body: r.body ?? undefined });
  });
  await ctx.route("https://radio.onus.social/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  await ctx.route("**/radio/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ on: true, uploads: true, hosts }) }));
  await ctx.route("**/radio/audio/**", (route) => {
    const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
    if (!m) return route.fulfill({ status: 200, headers: { "accept-ranges": "bytes" }, contentType: "audio/wav", body: SONG });
    const from = Number(m[1]), to = m[2] ? Number(m[2]) : SONG.length - 1;
    return route.fulfill({ status: 206, headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${SONG.length}` }, contentType: "audio/wav", body: SONG.subarray(from, to + 1) });
  });
  await ctx.route("**/radio/host-break?**", (route) => {
    const u = new URL(route.request().url());
    asked.push(Object.fromEntries(u.searchParams));
    return route.fulfill({ status: 200, contentType: "audio/wav", body: u.searchParams.get("part") === "tag" ? TAG : LINE });
  });
  await ctx.route("**/radio/host-sample?**", (route) => {
    asked.push({ sample: new URL(route.request().url()).searchParams.get("voice") });
    return route.fulfill({ status: 200, contentType: "audio/wav", body: LINE });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => faults.push(`${path}: ${e.message}`));
  await page.goto(BASE + path);
  return { page, asked, at: () => t0 };
}
const seen = (l) => l.waitFor({ state: "visible" }).then(() => true, () => false);
const heard = (p) => p.evaluate(() => ({ said: window.__said, device: window.__device, moves: window.__moves, sound: window.__sound, level: window.__level, song: [...document.querySelectorAll("audio")].map((a) => ({ paused: a.paused, v: a.volume, t: a.currentTime })) }));
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function listen() {
  const r = await open("/radio");
  await r.page.getByRole("button", { name: /^Tune in/ }).first().click();
  await r.page.waitForTimeout(Math.max(0, r.at() + 12000 - Date.now()));
  await r.page.screenshot({ path: `${out}/1-on-the-mic.png` });
  say("The page names the host of this break", await seen(r.page.getByText("On the mic: Hush (AI)")));
  await r.page.waitForTimeout(Math.max(0, r.at() + 25000 - Date.now()));
  const h = await heard(r.page);
  const t = r.at();
  const line = h.said.find((x) => Math.abs(x.s - 4) < 0.2);
  const tag = h.said.find((x) => Math.abs(x.s - 2.5) < 0.2);
  say("The host's file is fetched before the break", r.asked[0]?.part === "line" && r.asked[0]?.item === uuid(2202) && Number(r.asked[0]?.at) === t + 17000, JSON.stringify(r.asked[0] ?? null));
  say("They speak once, right after the song", h.said.filter((x) => Math.abs(x.s - 4) < 0.2).length === 1 && line.at >= t + 10200 && line.at < t + 12500 && line.state === "running", line ? `${((line.at - t) / 1000 - 10).toFixed(1)} s into the break` : "never");
  const next = h.sound.find((x) => x.src.startsWith("2222"));
  say("Nothing of the next song is heard before the host", Boolean(next && line) && next.at > line.at + 1500, next && line ? `${((next.at - line.at) / 1000).toFixed(1)} s after the host began` : "never");
  say("It starts on its first note, silent, under the last words", Boolean(next && line) && next.at < line.at + 3800 && next.t < 0.3 && next.v < 0.15, next ? `at ${next.t.toFixed(2)} s, volume ${next.v.toFixed(2)}, ${((line.at + 4000 - next.at) / 1000).toFixed(1)} s before the host is done` : "never");
  const under = h.level.filter((x) => next && line && x.at > next.at && x.at < line.at + 3900).map((x) => x.v);
  say("It rises, and stays low until they are done", under.length > 5 && Math.max(...under) < 0.3 && under.every((v, i) => !i || v >= under[i - 1] - 0.001), `up to ${Math.max(...under).toFixed(2)}`);
  say("No song is moved while it plays", h.moves.length === 0, JSON.stringify(h.moves));
  say("The second host speaks once over the next song", Boolean(tag && line && next) && tag.at >= line.at + 3900 && tag.at < next.at + 8000, tag && next ? `${((tag.at - next.at) / 1000).toFixed(1)} s into the song` : "never");
  const low = Math.min(...h.level.filter((x) => tag && x.at >= tag.at).map((x) => x.v));
  const song = h.song.find((x) => !x.paused);
  say("The song goes down under that and comes back up", low < 0.35 && Boolean(song) && song.v > 0.75, `lowest ${low.toFixed(2)}, now ${song?.v.toFixed(2)}`);
  say("The song plays on, a few seconds from the station's clock at most", Boolean(song) && Math.abs(song.t - 8) < 6, `at ${song?.t.toFixed(1)} s, the station at 8`);
  say("The device's own voice is never used", h.device === 0, `${h.device} times`);
  say("Nothing runs off the side", (await sideways(r.page)) <= 0);
  await r.page.getByText("All the hosts are AI voices.").first().scrollIntoViewIfNeeded();
  await r.page.screenshot({ path: `${out}/2-hosts-switch.png` });
}
/** Pressing play while a host would be talking: the next song starts at once. */
async function inTheBreak() {
  const r = await open("/radio", { into: 11500 });
  const button = r.page.getByRole("button", { name: /^Tune in/ }).first();
  await seen(button);
  await r.page.waitForTimeout(1200);
  const pressed = Date.now();
  await button.click();
  await r.page.waitForTimeout(3000);
  const h = await heard(r.page);
  const first = h.sound.find((x) => x.at >= pressed);
  say("Play pressed during a break: the next song is heard at once", Boolean(first) && first.at - pressed < 900 && first.t < 0.3 && first.v > 0.5, first ? `after ${first.at - pressed} ms, at ${first.t.toFixed(2)} s` : "silence");
  say("And it plays on", h.song.some((x) => !x.paused && x.t > 1.5) && h.moves.length === 0, JSON.stringify(h.moves));
}
/** A server that needs over 4 seconds for an answer: the song on air must not jump. */
async function slowAnswers() {
  const r = await open("/radio", { into: -30000, slow: 6500 });
  const button = r.page.getByRole("button", { name: /^Tune in/ }).first();
  await seen(button);
  await r.page.waitForTimeout(1200);
  const pressed = Date.now();
  await button.click();
  await r.page.waitForTimeout(16000);
  const h = await heard(r.page);
  const first = h.sound.find((x) => x.at >= pressed);
  const want = (Date.now() - r.at() + 110000) / 1000;
  const song = h.song.find((x) => !x.paused);
  say("Play pressed during a song: heard at once, at the live second", Boolean(first) && first.at - pressed < 900, first ? `after ${first.at - pressed} ms` : "silence");
  say("Slow answers do not move the song", h.moves.length === 0 && Boolean(song) && Math.abs(song.t - want) < 1.5, `${h.moves.length} jumps, ${song ? (song.t - want).toFixed(1) : "?"} s from live`);
}
async function off() {
  const r = await open("/radio", { pref: "off" });
  await r.page.getByRole("button", { name: /^Tune in/ }).first().click();
  await r.page.waitForTimeout(Math.max(0, r.at() + 21000 - Date.now()));
  const h = await heard(r.page);
  say("Hosts turned off by the listener: nothing is fetched or said", r.asked.length === 0 && h.said.length === 0 && h.device === 0 && h.song.some((x) => !x.paused));
}
async function quiet() {
  const r = await open("/radio", { hosts: { ...HOSTS_ON, enabled: false, hosts: [] } });
  await r.page.getByRole("button", { name: /^Tune in/ }).first().click();
  await r.page.waitForTimeout(Math.max(0, r.at() + 21000 - Date.now()));
  const h = await heard(r.page);
  say("No voice ready: a quiet break, and the next song plays", r.asked.length === 0 && h.said.length === 0 && h.device === 0 && h.song.some((x) => !x.paused));
}
async function pick() {
  for (const wide of [true, false]) {
    const { page: p, asked } = await open("/admin/radio", { wide });
    const at = wide ? "Computer" : "Phone";
    const card = p.locator("section[aria-labelledby=hosts-h]");
    const voice = card.getByLabel("Voice", { exact: true });
    say(`${at}: all four hosts are there`, (await seen(voice.first())) && (await voice.count()) === 4);
    const names = await card.getByLabel("Name", { exact: true }).evaluateAll((l) => l.map((x) => x.value));
    say(`${at}: with their names`, names.join() === "Dez,Hush,Pepper,Pops", names.join(", "));
    say(`${at}: each lists every voice`, (await voice.first().locator("option").count()) >= 40, `${await voice.first().locator("option").count()} voices`);
    const rush = card.getByLabel("Host on ONUS Rush", { exact: true });
    say(`${at}: who talks where`, (await seen(rush)) && (await rush.inputValue()) === "loud" && (await card.getByLabel("Second host on ONUS Rush").inputValue()) === "" && (await seen(card.getByText("Hush introduces R&B and Soul songs"))));
    await card.screenshot({ path: `${out}/3-hosts-${wide ? "wide" : "phone"}.png` });
    await voice.first().selectOption("supertonic-f1");
    await p.getByRole("button", { name: "Hear Dez" }).click();
    await p.waitForTimeout(500);
    say(`${at}: Hear plays the picked voice`, asked.some((x) => x.sample === "supertonic-f1"));
    await rush.selectOption("main");
    await p.getByRole("button", { name: "Save hosts" }).click();
    say(`${at}: Save keeps it`, (await seen(p.getByText("Breaks that are already planned keep their host"))) && (await voice.first().inputValue()) === "supertonic-f1" && (await rush.inputValue()) === "main");
    say(`${at}: nothing runs off the side`, (await sideways(p)) <= 0, `${await sideways(p)}`);
  }
}
for (const r of await Promise.allSettled([listen(), inTheBreak(), slowAnswers(), off(), quiet(), pick()])) if (r.status === "rejected") say("A check stopped early", false, String(r.reason).split("\n")[0]);
say("No errors on the pages", faults.length === 0, faults.join("; "));
writeFileSync(`${out}/results.md`, `| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n`);
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
