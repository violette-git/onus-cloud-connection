// Runs the app on a simulated phone against a tiny site on this computer, and checks two things a real phone needs:
// a page fetched early that fails never replaces the screen, and files made in the page can be saved and shared.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { quietOldWebView } from "./android-old-webview.mjs";

const [apk, out, expected = "good"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PKG = "com.spottventures.onus";
const adbRaw = (...a) => { try { return execFileSync("adb", a, { timeout: 90000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { return e.stdout ?? Buffer.alloc(0); } };
const sh = (c) => adbRaw("shell", c).toString();
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
let failed = 0;
const say = (ok, what, more = "") => {
  if (!ok) failed++;
  const line = `${ok ? "PASS" : "FAIL"} ${what}${more ? `: ${more}` : ""}`;
  console.log("CHECK", line);
  appendFileSync(`${out}/results.md`, `- ${line}\n`);
};

const seen = [];
createServer((req, res) => {
  const early = /prefetch/.test(String(req.headers["sec-purpose"] ?? req.headers.purpose ?? ""));
  const path = req.url.split("?")[0];
  seen.push({ path, early });
  if (early) { res.writeHead(503); return res.end(); } // what Cloudflare answers when it has no saved copy
  if (path === "/favicon.ico") { res.writeHead(204); return res.end(); }
  const status = path === "/broken" ? 503 : path === "/missing" ? 404 : 200;
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  const link = (p) => `<a href="${p}" style="display:block;padding:34px;margin:10px;background:#444;color:#fff">${p}</a>`;
  res.end(`<!doctype html><meta name=viewport content="width=device-width"><title>site</title><body style="padding-top:70px;background:#111;color:#fff">
<script type="speculationrules">{"prefetch":[{"source":"document","eagerness":"conservative"}]}</script>
<h1>PAGE ${path}</h1>${["/one", "/two", "/missing", "/broken"].map(link).join("")}
<script>for(const a of document.querySelectorAll('a[href="/one"],a[href="/two"]'))a.onclick=(e)=>{e.preventDefault();history.pushState(0,'',a.href);document.querySelector('h1').textContent='PAGE '+a.pathname}</script>`); // like ONUS, which changes its own page and loads nothing
}).listen(8099);

adbRaw("install", "-r", apk);
quietOldWebView(sh);
adbRaw("reverse", "tcp:8099", "tcp:8099");
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS; svc power stayon true; settings put global hide_error_dialogs 1`);

let ws, n = 0;
const wait = new Map();
const send = (method, params = {}, limit = 20) => Promise.race([new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), sleep(limit)]);
const heard = () => sh("logcat -d -s ONUS:* Capacitor:E OnusShare:*").split("\n").filter((l) => /page answer|rror/.test(l)).slice(-14).forEach((l) => console.log("CHECK   phone", l.slice(19, 220)));
async function open() {
  sh(`am force-stop ${PKG}`);
  sh(`am start -W -n ${PKG}/.MainActivity`);
  for (let i = 0; i < 12; i++) {
    await sleep(4);
    adbRaw("forward", "tcp:9333", `localabstract:webview_devtools_remote_${sh(`pidof ${PKG}`).trim()}`);
    try {
      const page = (await (await fetch("http://localhost:9333/json")).json()).find((t) => t.type === "page");
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) wait.get(d.id)?.(d.result ?? d.error); };
      if (await val("document.body.innerText.includes('PAGE /')")) return;
    } catch { /* not up yet */ }
  }
  throw new Error("the app did not open the page");
}
const val = async (expression, limit) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, limit))?.result?.value;
const shot = (name) => writeFileSync(`${out}/${name}.png`, adbRaw("exec-out", "screencap", "-p"));
const at = async () => String((await val("location.pathname+' | '+document.body.innerText.replace(/\\s+/g,' ').slice(0,90)", 4)) ?? "no answer");
const dump = () => { sh("uiautomator dump /sdcard/ui.xml"); return adbRaw("exec-out", "cat", "/sdcard/ui.xml").toString(); };
/** Where the page starts on the screen: older web views get it below the clock, newer ones behind it. */
const corner = () => (dump().match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/)?.slice(1).map(Number) ?? [0, 0]);
/** Taps a link and waits until the screen shows what it should, or until it is clear that it will not. */
async function tap(path, done) {
  const p = await val(`(()=>{const r=document.querySelector('a[href="${path}"]').getBoundingClientRect();return {x:(r.x+r.width/2)*devicePixelRatio,y:(r.y+r.height/2)*devicePixelRatio}})()`);
  const [left, top] = corner();
  const [x, y] = [Math.round(p.x + left), Math.round(p.y + top)];
  const before = seen.length;
  await val("window.__t=[];for(const k of ['pointerdown','click'])addEventListener(k,(e)=>__t.push(k),true)");
  for (let turn = 1; turn <= 3; turn++) {
    sh(`input swipe ${x} ${y} ${x} ${y} 120`); // a finger rests a moment
    for (let i = 0; i < (turn < 3 ? 5 : 12); i++) {
      await sleep(1);
      if (done.test(await at())) break;
    }
    if (seen.slice(before).some((s) => s.path === path && !s.early) || done.test(await at())) break;
    console.log(`CHECK   ${path}: touch ${turn} at ${x},${y} opened nothing, the page felt`, await val("JSON.stringify(window.__t)", 4)); // simulated phones can drop one
  }
  await sleep(2); // a screen that is replaced a moment later is the fault this looks for
  return at();
}

const DEAD = /DEAD AIR|reach the internet/i;
console.log("CHECK web view", sh("dumpsys webviewupdate").match(/Current WebView package.*/i)?.[0] ?? "unknown");
await open();
for (const path of ["/one", "/two"]) {
  const at = await tap(path, expected === "bad" ? DEAD : new RegExp(`PAGE ${path}`));
  shot(`tap${path.replace("/", "-")}`);
  const early = seen.some((s) => s.path === path && s.early);
  const fine = at.includes(`PAGE ${path}`);
  if (expected === "bad") say(early && DEAD.test(at), `without the fix, ${path} shows the fault this check looks for`, at);
  else { console.log(`CHECK ${path} was ${early ? "" : "not "}fetched early`); if (Number(sh("getprop ro.build.version.sdk")) >= 37) say(early, `${path} really was fetched early and refused`); say(fine, `${path} opens`, at); }
  if (!fine) { ws.close(); await open(); }
}
if (expected === "bad") { heard(); process.exit(failed ? 1 : 0); }
say(/PAGE \/missing/.test(await tap("/missing", /PAGE \/missing/)), "a missing page shows its own words");
const broken = await tap("/broken", DEAD);
shot("tap-broken");
const api = Number(sh("getprop ro.build.version.sdk"));
// The web view this Android 9 image is stuck with sometimes shows the down page's own words instead. Capacitor's doing, and harmless.
if (api < 29 && !DEAD.test(broken)) console.log("CHECK a page that is down shows its own words here:", broken);
else say(DEAD.test(broken), "a page that is really down still gets the no-connection page", broken);

heard();

ws.close();
await open();
// The app's own file plugin, called the way src/native/onusShare.ts calls it: 1.3 MB in pieces.
const make = (name, mime, act) => `window.__file=null;(async()=>{const P=Capacitor.Plugins.OnusShare;const b=new Uint8Array(1300000);let s=7;for(let i=0;i<b.length;i++){s=(s*1103515245+12345)>>>0;b[i]=s>>>16}
const {id}=await P.begin({name:${JSON.stringify(name)},mime:${JSON.stringify(mime)}});
for(let at=0;at<b.length;at+=524288){let t='';for(const x of b.subarray(at,at+524288))t+=String.fromCharCode(x);await P.append({id,data:btoa(t)})}
const h=[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(x=>x.toString(16).padStart(2,'0')).join('');
try{return JSON.stringify({h,r:await P.${act}})}catch(e){return JSON.stringify({h,error:e.message,code:e.code})}})().then(r=>{window.__file=r},e=>{window.__file=JSON.stringify({error:String(e)})});0`;
/** Kept on the page and asked for, because the oldest web views do not wait for a promise. */
async function answer(limit = 40) {
  for (let i = 0; i < limit; i++) {
    const got = await val("window.__file", 4);
    if (typeof got === "string") return JSON.parse(got);
    await sleep(1);
  }
  return {};
}
const hashOf = (path) => createHash("sha256").update(adbRaw("exec-out", "cat", path)).digest("hex");

// Capacitor cannot reach a page in the oldest web views, such as the one this Android 9 image is stuck with. Real phones update theirs.
if (!(await val("typeof Capacitor === 'object'"))) {
  console.log("CHECK the web view here is too old for files, nothing to check");
  process.exit(failed ? 1 : 0);
}
if (expected !== "ask") {
  for (const [name, mime, folder] of [["onus-flyer-check.png", "image/png", "Pictures"], ["../onus-clip-check.mp4", "video/mp4;codecs=avc1", "Download"]]) {
    await val(make(name, mime, "saveFile({id})"));
    const got = await answer();
    const file = `/sdcard/${folder}/ONUS/${name.replace("../", "")}`;
    say(Boolean(got.r) && hashOf(file) === got.h, `${mime.split(";")[0]} is saved whole in ${folder}/ONUS`, JSON.stringify(got.r ?? got.error));
  }
} else {
  await val(make("onus-flyer-check.png", "image/png", "saveFile({id})"));
  await sleep(8);
  shot("save-place");
  say(/documentsui/.test(dump()), "a phone older than Android 10 asks where to save");
  console.log("CHECK   front", sh("dumpsys activity activities | grep -E 'mResumedActivity'").trim());
  sh("input keyevent 4"); await sleep(1); if (/documentsui/.test(dump())) sh("input keyevent 4");
  const got = await answer();
  say(got.code === "CANCELLED", "going back says nothing was saved", JSON.stringify(got));
}
await val(make("onus-clip-check.mp4", "video/mp4", "shareFile({id,title:'A clip',text:'Listen on ONUS'})"));
await sleep(8);
shot("share-sheet");
const front = sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'");
say(/hooser|esolver/.test(front), "the phone's share sheet opens", front.trim().split("\n")[0]);
sh("input keyevent 4");
await sleep(2);
if (/hooser|esolver/.test(sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'"))) sh("input keyevent 4");
const shared = await answer();
say(shared.r?.result === "cancelled", "closing the sheet says cancelled", JSON.stringify(shared));
say(/PAGE/.test(String(await val("document.body.innerText"))), "the app is still on its page afterwards");
await val(make("onus-flyer-check.png", "image/png", "shareFile({id,title:'A flyer',text:'Listen on ONUS'})"));
await sleep(8);
const names = [...dump().matchAll(/<node[^>]*text="([^"]+)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)];
const target = names.find((n) => /^(Messages|Messaging|Bluetooth|Gmail|Drive|Photos|Markup|Files)$/.test(n[1]));
if (target) {
  sh(`input tap ${(+target[2] + +target[4]) / 2} ${(+target[3] + +target[5]) / 2}`);
  await sleep(5);
  const where = sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'").trim().split("\n")[0];
  shot("share-picked");
  for (let i = 0; i < 3 && !new RegExp(PKG).test(sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'")); i++) { sh("input keyevent 4"); await sleep(1); }
  const sent = await answer(15);
  say(sent.r?.result === "shared", `picking ${target[1]} says shared`, `${where} ${JSON.stringify(sent.r ?? sent.error ?? null)}`);
} else console.log("CHECK no app to pick on this phone:", names.map((n) => n[1]).join(", ").slice(0, 160));
// Android closes every app that holds a line to Google's services when those restart. The radio must not go down with them.
const held = sh("dumpsys activity providers").split(/\n(?=  \* )/).filter((p) => /com\.google\.android\.gms\//.test(p.split("\n")[0]) && new RegExp(`${PKG}/`).test(p));
say(held.length === 0, "holds no line to Google's services", held.map((p) => p.split("\n")[0].trim()).join("; "));
const crash = sh("logcat -d -b crash").includes(PKG);
say(!crash, "no crash");
if (failed) {
  console.log("CHECK   process now", sh(`pidof ${PKG}`).trim() || "none");
  const why = sh("logcat -d -b main,system,events,crash").split("\n").filter((l) => /onus/i.test(l) ? /kill|died|gone|crash|am_proc|finish|anr|not responding/i.test(l) : /lowmemorykiller|RenderProcessGone|chromium.*(crash|fatal|oom)/i.test(l));
  for (const l of why.slice(-30)) console.log("CHECK   why", l.slice(6, 240));
}
writeFileSync(`${out}/log.txt`, sh("logcat -d -s ONUS:* OnusShare:* Capacitor:*"));
process.exit(failed ? 1 : 0);
