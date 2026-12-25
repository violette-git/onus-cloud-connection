// Plays songs that have no file on ONUS in the running Android emulator, with real taps, and checks that:
//   one tap starts the song, it plays on while pages change and the phone folds, only one thing sounds at a time.
// Asks Suno's own player only whether it is playing and how far it is. Nothing is saved from it.
// Usage: node android-one-tap-play.mjs <apk> <out dir> <book|sizes>      (the web app is already on port 4173)
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
const [apk, out, kind] = process.argv.slice(2);
const PKG = "com.spottventures.onus";
mkdirSync(out, { recursive: true });
const rows = []; const notes = []; let failed = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (...a) => { try { return execFileSync("adb", a, { timeout: 60000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] }).toString().replace(/\r/g, ""); } catch (e) { return String(e.stdout ?? ""); } };
const sh = (c) => adb("shell", c);
const say = (name, ok, more = "") => { rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`); if (!ok) failed++; console.log(ok ? "pass" : "FAIL", name, more); };
const note = (t) => { notes.push(t); console.log("note:", t); };
let n = 0;
const picture = (name) => { try { writeFileSync(`${out}/${String(++n).padStart(2, "0")}-${name}.png`, execFileSync("adb", ["exec-out", "screencap", "-p"], { timeout: 30000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "ignore"] })); } catch { note(`no picture ${name}`); } };

/* ---- the page and the frames in it, over the web view's debugging door (debug builds only) ---- */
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
    if (d.method === "Runtime.executionContextCreated") contexts.push({ id: d.params.context.id, origin: d.params.context.origin, session: d.sessionId, frame: d.params.context.auxData?.frameId, main: d.params.context.auxData?.isDefault });
    if (d.method === "Runtime.executionContextDestroyed") contexts = contexts.filter((c) => c.id !== d.params.executionContextId || c.session !== d.sessionId);
    if (d.method === "Runtime.executionContextsCleared") contexts = contexts.filter((c) => c.session !== d.sessionId);
    if (d.method === "Target.attachedToTarget") void cdp("Runtime.enable", {}, d.params.sessionId);
    if (d.method === "Target.detachedFromTarget") contexts = contexts.filter((c) => c.session !== d.params.sessionId);
  };
  await cdp("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  await cdp("Runtime.enable");
}
const cdp = (method, params = {}, sessionId) => new Promise((ok) => { const id = ++seq; waiting.set(id, ok); setTimeout(() => { if (waiting.delete(id)) ok({}); }, 8000); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const run = async (expression, c) => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, ...(c ? { contextId: c.id } : {}) }, c?.session)).result?.result?.value;
const ask = (e) => run(e);
/** Suno's player in the app right now: playing, seconds in, and a mark that a reloaded frame would lose. */
async function suno() {
  const c = contexts.filter((x) => x.origin === "https://suno.com" && x.main).pop();
  if (!c) return null;
  const v = await run(`(() => { const m = [...document.querySelectorAll("audio,video")].filter((x) => x.duration > 0 || !x.paused); const a = m.find((x) => !x.paused) ?? m[0]; window.__mark ??= Math.random(); return { on: !!a && !a.paused && a.readyState > 2, t: a ? a.currentTime : 0, mark: window.__mark, song: location.pathname.split("/").pop() }; })()`, c);
  return v ?? null;
}
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = await f(); if (v) return { v, ms: Date.now() - t0 }; await sleep(300); } return null; };
const frames = () => ask(`document.querySelectorAll(".oa-dock iframe").length`);
/** The phone's own player: 3 is playing, 2 paused. */
const phone = () => { const t = sh("dumpsys media_session"); const part = t.split(/\n(?=    \S.*\(userId=)/).find((p) => /^    \S.*com\.spottventures\.onus\/.*\(userId=/.test(p)) ?? ""; return Number(part.match(/state=PlaybackState \{state=(?:[A-Z_]*\()?(\d+)/)?.[1] ?? 0); };

/* ---- fingers ---- */
let box = [0, 0];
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
/** A finger on one element, the way a listener does it. False when it isn't there or something lies on top. */
async function tap(find, part = "") {
  const at = await ask(`(() => { const b = ${find}; if (!b) return null; b.scrollIntoView({ block: "center" }); return new Promise((ok) => setTimeout(() => { const r = b.getBoundingClientRect(); const x = r.x + r.width * ${part === "left" ? 0.3 : 0.5}, y = r.y + r.height / 2; const top = document.elementFromPoint(x, y); ok(b.contains(top) || top?.contains(b) ? [x * devicePixelRatio, y * devicePixelRatio] : ["covered by", top?.outerHTML?.slice(0, 120)]); }, 400)); })()`);
  if (!at || typeof at[0] !== "number") { note(`could not tap ${find}: ${JSON.stringify(at)}`); return false; }
  box = webBox();
  sh(`input tap ${Math.round(at[0] + box[0])} ${Math.round(at[1] + box[1])}`);
  return true;
}
const go = async (path) => { await ask(`(() => { const a = [...document.querySelectorAll("a")].find((x) => x.getAttribute("href") === ${JSON.stringify(path)}); if (a) a.click(); else { history.pushState({ idx: (history.state?.idx ?? 0) + 1 }, "", ${JSON.stringify(path)}); dispatchEvent(new PopStateEvent("popstate", { state: history.state })); } })()`); await sleep(2500); };
const listed = (sel) => until(() => ask(`document.querySelectorAll(${JSON.stringify(sel)}).length`), 40000);
const embedRow = (i) => `document.querySelectorAll('main .oa-row[data-embed] .oa-main')[${i}]`;
const fileRow = `[...document.querySelectorAll('main .oa-row:not([data-embed]) .oa-main')].find((x) => /^Play /.test(x.getAttribute("aria-label") ?? ""))`;

let last = null, lastAt = 0;
let firstPid = null;
/** The app closed under us: keep everything Android says about why, and stop here. */
async function stillOpen(name) {
  const pid = sh(`pidof ${PKG}`).trim(); firstPid ??= pid;
  if (pid && pid === firstPid) return;
  say(`The app stays open (${name})`, false, pid ? "it was started again" : "it closed");
  writeFileSync(`${out}/why-exit-info.txt`, sh(`dumpsys activity exit-info ${PKG}`));
  writeFileSync(`${out}/why-crash.txt`, sh("logcat -b crash -d"));
  writeFileSync(`${out}/why-log.txt`, sh("logcat -b all -d -v time").split("\n").filter((l) => /onus|lowmemorykiller|lmkd|am_|webview|chromium|sandboxed|Render|tombstone|DEBUG|FATAL|AudioFlinger.*died/i.test(l)).slice(-1500).join("\n"));
  writeFileSync(`${out}/why-memory.txt`, sh("cat /proc/meminfo; dumpsys activity processes | grep -i lru | head -60"));
  picture("closed-app"); await finish();
}
/** Still the same frame, still playing, and as far along as the clock says. */
async function plays(name, shot = true) {
  await stillOpen(name);
  const s = await suno(); const now = Date.now();
  const same = Boolean(s && last && s.mark === last.mark);
  const lost = s && last ? (now - lastAt) / 1000 - (s.t - last.t) : NaN;
  say(name, Boolean(s?.on && same && Math.abs(lost) < 2.5), s ? `${await ask("location.pathname")}, at ${s.t.toFixed(1)} s, ${lost.toFixed(1)} s lost${same ? "" : ", the player was loaded again"}` : "no player");
  last = s; lastAt = now;
  if (shot) picture(name.replace(/\W+/g, "-").toLowerCase());
}
async function startsWith(name, press) {
  await stillOpen(name);
  const before = (await suno())?.mark;
  const ok = await press(); const t0 = Date.now();
  if (name === "Tap another song") { await sleep(500); picture("opening"); }
  const hit = ok && (await until(async () => { const s = await suno(); return s?.on && s.t > 0.2 && s.mark !== before && s; }, 20000));
  say(name, Boolean(hit), hit ? `one tap, sound after ${((Date.now() - t0) / 1000).toFixed(1)} s` : "no sound 20 s after the tap");
  last = await suno(); lastAt = Date.now();
  picture(name.replace(/\W+/g, "-").toLowerCase());
  return Boolean(hit);
}

async function finish() {
  const crash = sh("logcat -b crash -d"); if (crash.includes(`Process: ${PKG}`)) { failed++; note("the app crashed"); writeFileSync(`${out}/crash.txt`, crash); }
  writeFileSync(`${out}/log.txt`, sh("logcat -d -v time -s Capacitor/Console:V chromium:E OnusPlayer:V AndroidRuntime:E").slice(-60000));
  const web = sh("dumpsys webviewupdate").match(/Current WebView package[^\n]*?(\d+\.[\d.]+)/)?.[1];
  writeFileSync(`${out}/results.md`, `## ${kind}: Android ${sh("getprop ro.build.version.release").trim()}, web view ${web}\n\n| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n\n${notes.map((x) => `- ${x}`).join("\n")}\n`);
  process.exit(failed ? 1 : 0);
}

/* ---- the run ---- */
sh("svc power stayon true"); sh("settings put global hide_error_dialogs 1"); sh("settings put system accelerometer_rotation 0");
adb("reverse", "tcp:4173", "tcp:4173");
adb("install", "-r", apk);
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
if (kind === "book") { adb("emu", "unfold"); await sleep(2000); }
sh(`am start -W -n ${PKG}/.MainActivity`);
// A slow emulator can take a while to install and open the app: look until its page answers, and say how long.
const opened = Date.now(); let there = false;
while (!there && Date.now() - opened < 120000) { await sleep(5000); there = await connect().then(() => true, () => false); }
note(`the app's page answered after ${Math.round((Date.now() - opened) / 1000)} s`);
if (!there) { picture("not-open"); note(sh("dumpsys activity activities").split("\n").filter((l) => /ResumedActivity/.test(l)).slice(0, 2).join(" ")); say("The app opens", false, sh(`pm path ${PKG}`).trim() || "not installed"); await finish(); }
await sleep(6000);
// These plays are a test: keep them out of ONUS's counts.
await ask(`localStorage.setItem("onus.noTrack", "1")`);
await go("/explore?tab=new");
if (!(await listed("main .oa-row[data-embed]"))) { picture("no-list"); say("a list with songs that have no file", false); await finish(); }
await ask("window.__page = 1");

await startsWith("Tap a song in a list", () => tap(embedRow(0), "left"));
for (const [name, path] of [["Library", "/library"], ["Community", "/community"], ["You", "/you"], ["Listen", "/"], ["Chat", "/chat"], ["Explore again", "/explore?tab=new"]]) { await go(path); await plays(`Move to ${name}`); }
await listed("main .oa-row[data-embed]");

if (kind === "book") {
  const states = sh("cmd device_state print-states");
  const posture = async (name, words, open) => { const want = states.split("\n").find((l) => l.includes(`name='${name}'`))?.match(/identifier=(\d+)/)?.[1]; sh("cmd device_state state reset"); adb("emu", ...words); await sleep(2500); if (sh("cmd device_state print-state").match(/\d+/)?.[0] !== want) sh(`cmd device_state state ${want}`); sh("input keyevent KEYCODE_WAKEUP"); sh("wm dismiss-keyguard"); await sleep(4000); };
  await posture("CLOSED", ["fold"]); await plays("Close the fold");
  await posture("OPENED", ["unfold"]); await plays("Open the fold");
  await posture("HALF_OPENED", ["posture", "2"]); await plays("Half fold"); await posture("OPENED", ["unfold"]);
  sh("cmd window user-rotation lock 1"); await sleep(4000); await plays("Turn it on its side"); await go("/"); await plays("Listen on its side"); sh("cmd window user-rotation lock 0"); await sleep(3000);
} else {
  sh("wm size 948x1048"); sh("wm density 320"); await sleep(4000); await plays("A flip phone's outside screen"); await go("/"); await plays("Listen on the outside screen"); sh("wm size reset"); sh("wm density reset"); await sleep(4000);
  sh("cmd window user-rotation lock 1"); await sleep(4000); await plays("Turn it on its side"); await go("/"); await plays("Listen on its side"); sh("cmd window user-rotation lock 0"); await sleep(3000);
}
await go("/player"); await plays("Open the big player"); await go("/explore?tab=new"); await listed("main .oa-row[data-embed]");

// Suno's own pause button, with a finger.
const inBox = async (fx, fy) => { const r = await ask(`(() => { const r = document.querySelector(".oa-dock iframe").getBoundingClientRect(); return [r.x, r.y, r.width, r.height, devicePixelRatio]; })()`); box = webBox(); const c = contexts.filter((x) => x.origin === "https://suno.com" && x.main).pop(); const b = await run(`(() => { const r = document.querySelector("button").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`, c); sh(`input tap ${Math.round((r[0] + b[0]) * r[4] + box[0])} ${Math.round((r[1] + b[1]) * r[4] + box[1])}`); };
await inBox(); await sleep(1500); say("Pause in the small player", (await suno())?.on === false);
picture("paused");
await inBox(); await sleep(1500); say("Go on in the small player", (await suno())?.on === true);

await startsWith("Tap another song", () => tap(embedRow(1), "left"));
say("Only one player at a time", (await frames()) === 1);

// A song with a file takes over, and the other way round.
for (const path of ["/explore?tab=trending", "/played", "/explore?tab=new"]) { if (await until(() => ask(`!!${fileRow}`), 6000)) break; await go(path); }
if (await tap(fileRow, "left")) {
  const ok = await until(async () => phone() === 3 && (await frames()) === 0, 20000);
  say("A song with a file takes over", Boolean(ok), `phone's player ${phone()}, other players ${await frames()}`); picture("file-song");
  await sleep(3000); await go("/explore?tab=new"); await listed("main .oa-row[data-embed]");
  await startsWith("Back to a song without a file", () => tap(embedRow(0), "left"));
  await sleep(5000); say("The song with a file is quiet, and stays quiet", phone() !== 3 && (await suno())?.on === true, `phone's player ${phone()}`);
} else say("A song with a file takes over", false, "no such song in the list");

// The radio takes over, and the other way round.
await go("/"); await ask(`[...document.querySelectorAll(".oa-seg button")].find((b) => b.textContent.trim() === "Radio")?.click()`); await sleep(3000);
if (await tap(`document.querySelector('button.oa-go[aria-label="Tune in"]')`)) {
  const ok = await until(async () => phone() === 3 && (await frames()) === 0, 30000);
  say("The radio takes over", Boolean(ok), `phone's player ${phone()}, other players ${await frames()}`); picture("radio");
} else say("The radio takes over", false, "no Tune in button");
await go("/explore?tab=new"); await listed("main .oa-row[data-embed]");
await startsWith("From the radio to a song without a file", () => tap(embedRow(2), "left"));
await sleep(5000); say("The radio is quiet, and stays quiet", phone() !== 3 && (await suno())?.on === true, `phone's player ${phone()}`);

// Closing it, and the button on a song's own page.
await tap(`document.querySelector('.oa-docks button')`); await sleep(1200); say("Close the small player", (await frames()) === 0); picture("closed");
await tap(embedRow(3), "left"); await sleep(1500); await ask(`document.querySelector('.oa-docks a')?.click()`); await sleep(3000); await tap(`document.querySelector('.oa-docks button')`); await sleep(1500);
await startsWith("Play on a song's own page", () => tap(`document.querySelector('main button[aria-label*="loads the Suno player"]')`));
const labels = () => ask(`JSON.stringify([...document.querySelectorAll("main button[aria-label], .oa-mini button[aria-label]")].map((b) => b.getAttribute("aria-label")).filter((l) => /^(Play|Pause|Show the player for|Stop) /.test(l)))`);
say("The page points at the player", (await labels())?.includes("Show the player for"), await labels()); picture("suno-page-playing");
await inBox(); await sleep(1500); say("After a pause in Suno's box the page claims nothing", (await suno())?.on === false && !/"(Pause|Stop) /.test(await labels()), await labels()); picture("suno-page-paused");
await tap(`document.querySelector('main button[aria-label^="Show the player for"]')`); await sleep(250); say("The page's button lights up the player", await ask(`document.querySelector(".oa-dock")?.dataset.shown === ""`)); picture("suno-page-lit");

// A song with its own file: the small player, its row, its page and the phone's own controls say the same.
for (const path of ["/explore?tab=trending", "/played", "/explore?tab=new"]) { await go(path); if (await until(() => ask(`!!${fileRow}`), 6000)) break; }
const listPath = await ask("location.pathname + location.search"); const song = (await ask(`${fileRow}?.getAttribute("aria-label")`))?.replace(/^Play /, "").replace(/ by [^ ]+$/, "");
if (song && (await tap(fileRow, "left"))) {
  const row = `[...document.querySelectorAll("main .oa-row .oa-main")].find((b) => b.getAttribute("aria-label")?.replace(/^(Play|Pause) /, "").startsWith(${JSON.stringify(song)}))?.getAttribute("aria-label")`;
  const mini = `document.querySelector(".oa-mini")?.innerHTML.match(/aria-label="((?:Play|Pause)[^"]*)"/)?.[1]`;
  const all = async (where, word, state) => { const ok = await until(async () => { const p = await ask(where), m = await ask(mini); return p?.startsWith(word) && m?.startsWith(word) && phone() === state; }, 12000); return [Boolean(ok), `page "${await ask(where)}", small player "${await ask(mini)}", phone ${phone()}`]; };
  const miniPress = () => tap(`[...document.querySelectorAll(".oa-mini button")].find((b) => /^(Play|Pause)/.test(b.getAttribute("aria-label") ?? ""))`);
  const bigButton = `[...document.querySelectorAll("main button")].find((b) => b.getAttribute("aria-label") === "Play ${"$"}{T}" || b.getAttribute("aria-label") === "Pause ${"$"}{T}")`.replaceAll("${"+"T}", song.replace(/"/g, '\\"'));
  const pageWord = `${bigButton}?.getAttribute("aria-label")`;
  say("Own file: playing, on its row", ...(await all(row, "Pause", 3))); picture("file-row-playing");
  await miniPress(); say("Own file: paused in the small player, on its row", ...(await all(row, "Play", 2))); picture("file-row-paused");
  const id = await ask(`document.querySelector('.oa-mini a[href^="/songs/"]')?.getAttribute("href") ?? ""`) || `/songs/${JSON.parse((await ask(`localStorage.getItem("onus:app-queue")`)) ?? "{}").list?.[JSON.parse((await ask(`localStorage.getItem("onus:app-queue")`)) ?? "{}").index]?.id}`;
  await go(id); await until(() => ask(pageWord), 10000);
  say("Own file: paused, on its page", ...(await all(pageWord, "Play", 2))); picture("file-page-paused");
  await tap(bigButton); say("Own file: play from its page", ...(await all(pageWord, "Pause", 3))); picture("file-page-playing");
  await miniPress(); say("Own file: paused in the small player, on its page", ...(await all(pageWord, "Play", 2)));
  sh("cmd media_session dispatch play"); say("Own file: play from the phone's controls", ...(await all(pageWord, "Pause", 3)));
  sh("cmd media_session dispatch pause"); say("Own file: pause from the phone's controls", ...(await all(pageWord, "Play", 2)));
} else say("a song with its own file", false);

// How often one tap is enough.
await go("/explore?tab=new"); await listed("main .oa-row[data-embed]");
let good = 0; const times = [];
for (let i = 4; i < 10; i++) { if (!(await tap(embedRow(i), "left"))) continue; const t0 = Date.now(); const h = await until(async () => { const s = await suno(); return s?.on && s.t > 0.1 && s.mark !== last?.mark; }, 15000); if (h) { good++; times.push(((Date.now() - t0) / 1000).toFixed(1)); } else picture(`no-start-${i}`); last = await suno(); }
say("Six more songs, one tap each", good === 6, `${good} of 6 started, after ${times.join(", ")} s`);

// Not promised, only looked at: another app in front, and the screen off.
const away = async (name, leave, back) => { const a = await suno(), t = Date.now(); leave(); await sleep(20000); const b = await suno(); note(`${name} for 20 s: ${b ? `the song went on ${(b.t - a.t).toFixed(0)} s of ${((Date.now() - t) / 1000).toFixed(0)}` : "no answer"}`); back(); await sleep(4000); const c = await suno(); note(`after coming back: ${c?.on ? "playing" : "not playing"}`); };
await away("Another app in front", () => sh("input keyevent KEYCODE_HOME"), () => sh(`am start -n ${PKG}/.MainActivity`));
await away("Screen off", () => { sh("svc power stayon false"); sh("input keyevent KEYCODE_SLEEP"); }, () => { sh("input keyevent KEYCODE_WAKEUP"); sh("wm dismiss-keyguard"); });
say("The page was never loaded again", (await ask("window.__page")) === 1);
await finish();
