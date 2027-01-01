// Taps onus.social links on a simulated phone: before ONUS is installed, with it closed, and with it open. The phone
// itself asks the test address (link-check.onus-2rv.pages.dev) whether the app may open its links, as it will ask
// onus.social. The app's own pages come from this computer, with demo data. Saves pictures and results.md.
//   node android-app-links.mjs <onus.apk> <tapper.apk> <dist-mock> <out dir>
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { quietOldWebView } from "./android-old-webview.mjs";

const [apk, tapper, dist, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PKG = "com.spottventures.onus", CHROME = "com.android.chrome", HOST = "link-check.onus-2rv.pages.dev";
const adbRaw = (...a) => { try { return execFileSync("adb", a, { timeout: 90000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return Buffer.concat([e.stdout ?? Buffer.alloc(0), e.stderr ?? Buffer.alloc(0)]); } };
const sh = (c) => adbRaw("shell", c).toString();
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
let failed = 0;
const rows = [];
const note = (line) => (console.log("CHECK", line), rows.push(`- ${line}`));
const say = (ok, what, more = "") => { if (!ok) failed++; note(`${ok ? "PASS" : "FAIL"} ${what}${more ? `: ${String(more).replace(/\s+/g, " ").slice(0, 300)}` : ""}`); return ok; };
process.on("exit", () => writeFileSync(`${out}/results.md`, `## Links: ${sh("getprop ro.product.model").trim()}, Android ${sh("getprop ro.build.version.release").trim()}\n\n${rows.join("\n")}\n`));
process.on("uncaughtException", (e) => { say(false, "the check itself broke", e.stack); process.exit(1); });

/* ---------- the site ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
createServer((req, res) => {
  const url = new URL(req.url, "http://x"), path = decodeURIComponent(url.pathname);
  const answer = (status, type, body, more = {}) => (res.writeHead(status, { "content-type": type, "cache-control": "no-store", ...more }), res.end(body));
  // A short link (X's t.co) and a mail's confirm link: both send the browser on. And some other website with a link on it.
  if (path === "/go") return answer(302, "text/plain", "", { location: url.searchParams.get("to") });
  if (path === "/other") return answer(200, TYPES[".html"], `<!doctype html><meta name=viewport content="width=device-width"><title>Some other website</title><body style="margin:0"><a href="${url.searchParams.get("to").replace(/"/g, "&quot;")}" style="display:block;padding:30vh 10vw;font-size:40px">TAP THIS LINK</a>`);
  if (/^\/(api|radio)\//.test(path)) return answer(404, "application/json", "{}");
  const file = join(dist, path);
  if (path !== "/" && existsSync(file) && statSync(file).isFile()) return answer(200, TYPES[extname(file)] ?? "application/octet-stream", readFileSync(file));
  answer(200, TYPES[".html"], readFileSync(join(dist, "index.html"), "utf8"));
}).listen(4173);

/* ---------- the phone ---------- */
let ws, n = 0;
const wait = new Map();
const send = (method, params = {}, limit = 15) => Promise.race([new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), sleep(limit)]);
const val = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }))?.result?.value;
async function reach() {
  for (let i = 0; i < 15; i++) {
    await sleep(2);
    const pid = sh(`pidof ${PKG}`).trim();
    if (!pid) continue;
    adbRaw("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
    try {
      const page = (await (await fetch("http://localhost:9333/json")).json()).find((t) => t.type === "page");
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) wait.get(d.id)?.(d.result ?? d.error); };
      if (await val("document.readyState")) return true;
    } catch { /* not up yet */ }
  }
  return false;
}
const place = () => val("location.pathname+location.search+location.hash");
const text = async () => String((await val("document.body.innerText")) ?? "").replace(/\s+/g, " ");
const shot = (name) => { const p = adbRaw("exec-out", "screencap", "-p"); writeFileSync(`${out}/${name}.png`, p.subarray(Math.max(0, p.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))))); };
const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
const kill = (p = PKG) => { if (p === PKG) ws?.close(); sh(`am force-stop ${p}`); };
const front = () => /([\w.]+)\/[\w.]+/.exec(sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'"))?.[1] ?? "nothing";
const dump = () => { sh("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml"); return adbRaw("exec-out", "cat", "/sdcard/ui.xml").toString(); };
const nodes = () => [...dump().matchAll(/<node[^>]*>/g)].map(([t]) => { const a = (k) => (new RegExp(` ${k}="([^"]*)"`).exec(t)?.[1] ?? "").replace(/&amp;/g, "&"); const [x1, y1, x2, y2] = (a("bounds").match(/\d+/g) ?? [0, 0, 0, 0]).map(Number); return { text: a("text"), desc: a("content-desc"), x: (x1 + x2) / 2, y: (y1 + y2) / 2 }; });
async function tapOn(re, tries = 8) {
  for (let i = 0; i < tries; i++) {
    const all = nodes();
    const at = all.find((x) => re.test(x.text) || re.test(x.desc));
    if (at) { sh(`input tap ${at.x} ${at.y}`); return true; }
    // Chrome's welcome, and slow simulated phones that say their own home screen hangs.
    const past = all.find((x) => /^(Use without an account|Accept & continue|No thanks|Got it|Wait|Not now|More|Dismiss)$/i.test(x.text));
    if (past) sh(`input tap ${past.x} ${past.y}`);
    await sleep(1.5);
  }
  console.log("CHECK   not on the screen:", String(re), "but", nodes().map((x) => x.text || x.desc).filter(Boolean).join(" / ").slice(0, 300));
  return false;
}
/** Taps a link in another app and answers which app is in front after. */
async function tap(link, how = "plain", settle = 5) {
  sh(`am start -W -n test.linktapper/.Main --activity-clear-task -f 0x10008000 --es how ${how} --es link ${q(link)}`);
  await sleep(1);
  await tapOn(/^OPEN THE LINK$/i);
  await sleep(settle);
  // A slow simulated phone sometimes loses the tap itself.
  if (how !== "inside" && front() === "test.linktapper" && (await tapOn(/^OPEN THE LINK$/i, 1))) await sleep(settle);
  return front();
}
/** A song page takes ?via=share off its address by itself. */
const there = (at, path) => at === path || at === path.replace("?via=share", "");
/** The simulated Android 11 has a web view from 2020 that cannot draw ONUS at all. Phones update theirs. There only the address counts. */
const tooOld = () => sdk < 31;
const L = (path) => `https://${HOST}${path}`;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const demo = (/** @type {string} */ (readFileSync(join(process.cwd(), "scripts/mock-data.mjs"), "utf8")).match(/const uuid = .*/) ?? [""])[0];
const uuid = demo ? new Function(`${demo.replace(/^export /, "")}; return uuid;`)() : id;
const PAGES = [
  ["song", `/songs/${uuid(702)}?via=share`, /Night Bus Home/],
  ["radio", "/radio", /ONUS|radio/i],
  ["profile", "/u/demo_creator", /Demo Creator/i],
  ["playlist", `/playlists/${uuid(1101)}`, /late night/i],
  ["front page", "/", /./],
];

adbRaw("reverse", "tcp:4173", "tcp:4173");
const sdk = Number(sh("getprop ro.build.version.sdk"));
quietOldWebView(sh);
adbRaw("install", "-r", tapper);
sh("svc power stayon true; settings put global hide_error_dialogs 1");
// Without Chrome's welcome screens. A phone without root ignores this, and tapOn presses them away.
sh(`echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line; am set-debug-app --persistent ${CHROME}`);
note(`browser: ${sh(`dumpsys package ${CHROME} | grep -m1 versionName`).trim() || "no Chrome"}`);

/* ---------- not installed ---------- */
let seen = await tap(L("/songs/before"), "plain", 9);
await tapOn(/ONUS WEBSITE/, 5);
shot("0-not-installed");
say(seen === CHROME, "without the app, a link opens the website", seen);

/* ---------- the phone checks the address ---------- */
adbRaw("install", "-r", apk);
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
let state = "";
for (let i = 0; i < 24; i++) {
  await sleep(5);
  state = sdk >= 31 ? (new RegExp(`${HOST}: (.*)`).exec(sh(`pm get-app-links ${PKG}`))?.[1] ?? "").trim() : sh(`dumpsys package domain-preferred-apps | grep -A3 'Package: ${PKG}'`).replace(/\s+/g, " ");
  if (/^verified|: always/.test(state)) break;
  if (i === 8 && sdk >= 31) sh(`pm verify-app-links --re-verify ${PKG}`);
}
say(/^verified|: always/.test(state), "Android checked the address by itself and trusts the app with its links", state || "no answer");

/* ---------- closed ---------- */
for (const [what, path, words] of PAGES) {
  kill();
  seen = await tap(L(path));
  const up = await reach();
  await sleep(4);
  const at = up ? await place() : "no page", said = up ? await text() : "";
  shot(`1-closed-${what.replace(" ", "-")}`);
  say(seen === PKG && there(at, path) && (tooOld() || words.test(said)), `ONUS closed: a ${what} link opens it on that page`, `${seen} ${at} ${words.test(said) ? "" : said.slice(0, 150)}`);
}
for (const link of [`http://${HOST}/radio`, `https://${HOST}`]) {
  kill();
  seen = await tap(link);
  await reach();
  await sleep(3);
  say(seen === PKG && (await place()) === (link.endsWith("radio") ? "/radio" : "/"), `written as ${link.replace(HOST, "onus.social")}`, `${seen} ${await place()}`);
}

/* ---------- open ---------- */
kill();
sh(`am start -W -n ${PKG}/.MainActivity`);
await reach();
await sleep(5);
await val("window.__mark=1");
for (const [what, path, words] of PAGES) {
  seen = await tap(L(path));
  const at = await place(), said = await text(), same = (await val("window.__mark")) === 1;
  say(seen === PKG && there(at, path) && (tooOld() || (words.test(said) && same)), `ONUS open: a ${what} link goes to that page without loading ONUS again`, `${seen} ${at} ${same ? "" : "loaded again"}`);
}
seen = await tap(L(PAGES[0][1]));
const deep = await val("history.length");
seen = await tap(L(PAGES[0][1]));
say((await val("history.length")) === deep, "the same link twice does not pile up behind Back");
// A link to the website on a page of the app.
await val(`(()=>{const a=document.createElement("a");a.href=${JSON.stringify(L("/u/demo_creator"))};document.body.append(a);a.click()})()`);
await sleep(4);
say(front() === PKG && (await place()) === "/u/demo_creator" && (tooOld() || (await val("window.__mark")) === 1), "a website link on a page in the app stays in the app", `${front()} ${await place()}`);

/* ---------- what has to stay in the browser ---------- */
for (const [what, link] of [
  ["a sign-in return (Google, Discord)", L("/auth/callback?code=demo")],
  ["the app's own sign-in return page", L("/auth/app?code=demo")],
  ["a new password link", L("/reset#access_token=demo&type=recovery")],
  ["Settings, where Discord comes back", L("/settings")],
  ["the API page", L("/developers")],
  ["the API", L("/api/v1/songs")],
  ["the player for other websites", L("/embed/song/1")],
]) {
  kill(CHROME);
  seen = await tap(link);
  say(seen === CHROME, `${what} stays in the browser`, seen);
}
// Mails that confirm an account come back to an ordinary page, with the answer behind the #.
kill(CHROME);
seen = await tap(L("/songs/9#access_token=demo&refresh_token=demo&type=signup"), "plain", 7);
shot("2-confirmed-in-the-browser");
say(seen === CHROME && (await tapOn(/and a hash/, 5)), "a mail's confirm link that ends on a song page is handed to the browser whole", seen);
for (const [when, before] of [["ONUS open behind", () => kill(CHROME)], ["ONUS closed", () => (kill(CHROME), kill())], ["both open", () => sh("input keyevent 3")], ["again", () => kill(CHROME)], ["once more", () => sh("input keyevent 3")], ["ONUS closed, again", () => (kill(CHROME), kill())], ["Chrome closed, again", () => kill(CHROME)], ["both open, again", () => sh("input keyevent 3")]]) {
  before();
  sh("logcat -c");
  seen = await tap(`http://localhost:4173/go?to=${encodeURIComponent(L("/songs/8#access_token=demo&type=signup"))}`, "plain", 8);
  if (!say(seen === CHROME && (await tapOn(/songs\/8 and a hash/, 4)), `the same through the mail's own address, which sends the browser on (${when})`, seen)) {
    shot(`4-mail-${when.replace(/ /g, "-")}`);
    console.log(sh("logcat -d -v time | grep -E 'START u0|OnusLinks|ONUS|Displayed|BAL|Background activity|topResumed' | tail -40").replace(/access_token=\w+/g, "access_token=.."));
  }
}

/* ---------- a short link, which the website's address sends on (onus.social/222) ---------- */
const VOTE = `/versions/${uuid(1)}`;
for (const [when, before] of [["both closed", () => (kill(CHROME), kill())], ["ONUS open behind", () => kill(CHROME)], ["both open", () => sh("input keyevent 3")]]) {
  before();
  seen = await tap(L("/222"), "plain", 9);
  let at = "";
  if (seen === PKG) { ws?.close(); at = (await reach()) ? await place() : "no page"; }
  else if (await tapOn(new RegExp(`${VOTE}$`), 4)) at = VOTE;
  shot(`5-short-link-${when.replace(/ /g, "-")}`);
  say((seen === PKG || seen === CHROME) && at === VOTE, `a short link ends on the page it stands for (${when})`, `${seen === PKG ? "in the app" : "in the browser"} ${at}`);
}
kill();
seen = await tap(L(VOTE));
await reach();
say(seen === PKG && (await place()) === VOTE, "that page's own address opens in the app", `${seen} ${await place()}`);
await sleep(2);
await val(`(()=>{const a=document.createElement("a");a.href=${JSON.stringify(L("/222"))};document.body.append(a);a.click()})()`);
await sleep(9);
seen = front();
ws?.close();
const ended = seen === PKG ? ((await reach()) ? await place() : "no page") : (await tapOn(new RegExp(`${VOTE}$`), 4)) ? VOTE : "somewhere else";
say(ended === VOTE, "the short link tapped inside the app ends there too, never on a missing page", `${seen} ${ended}`);

/* ---------- the ways apps open links ---------- */
kill(CHROME);
kill();
seen = await tap(`http://localhost:4173/other?to=${encodeURIComponent(L("/radio"))}`, "plain", 6);
await tapOn(/TAP THIS LINK/);
await sleep(6);
say(front() === PKG, "a link on another website, in Chrome, opens the app", front());
for (const [what, link, how] of [
  ["Custom Tab (a browser tab inside an app)", L("/radio"), "custom"],
  ["Custom Tab with a short link that sends on, as X does", `http://localhost:4173/go?to=${encodeURIComponent(L("/radio"))}`, "custom"],
  ["short link handed to the phone", `http://localhost:4173/go?to=${encodeURIComponent(L("/radio"))}`, "plain"],
  ["an app's own small browser, as Instagram and Facebook have", L("/radio"), "inside"],
]) {
  kill(CHROME);
  kill();
  seen = await tap(link, how, 7);
  note(`SEEN ${what}: ${seen === PKG ? "opens the app" : seen === CHROME ? "stays in the browser tab" : seen === "test.linktapper" ? "stays inside that app" : seen}`);
}
shot("3-inside-another-app");

/* ---------- after ---------- */
kill();
await tap(L("/u/demo_creator"));
await reach();
sh("input keyevent 3");
await sleep(2);
sh(`am start -W -f 0x10100000 -a android.intent.action.VIEW -d ${q(L("/u/demo_creator"))} -n ${PKG}/.MainActivity`);
kill();
sh(`am start -W -f 0x10100000 -a android.intent.action.VIEW -d ${q(L("/u/demo_creator"))} -n ${PKG}/.MainActivity`);
await reach();
await sleep(4);
say((await place()) === "/", "opened again from the recent apps, an old link doesn't come back", await place());
adbRaw("uninstall", PKG);
kill(CHROME);
seen = await tap(L("/songs/after"), "plain", 6);
say(seen === CHROME, "after ONUS is removed, links open the website again", seen);
console.log(failed ? `CHECK ${failed} failed` : "CHECK all passed");
process.exit(failed ? 1 : 0);
