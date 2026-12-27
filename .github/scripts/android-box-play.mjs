// Plays songs in the ONUS app on a simulated phone and leaves the app: Home, screen off with the phone asleep, a call,
// another app's music, headphones out, the notification's buttons, swiping ONUS away, the end of the song.
// Asks Suno's own player only whether it is playing and how far it is. Nothing is saved from it.
// Usage: node android-box-play.mjs <apk> <other-sound.apk> <out dir> <away|asleep|long|hands|end|file|starts|first|hurry> [minutes]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { quietOldWebView } from "./android-old-webview.mjs";
const [apk, other, out, kind, minutes = "6"] = process.argv.slice(2);
const PKG = "com.spottventures.onus";
mkdirSync(out, { recursive: true });
const rows = [], notes = []; let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => { try { return execFileSync("adb", a, { timeout: 60000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] }).toString().replace(/\r/g, ""); } catch (e) { return String(e.stdout ?? "") + String(e.stderr ?? ""); } };
const sh = (c) => adb("shell", c);
const say = (name, ok, more = "") => { rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`); if (!ok) failed++; console.log(ok ? "pass" : "FAIL", name, more); };
const note = (t) => { notes.push(t); console.log("note:", t); };
let n = 0;
const picture = (name) => { try { const shot = execFileSync("adb", ["exec-out", "screencap", "-p"], { timeout: 30000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "ignore"] }); /* a fold says a warning first */ writeFileSync(`${out}/${String(++n).padStart(2, "0")}-${name}.png`, shot.subarray(Math.max(0, shot.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))))); } catch { note(`no picture ${name}`); } };

let ws, seq = 0; const waiting = new Map(); let contexts = [];
async function connect() {
  const pid = sh(`pidof ${PKG}`).trim().split(" ")[0];
  adb("forward", "tcp:9222", `localabstract:webview_devtools_remote_${pid}`);
  const list = await (await fetch("http://127.0.0.1:9222/json")).json();
  const page = list.find((t) => t.type === "page" && t.url.startsWith("http://localhost:4173"));
  if (!page) throw new Error("no page");
  ws = new WebSocket(page.webSocketDebuggerUrl); contexts = [];
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); return; }
    if (d.method === "Runtime.executionContextCreated") contexts.push({ id: d.params.context.id, origin: d.params.context.origin, session: d.sessionId, main: d.params.context.auxData?.isDefault });
    if (d.method === "Runtime.executionContextDestroyed") contexts = contexts.filter((c) => c.id !== d.params.executionContextId || c.session !== d.sessionId);
    if (d.method === "Runtime.executionContextsCleared") contexts = contexts.filter((c) => c.session !== d.sessionId);
    if (d.method === "Target.attachedToTarget") void cdp("Runtime.enable", {}, d.params.sessionId);
    if (d.method === "Target.detachedFromTarget") contexts = contexts.filter((c) => c.session !== d.params.sessionId);
  };
  await cdp("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await cdp("Runtime.enable");
}
const cdp = (method, params = {}, sessionId) => new Promise((ok) => { const id = ++seq; waiting.set(id, ok); setTimeout(() => { if (waiting.delete(id)) ok({}); }, 8000); try { ws.send(JSON.stringify({ id, method, params, sessionId })); } catch { ok({}); } });
const run = async (expression, c) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, ...(c ? { contextId: c.id } : {}) }, c?.session)).result?.result?.value;
const ask = (e) => run(e);
async function suno() {
  const c = contexts.filter((x) => x.origin === "https://suno.com" && x.main).pop();
  if (!c) return null;
  const v = await run(`(() => { const m = [...document.querySelectorAll("audio,video")].filter((x) => x.duration > 0 || !x.paused).sort((a, b) => (b.duration || 0) - (a.duration || 0)); const a = m.find((x) => !x.paused) ?? m[0]; return { on: !!a && !a.paused && a.readyState > 2, t: a ? a.currentTime : 0, d: Number.isFinite(a?.duration) ? a.duration : 0 }; })()`, c);
  return v ? { ...v, at: Date.now() } : null;
}
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await f(); if (v) return { v, ms: Date.now() - t0 }; await sleep(300); } return null; };
const box = () => ask(`document.querySelectorAll(".oa-dock iframe").length`);
/** What the phone knows about one of ONUS's two players: 3 is playing, 2 paused, 0 not there. */
const session = (tag) => { const part = sh("dumpsys media_session").split(/\n(?=    \S.*\(userId=)/).find((p) => (tag === "box" ? /^    ONUS box /.test(p) : /^    \S.*com\.spottventures\.onus\/.*\(userId=/.test(p) && !/^    ONUS box /.test(p))) ?? ""; return Number(part.match(/state=PlaybackState \{state=(?:[A-Z_]*\()?(\d+)/)?.[1] ?? 0); };
const service = (name) => new RegExp(`${name}[\\s\\S]{0,1500}?isForeground=true`).test(sh(`dumpsys activity services ${PKG}`));
const noteShown = () => /pkg=com\.spottventures\.onus[^\n]*id=7101/.test(sh("dumpsys notification --noredact")) || /onus_box/.test(sh("dumpsys notification --noredact").split("mArchive")[0].split("Notification List:")[1]?.split("\n  \n")[0] ?? "");
const frozen = () => { const p = sh(`dumpsys activity processes ${PKG}`); return /isFrozen=true|mIsFrozen=true|frozen=true/.test(p); };

let origin = [0, 0];
function webBox() {
  const trail = [];
  for (const line of sh(`dumpsys activity ${PKG}/.MainActivity`).split("\n")) {
    const m = line.match(/^(\s+)\S+\{\S+ \S+ \S+ (-?\d+),(-?\d+)-(-?\d+),(-?\d+)/); if (!m) continue;
    const [deep, l, t] = [m[1].length, +m[2], +m[3]];
    while (trail.length && trail.at(-1)[0] >= deep) trail.pop();
    const [x, y] = trail.length ? [trail.at(-1)[1] + l, trail.at(-1)[2] + t] : [l, t];
    trail.push([deep, x, y]); if (line.includes("id/webview")) return [x, y];
  }
  return [0, 0];
}
/** Another app's "isn't responding" box on a slow simulated phone covers ONUS: press Wait. */
function clear() {
  if (!/Application Not Responding|isn't responding/.test(sh("dumpsys window windows"))) return;
  sh("uiautomator dump /sdcard/w.xml"); const m = sh("cat /sdcard/w.xml").match(/text="Wait"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  if (m) { note("pressed Wait on another app's box"); sh(`input tap ${(+m[1] + +m[3]) / 2} ${(+m[2] + +m[4]) / 2}`); }
}
async function tap(find) {
  clear();
  const at = await ask(`(() => { const b = ${find}; if (!b) return null; b.scrollIntoView({ block: "center" }); return new Promise((ok) => setTimeout(() => { const r = b.getBoundingClientRect(); ok([(r.x + r.width * 0.3) * devicePixelRatio, (r.y + r.height / 2) * devicePixelRatio]); }, 400)); })()`);
  if (!at) { note(`could not tap ${find}`); return false; }
  origin = webBox();
  sh(`input tap ${Math.round(at[0] + origin[0])} ${Math.round(at[1] + origin[1])}`);
  return true;
}
const inBox = async () => { const r = await ask(`(() => { const r = document.querySelector(".oa-dock iframe").getBoundingClientRect(); return [r.x, r.y, devicePixelRatio]; })()`); origin = webBox(); const c = contexts.filter((x) => x.origin === "https://suno.com" && x.main).pop(); const b = await run(`(() => { const r = document.querySelector("button").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`, c); sh(`input tap ${Math.round((r[0] + b[0]) * r[2] + origin[0])} ${Math.round((r[1] + b[1]) * r[2] + origin[1])}`); };
const go = async (path) => { await ask(`history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, "", ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent("popstate", { state: history.state }))`); await sleep(2500); };
const embedRow = (i) => `document.querySelectorAll('main .oa-row[data-embed] .oa-main')[${i}]`;
const fileRow = `[...document.querySelectorAll('main .oa-row:not([data-embed]) .oa-main')].find((x) => /^Play /.test(x.getAttribute("aria-label") ?? ""))`;

const home = () => sh("input keyevent KEYCODE_HOME");
const front = async () => { sh("input keyevent KEYCODE_WAKEUP"); sh("wm dismiss-keyguard"); sh(`am start -n ${PKG}/.MainActivity`); await sleep(4000); };
const press = (what) => sh(`cmd media_session dispatch ${what}`);
/** Seconds of song lost between two looks. The song starts over at its end, so only the place in it counts. */
const lost = (a, b) => { if (!a || !b || !a.d) return NaN; const should = (a.t + (b.at - a.at) / 1000) % a.d; let gap = should - b.t; if (gap < -a.d / 2) gap += a.d; if (gap > a.d / 2) gap -= a.d; return gap; };
/** `ms` away from the app, with a look at the phone's own word every 20 seconds and none at the page, which could keep it awake. */
async function away(name, leave, ms) {
  const a = await suno(); leave();
  const t0 = Date.now(); let quiet = null, ice = null;
  while (Date.now() - t0 < ms) {
    await sleep(Math.min(20000, ms - (Date.now() - t0)));
    if (ice === null && frozen()) ice = Math.round((Date.now() - t0) / 1000);
    if (quiet === null && !sounds()) quiet = Math.round((Date.now() - t0) / 1000);
  }
  const b = await suno(); const l = lost(a, b);
  const ok = Boolean(b?.on && Math.abs(l) < 4 && ice === null);
  say(name, ok, `${Math.round((Date.now() - t0) / 1000)} s away, ${b ? `at ${b.t.toFixed(0)} of ${b.d.toFixed(0)} s, ${l.toFixed(1)} s lost` : "no answer from the page"}, box ${session("box")}, service ${service("BoxService")}${ice === null ? "" : `, frozen by Android at ${ice} s`}${quiet === null ? "" : `, silent at ${quiet} s`}`);
  return ok;
}
/** Any player of ONUS that sounds, by Android's own list. */
const uid = () => sh(`dumpsys package ${PKG}`).match(/(?:userId|appId)=(\d+)/)?.[1];
let myUid = null;
const sounds = () => { myUid ??= uid(); return new RegExp(`u/pid:${myUid}/\\d+[^\\n]*state:started`).test(sh("dumpsys audio")); };

async function finish() {
  if (failed) { const why = sh(`dumpsys activity exit-info ${PKG}`); writeFileSync(`${out}/exit-info.txt`, why); for (const l of why.split("\n").filter((x) => /reason=|description=/.test(x)).slice(0, 8)) note(`earlier end of ONUS: ${l.trim().slice(0, 220)}`); }
  const crash = sh("logcat -b crash -d"); if (crash.includes(`Process: ${PKG}`)) { failed++; note("the app crashed"); writeFileSync(`${out}/crash.txt`, crash); }
  writeFileSync(`${out}/log.txt`, sh("logcat -d -v time -s OnusBox:V OnusPlayer:V OtherSound:V chromium:E AndroidRuntime:E ActivityManager:I MediaFocusControl:V AS.AudioService:V").slice(-90000));
  writeFileSync(`${out}/sound.txt`, sh("dumpsys audio").slice(0, 60000));
  const web = sh("dumpsys webviewupdate").match(/Current WebView package[^\n]*?(\d+\.[\d.]+)/)?.[1];
  writeFileSync(`${out}/results.md`, `## ${kind}: Android ${sh("getprop ro.build.version.release").trim()}, web view ${web}\n\n| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n\n${notes.map((x) => `- ${x}`).join("\n")}\n`);
  process.exit(failed ? 1 : 0);
}

process.on("unhandledRejection", async (e) => { say("the check itself", false, String(e).slice(0, 200)); await finish(); });
process.on("uncaughtException", async (e) => { say("the check itself", false, String(e).slice(0, 200)); await finish(); });

/* ---- the run ---- */
adb("root"); await sleep(4000); adb("wait-for-device");
sh("locksettings set-disabled false"); sh("svc power stayon false"); sh("settings put system screen_off_timeout 1800000"); sh("settings put global hide_error_dialogs 1"); sh("logcat -G 8M");
adb("reverse", "tcp:4173", "tcp:4173");
note(adb("install", "-r", apk).trim().split("\n").pop()); note(adb("install", "-r", other).trim().split("\n").pop());
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
quietOldWebView(sh);
// A simulated phone can doze off while it is being set up. ONUS then opens behind a dark lock screen, where no finger reaches it.
const lit = () => /mWakefulness=Awake/.test(sh("dumpsys power")) && !/mDreamingLockscreen=true|isKeyguardShowing=true/.test(sh("dumpsys window"));
const wake = async () => { for (let i = 0; i < 5 && !lit(); i++) { sh("input keyevent KEYCODE_WAKEUP"); sh("wm dismiss-keyguard"); await sleep(2000); } return lit(); };
if (!(await wake())) note("the simulated phone would not wake up");
sh(`am start -W -n ${PKG}/.MainActivity`);
const opened = Date.now(); let there = false;
while (!there && Date.now() - opened < 150000) { await sleep(5000); there = await connect().then(() => true, () => false); }
if (!there) { picture("not-open"); say("The app opens", false); await finish(); }
await sleep(6000);
if (!lit()) { note("the screen had gone dark"); if (!(await wake())) { picture("dark"); say("the simulated phone is awake", false); await finish(); } }
await ask(`localStorage.setItem("onus.noTrack", "1")`);
await go("/explore?tab=new");
if (!(await until(() => ask(`document.querySelectorAll("main .oa-row").length`), 40000))) { picture("no-list"); say("a list of songs", false); await finish(); }
await sleep(3000);
const start = async (i) => {
  // The list still moves while it loads on a slow simulated phone, so a finger can miss.
  await until(() => ask(`!!${embedRow(i)}`), 30000);
  const old = await ask(`document.querySelector(".oa-dock iframe")?.src ?? ""`);
  for (let go = 1; go < 5; go++) { await tap(embedRow(i)); if (await until(async () => { const now = await ask(`document.querySelector(".oa-dock iframe")?.src ?? ""`); return now && now !== old; }, 6000)) break; note(`finger ${go} missed song ${i + 1}`); }
  await sleep(1500); const hit = await until(async () => { const s = await suno(); return s?.on && s.t > 0.5 && s; }, 60000); say(`Song ${i + 1} without a file starts`, Boolean(hit), hit ? (hit.v.d ? `${hit.v.d.toFixed(0)} s long` : "its length is not told") : ""); await sleep(3000); return hit; };
const ms = Number(minutes) * 60000;
const SLEEP = () => { sh("input keyevent KEYCODE_SLEEP"); sh("dumpsys battery unplug"); sh("dumpsys deviceidle enable all"); sh("dumpsys deviceidle force-idle deep"); };
const AWAKE = () => { sh("dumpsys deviceidle unforce"); sh("dumpsys battery reset"); };

if (kind === "away") {
  await start(0); picture("playing");
  await away("Home, another app in front", home, ms);
  sh("cmd statusbar expand-notifications"); await sleep(2500); picture("notification"); sh("cmd statusbar collapse"); await sleep(1000);
  say("The notification is there", session("box") === 3 && service("BoxService"), `box ${session("box")}`);
  await front(); say("Back in ONUS it plays on", (await suno())?.on === true && (await box()) === 1); picture("back");
}

if (kind === "asleep" || kind === "long") {
  await start(0);
  const ok = await away("Screen off, the phone asleep", SLEEP, ms);
  note(`asleep: ${sh("dumpsys deviceidle get deep").trim()}`);
  AWAKE(); sh("input keyevent KEYCODE_WAKEUP"); await sleep(6000); picture("lock-screen");
  if (ok) { press("pause"); await sleep(2500); say("Pause on the lock screen", (await suno())?.on === false && session("box") === 2, `box ${session("box")}`); picture("lock-screen-paused"); press("play"); await sleep(3000); say("Play on the lock screen", (await suno())?.on === true && session("box") === 3, `box ${session("box")}`); }
  await front(); say("Back in ONUS it plays on", (await suno())?.on === true);
}

if (kind === "hands") {
  await start(0); home(); await sleep(15000);
  const on = async () => (await suno())?.on;
  press("pause"); await sleep(2000); const at = (await suno())?.t; say("Pause from outside", (await on()) === false && session("box") === 2, `box ${session("box")}`);
  await sleep(45000); say("It stays paused", (await on()) === false && session("box") === 2, `box ${session("box")}, service ${service("BoxService")}`);
  sh("cmd statusbar expand-notifications"); await sleep(2500); picture("paused-notification"); sh("cmd statusbar collapse"); await sleep(1000);
  press("play"); await sleep(3000); { const s = await suno(); say("Play from outside, from the same place", s?.on === true && Math.abs(s.t - at) < 6 && session("box") === 3, `paused at ${at?.toFixed(1)}, now ${s?.t.toFixed(1)}`); }

  sh("am broadcast -a android.media.AUDIO_BECOMING_NOISY"); await sleep(2500); say("Headphones out: it pauses", (await on()) === false && session("box") === 2, `box ${session("box")}`);
  press("play"); await sleep(3000); say("and plays again when asked", (await on()) === true);

  adb("emu", "gsm", "call", "5551234"); await sleep(6000); const ring = await on(); adb("emu", "gsm", "accept", "5551234"); await sleep(40000); const talk = await on(); picture("call"); adb("emu", "gsm", "cancel", "5551234"); await sleep(8000);
  say("A call: quiet during it, on again after", talk === false && (await on()) === true && session("box") === 3, `ringing ${ring}, talking ${talk}, after ${await on()}, box ${session("box")}, service ${service("BoxService")}`);

  sh("am start -n test.othersound/.Main --ei seconds 20 --ez moment true"); await sleep(9000); const during = await on(); await sleep(20000);
  say("Another app speaks for a moment: on again after", during === false && (await on()) === true && session("box") === 3 && service("BoxService"), `during ${during}, after ${await on()}, box ${session("box")}`);

  sh("am start -n test.othersound/.Main --ei seconds 8 --ez chirp true"); await sleep(4500); press("pause"); await sleep(9000); const hush = await on(); press("play"); await until(on, 12000); await sleep(1000);
  say("Paused during another app's chirp, played again after", hush === false && (await on()) === true && session("box") === 3, `paused ${hush === false}, after ${await on()}, box ${session("box")}`);

  // In the app: Suno's own button, and the phone's idea of it.
  await front(); press("pause"); await sleep(2500); await inBox(); await sleep(3000); say("Paused outside, played again in the box", (await on()) === true && session("box") === 3, `box ${session("box")}`); picture("box-playing");
  await inBox(); await sleep(16000); say("Paused in the box: the phone hears of it", (await on()) === false && session("box") === 2, `box ${session("box")}`);
  await inBox(); await sleep(3000); say("Played in the box: the phone hears of it", (await on()) === true && session("box") === 3, `box ${session("box")}`);
  home(); await sleep(3000);

  sh("am start -n test.othersound/.Main --ei seconds 140"); await sleep(125000);
  say("Another app's music: ONUS gives way and lets go", (await on()) !== true && !service("BoxService") && session("box") !== 3, `box ${session("box")}, service ${service("BoxService")}`);
  sh("am force-stop test.othersound"); await front(); await sleep(1500); await inBox(); await sleep(4000);
  say("Back in ONUS, play in the box works", (await on()) === true && session("box") === 3 && service("BoxService"), `box ${session("box")}, service ${service("BoxService")}`);

  home(); await sleep(8000); press("stop"); await sleep(5000);
  say("Stop from outside: silent, box closed, nothing left", (await box()) === 0 && !service("BoxService") && session("box") === 0 && !sounds(), `boxes ${await box()}, box ${session("box")}, service ${service("BoxService")}, sounds ${sounds()}`);
  await front(); picture("after-stop"); await start(1); home(); await sleep(25000); say("The next song plays on too", (await on()) === true && session("box") === 3);
  // One song with a file takes over.
  await front(); for (const path of ["/explore?tab=trending", "/played", "/explore?tab=new"]) { await go(path); if (await until(() => ask(`!!${fileRow}`), 6000)) break; }
  await tap(fileRow); await sleep(8000); say("A song with a file takes over", (await box()) === 0 && session("file") === 3 && session("box") === 0 && !service("BoxService"), `file ${session("file")}, box ${session("box")}`);
}

if (kind === "first") {
  // The first song after a fresh install, twelve times: nothing of Suno's page is on the phone yet.
  let good = 0; const slow = [];
  for (let i = 0; i < 12; i++) {
    try { ws.close(); } catch { /* gone already */ }
    await wake(); sh(`pm clear ${PKG}`); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh(`am start -W -n ${PKG}/.MainActivity`);
    let up = false; const t0 = Date.now(); while (!up && Date.now() - t0 < 60000) { await sleep(3000); up = await connect().then(() => true, () => false); }
    await sleep(5000); await ask(`localStorage.setItem("onus.noTrack", "1")`); await go("/explore?tab=new"); await until(() => ask(`!!${embedRow(0)}`), 30000); await sleep(2000);
    for (let f = 0; f < 4; f++) { await tap(embedRow(0)); if (await until(() => box(), 5000)) break; }
    const hit = await until(async () => { const s = await suno(); return s?.on && s.t > 0.3; }, 30000);
    if (hit) { good++; slow.push((hit.ms / 1000).toFixed(1)); } else {
      const c = contexts.filter((x) => x.origin === "https://suno.com" && x.main).pop();
      note(`time ${i + 1} did not start: boxes ${await box()}, ${c ? await run(`JSON.stringify([...document.querySelectorAll("audio,video")].map((a) => ({ paused: a.paused, t: a.currentTime, d: a.duration, ready: a.readyState, net: a.networkState, err: a.error?.message ?? null, src: !!a.currentSrc }))) + " " + document.readyState`, c) : "Suno's page never came"}, box ${session("box")}`); picture(`no-first-${i + 1}`);
    }
  }
  say("The first song after a fresh install", good === 12, `${good} of 12 started, after ${slow.join(", ")} s`);
}

if (kind === "hurry") {
  // Left at once, before the song has sounded: with Home, and with the screen off. A phone only sleeps deeply much later.
  const dark = () => { sh("dumpsys battery unplug"); sh("input keyevent KEYCODE_SLEEP"); };
  for (const [name, i, leave] of [["Home right after the tap", 0, home], ["Screen off right after the tap", 1, dark], ["Screen off right after the tap, again", 2, dark]]) {
    await until(() => ask(`!!${embedRow(i)}`), 30000); const old = await ask(`document.querySelector(".oa-dock iframe")?.src ?? ""`);
    for (let f = 0; f < 4; f++) { await tap(embedRow(i)); if (await until(async () => { const now = await ask(`document.querySelector(".oa-dock iframe")?.src ?? ""`); return now && now !== old; }, 5000)) break; }
    const early = (await suno())?.on; leave(); await sleep(120000); const s = await suno();
    say(name, s?.on === true && session("box") === 3 && service("BoxService"), `sounded before leaving ${early === true}, after 120 s playing ${s?.on} at ${s?.t.toFixed(0)} s, box ${session("box")}, service ${service("BoxService")}`);
    if (leave !== home) AWAKE(); await front(); await tap(`document.querySelector('.oa-docks button')`); await sleep(3000);
  }
}

if (kind === "starts") {
  // How often one tap is enough: thirty taps, five songs in turn. A song that never starts gets a look at what its box says.
  let good = 0; const slow = [];
  for (let i = 0; i < 30; i++) {
    const old = await ask(`document.querySelector(".oa-dock iframe")?.src ?? ""`);
    for (let go = 0; go < 4; go++) { await tap(embedRow(i % 5)); if (await until(async () => { const now = await ask(`document.querySelector(".oa-dock iframe")?.src ?? ""`); return now && now !== old; }, 5000)) break; }
    const hit = await until(async () => { const s = await suno(); return s?.on && s.t > 0.3; }, 25000);
    if (hit) { good++; slow.push((hit.ms / 1000).toFixed(1)); } else {
      const c = contexts.filter((x) => x.origin === "https://suno.com" && x.main).pop();
      note(`tap ${i + 1} (song ${i % 5 + 1}) did not start: ${c ? await run(`JSON.stringify([...document.querySelectorAll("audio,video")].map((a) => ({ paused: a.paused, t: a.currentTime, d: a.duration, ready: a.readyState, net: a.networkState, err: a.error?.message ?? null, src: !!a.currentSrc }))) + " " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 80)`, c) : "Suno's page never came"}, box ${session("box")}`); picture(`no-start-${i + 1}`);
    }
  }
  say("Thirty taps, thirty songs", good === 30, `${good} of 30 started, after ${slow.join(", ")} s`);
}

if (kind === "end") {
  // The shortest of the first songs, so its end comes soon.
  await start(0); let s = await suno();
  for (let i = 1; i < 8 && s && !(s.d > 0 && s.d < 100); i++) { await start(i); s = (await suno()) ?? s; }
  home(); const wait = Math.max(0, (s.d - s.t) * 1000) + 25000; note(`waiting ${Math.round(wait / 1000)} s for the end of a ${Math.round(s.d)} s song`); await sleep(wait);
  const e = await suno(); note(`at its end, off the screen: ${e?.on ? `it started over and is at ${e.t.toFixed(0)} s` : `it stopped at ${e?.t.toFixed(0)} s`}, box ${session("box")}`);
  say("At the end the phone and the player agree", (e?.on === true) === (session("box") === 3), `player ${e?.on}, box ${session("box")}`);
  await front(); await start(8 % 9); home(); await sleep(5000);
  const task = sh("dumpsys activity activities").match(new RegExp(`Task\\{\\S+ #(\\d+)[^\\n]*${PKG}`))?.[1];
  const before = sounds(); note(sh(`am stack remove ${task}`).trim() || `task ${task} removed`); await sleep(6000);
  say("ONUS swiped away: the song stops, nothing left", before && !sounds() && !service("BoxService") && session("box") === 0, `sounded before ${before}, after ${sounds()}, service ${service("BoxService")}, box ${session("box")}`); picture("swiped-away");
  sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(15000); say("ONUS opens again", /MainActivity/.test(sh("dumpsys activity activities").match(/ResumedActivity[^\n]*/)?.[0] ?? "")); picture("opened-again");
}

if (kind === "file") {
  // Only the phone's own player and Android's list of sounds are asked: the page may sleep, that player may not.
  const many = () => ask(`JSON.parse(localStorage.getItem("onus:app-queue") ?? "{}").list?.length ?? 0`);
  for (const path of ["/explore?tab=trending", "/explore?tab=trending", "/played", "/explore?tab=new"]) { await go(path); await sleep(5000); if (!(await until(() => ask(`!!${fileRow}`), 15000))) continue; await tap(fileRow); if ((await until(() => session("file") === 3, 20000)) && (await until(async () => (await many()) > 3, 8000))) break; }
  say("A song with a file, not saved on the phone, starts", session("file") === 3 && (await many()) > 3, `${await many()} songs in line`);
  const place = async () => JSON.parse((await ask(`JSON.stringify({ i: JSON.parse(localStorage.getItem("onus:app-queue") ?? "{}").index, of: JSON.parse(localStorage.getItem("onus:app-queue") ?? "{}").list?.length, at: Number(localStorage.getItem("onus:app-queue-at")) })`)) ?? "null");
  for (const [name, leave] of [["Home, another app in front", home], ["Screen off, the phone asleep", SLEEP]]) {
    const a = await place(); leave(); const t0 = Date.now(); let quiet = 0, looks = 0;
    while (Date.now() - t0 < Math.min(ms, 300000)) { await sleep(20000); looks++; if (!sounds()) quiet++; }
    const st = session("file"); if (leave === SLEEP) AWAKE(); await front(); await sleep(8000); const b = await place();
    say(name, st === 3 && quiet <= 1 && Boolean(b) && (b.i !== a.i || b.at > a.at + 60), `${Math.round((Date.now() - t0) / 1000)} s away, silent at ${quiet} of ${looks} looks, from song ${a?.i} of ${a?.of} at ${a?.at} s to song ${b?.i} at ${b?.at} s, phone ${st}`);
  }
}
await finish();
