// Shares songs to the app on a simulated phone, the way the Suno app and a file manager do, against the site built with
// demo data on this computer (never the live site): link, files and ZIP, from cold and while ONUS is open, signed in and
// not, and with an older site behind the app. Also picks files in the phone's own picker. Saves pictures and results.md.
//   node android-share-in.mjs <apk> <dist-mock> <out dir>
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { STORAGE_KEY, fakeSession } from "../../scripts/mock-data.mjs";

const [apk, dist, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PKG = "com.spottventures.onus";
const adbRaw = (...a) => { try { return execFileSync("adb", a, { timeout: 90000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return Buffer.concat([e.stdout ?? Buffer.alloc(0), e.stderr ?? Buffer.alloc(0)]); } };
const sh = (c) => adbRaw("shell", c).toString();
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
let failed = 0;
const rows = [];
const say = (ok, what, more = "") => {
  if (!ok) failed++;
  const line = `${ok ? "PASS" : "FAIL"} ${what}${more ? `: ${String(more).replace(/\s+/g, " ").slice(0, 400)}` : ""}`;
  console.log("CHECK", line);
  rows.push(`- ${line}`);
};
process.on("exit", () => writeFileSync(`${out}/fold-results.md`, `## Share menu: ${sh("getprop ro.product.model").trim()}, Android ${sh("getprop ro.build.version.release").trim()}\n\n${rows.join("\n")}\n`));

/* ---------- made-up songs ---------- */
const le = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const cat = (...p) => Buffer.concat(p.map((x) => Buffer.from(x)));
const frame = (name, ...body) => { const b = cat(...body); return cat(name, be(b.length), [0, 0], b); };
const sid = (n) => `0f0e0d0c-0b0a-4908-8706-${String(n).padStart(12, "0")}`;
const tag = (title, n) => { const f = cat(frame("TIT2", [3], title), frame("WOAS", `https://suno.com/song/${sid(n)}`), frame("TPE1", [3], "demo.maker")); const s = f.length; return cat("ID3", [3, 0, 0, (s >> 21) & 127, (s >> 14) & 127, (s >> 7) & 127, s & 127], f); };
const mp3 = (title, n) => cat(tag(title, n), ...Array(1500).fill(cat([0xff, 0xfb, 0x90, 0x00], Buffer.alloc(413))));
const chunk = (id, body) => cat(id, le(body.length), body, Buffer.alloc(body.length % 2));
const wav = (title, n, seconds, rate = 8000) => { const b = cat("WAVE", chunk("fmt ", cat([1, 0, 1, 0], le(rate), le(rate), [1, 0, 8, 0])), chunk("data", Buffer.alloc(rate * seconds, 128)), chunk("id3 ", tag(title, n))); return cat("RIFF", le(b.length), b); };
function zip(files) {
  const parts = [], list = [];
  let at = 0;
  for (const [name, body] of files) {
    const h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(name.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(body.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(at, 42);
    parts.push(h, Buffer.from(name), body); list.push(c, Buffer.from(name));
    at += 30 + name.length + body.length;
  }
  const dir = cat(...list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return cat(...parts, dir, end);
}

/* ---------- the site ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
let signedOut = false, oldSite = false, run = 0;
// Remembers what the page would have sent to the database, across page loads.
const WATCH = `<script>(()=>{const f=window.fetch;window.fetch=(i,o={})=>{const u=String(i.url??i),m=(o.method??i.method??"GET").toUpperCase();if(m!=="GET"&&/\\/rest\\/v1\\/(songs|radio_tracks)/.test(u))sessionStorage.sent=(sessionStorage.sent??"")+m+" "+u+"\\n";return f(i,o)}})()</script>`;
// Links in the box are kept on the device on purpose, so each start of the app here begins without them.
const forget = () => `<script>if(localStorage.run!=="${run}"){for(const k of Object.keys(localStorage))if(k.startsWith("onus:draft:"))localStorage.removeItem(k);localStorage.run="${run}"}</script>`;
createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const answer = (status, type, body) => (res.writeHead(status, { "content-type": type, "cache-control": "no-store" }), res.end(body));
  if (path.startsWith("/api/suno-link/")) return answer(200, "application/json", JSON.stringify({ id: sid(700), url: `https://suno.com/song/${sid(700)}` }));
  if (/^\/(api|radio)\//.test(path)) return answer(404, "application/json", "{}");
  if (oldSite) return answer(200, TYPES[".html"], `<!doctype html><meta name=viewport content="width=device-width"><body style="padding:90px 20px;background:#111;color:#fff"><h1>OLDER SITE</h1>${path}`);
  const file = join(dist, path);
  if (path !== "/" && existsSync(file) && statSync(file).isFile()) return answer(200, TYPES[extname(file)] ?? "application/octet-stream", readFileSync(file));
  let html = readFileSync(join(dist, "index.html"), "utf8");
  if (signedOut) html = html.replace("<head>", "<head><script>window.__ONUS_SIGNED_OUT__=true</script>");
  answer(200, TYPES[".html"], html.replace('<script src="/mock-boot.js"></script>', `${forget()}<script src="/mock-boot.js"></script>${WATCH}`));
}).listen(4173);

/* ---------- the phone ---------- */
let ws, n = 0;
const wait = new Map();
const send = (method, params = {}, limit = 20) => Promise.race([new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), sleep(limit)]);
const val = async (expression, limit) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }, limit))?.result?.value;
async function reach() {
  for (let i = 0; i < 15; i++) {
    await sleep(2);
    if (i > 4 && !sh(`pidof ${PKG}`).trim()) break; // the app is not running any more
    adbRaw("forward", "tcp:9333", `localabstract:webview_devtools_remote_${sh(`pidof ${PKG}`).trim()}`);
    try {
      const page = (await (await fetch("http://localhost:9333/json")).json()).find((t) => t.type === "page");
      ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; });
      ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) wait.get(d.id)?.(d.result ?? d.error); };
      if (await val("document.readyState")) return true;
    } catch { /* not up yet */ }
  }
  shot("no-page");
  return false;
}
// A fold has two screens, and says so in front of the picture.
const shot = (name) => { const p = adbRaw("exec-out", "screencap", "-p"); writeFileSync(`${out}/${name}.png`, p.subarray(Math.max(0, p.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]))))); };
const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
const kill = () => { run++; ws?.close(); sh(`am force-stop ${PKG}`); };
const share = (extra, type = "text/plain", more = "") => sh(`am start -W -a android.intent.action.SEND -t ${type} ${extra} ${more} -n ${PKG}/.MainActivity`);
const words = (text, subject) => `--es android.intent.extra.TEXT ${q(text)}${subject ? ` --es android.intent.extra.SUBJECT ${q(subject)}` : ""}`;
const text = async () => String((await val("document.body.innerText", 6)) ?? "").replace(/\s+/g, " ");
const place = () => val("location.pathname+location.search");
/** Where the page is, once it is where it should be; a slow phone gets a moment, and one that stopped answering is reached again. */
async function placeWhen(right) {
  let at;
  for (let i = 0; i < 10; i++) {
    at = await place().catch(() => undefined);
    if (right(at)) break;
    if (at === undefined) await reach();
    else await sleep(1);
  }
  return at;
}
const list = () => val(`JSON.stringify([...document.querySelectorAll("[data-add-list] > li")].map(l=>[...l.querySelectorAll("input")].map(i=>i.value).join(" ")+" "+l.innerText.replace(/\\s+/g," ")))`).then((x) => JSON.parse(x ?? "[]"));
/** Waits until the list holds something that matches each of these. */
async function holds(...want) {
  let got = [];
  for (let i = 0; i < 25; i++) {
    got = await list().catch(() => []);
    if (want.every((w) => got.some((r) => w.test(r)))) return [true, got.join(" / ")];
    await sleep(1);
  }
  return [false, `${await place()} ${got.join(" / ") || (await text()).slice(0, 300)}`];
}
const shelf = () => sh(`run-as ${PKG} ls cache/incoming`).trim().split(/\s+/).filter((x) => /^\d{13}-/.test(x));
const nothingSent = async () => ((await val("sessionStorage.sent ?? ''")) ?? "") === "";
const dump = () => { sh("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml"); return adbRaw("exec-out", "cat", "/sdcard/ui.xml").toString(); };
const nodes = () => [...dump().matchAll(/<node[^>]*>/g)].map(([t]) => { const a = (k) => (new RegExp(` ${k}="([^"]*)"`).exec(t)?.[1] ?? "").replace(/&amp;/g, "&"); const [x1, y1, x2, y2] = (a("bounds").match(/\d+/g) ?? [0, 0, 0, 0]).map(Number); return { text: a("text"), desc: a("content-desc"), id: a("resource-id"), x: (x1 + x2) / 2, y: (y1 + y2) / 2 }; });
/** Slow simulated phones say that their own home screen hangs, on top of everything. */
async function calm() {
  for (let i = 0; i < 3; i++) {
    const all = nodes();
    if (!all.some((x) => /isn't responding|keeps stopping/.test(x.text))) return;
    const go = all.find((x) => /^Close app$/.test(x.text)) ?? all.find((x) => /^Wait$/.test(x.text));
    if (go) sh(`input tap ${go.x} ${go.y}`);
    await sleep(3);
  }
}
async function tapOn(re, { hold = false, tries = 8 } = {}) {
  await calm();
  for (let i = 0; i < tries; i++) {
    const at = nodes().find((x) => re.test(x.text) || re.test(x.desc) || re.test(x.id));
    if (at) { sh(hold ? `input swipe ${at.x} ${at.y} ${at.x} ${at.y} 900` : `input tap ${at.x} ${at.y}`); await sleep(1.5); return true; }
    await sleep(1);
  }
  console.log("CHECK   not on the screen:", String(re), "but", nodes().map((x) => x.text || x.desc).filter(Boolean).join(" / ").slice(0, 400));
  return false;
}
/** Opens the Downloads folder in the phone's picker or its Files app. Both begin at the newest files. */
async function downloads() {
  for (let i = 0; i < 4 && !nodes().some((x) => x.text === "Demo Kettle.wav"); i++) {
    await tapOn(/^Show roots$/, { tries: 2 });
    await sleep(2);
    await tapOn(/^Downloads$/, { tries: 3 });
    await sleep(2);
  }
}
const front = () => sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'").trim().split("\n")[0] ?? "";

adbRaw("install", "-r", apk);
adbRaw("reverse", "tcp:4173", "tcp:4173");
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS; svc power stayon true; settings put global hide_error_dialogs 1`);
console.log("CHECK web view", sh("dumpsys webviewupdate").match(/Current WebView package.*/i)?.[0] ?? "unknown");

/* ---------- in the Share menu ---------- */
for (const [action, type, there] of [["SEND", "text/plain", true], ["SEND", "audio/mpeg", true], ["SEND", "audio/x-wav", true], ["SEND", "application/zip", true], ["SEND_MULTIPLE", "audio/*", true], ["SEND", "image/png", false], ["SEND", "video/mp4", false], ["SEND_MULTIPLE", "image/*", false]])
  say(sh(`cmd package query-activities --brief -a android.intent.action.${action} -c android.intent.category.DEFAULT -t '${type}'`).includes(PKG) === there, `${there ? "in" : "not in"} the Share menu for ${action === "SEND" ? "one" : "many"} ${type}`);

/* ---------- a link, from cold ---------- */
share(words("Listen to Demo Porch Light on Suno https://suno.com/s/DemoShort1?sh=x", "Demo Porch Light"));
await reach();
let [ok, seen] = await holds(/Demo Porch Light/);
await sleep(2);
shot("1-link-from-cold");
say(ok && (await place())?.startsWith("/songs/new"), "a Suno link shared from cold opens in the box, with its name", seen);
say(await nothingSent(), "and nothing is added by itself");
say(shelf().length === 0, "the phone let go of it", shelf().join());
say((await val("[...document.querySelectorAll('form button[type=submit]')].at(-1)?.innerText"))?.toLowerCase() === "add 1 song", "the button waits for the person");

/* ---------- while the box is open, and from another page ---------- */
await val("window.__mark=1");
share(words("https://suno.com/song/" + sid(2), "Demo Second One"));
[ok, seen] = await holds(/Demo Porch Light/, /Demo Second One/);
say(ok && (await val("window.__mark")) === 1, "a second share joins the open list, without loading the page again", seen);
shot("2-second-share");
kill();
sh(`am start -W -n ${PKG}/.MainActivity`);
await reach();
await sleep(4);
await val("window.__mark=1");
// Somebody used that page: the web view's Back skips pages that nobody touched.
sh("input tap 500 150");
await sleep(2);
const was = await place();
share(words("https://suno.com/song/" + sid(3), "Demo From Elsewhere"));
[ok, seen] = await holds(/Demo From Elsewhere/);
say(ok && (await val("window.__mark")) === 1, "a share while ONUS shows another page goes to the box, without loading the page again", seen);
sh("input keyevent 4");
await sleep(2);
const back = await placeWhen((at) => at === was);
say(back === was && new RegExp(PKG).test(front()), "Back goes to the page from before", `${was}, then ${back}`);
kill();
share(words("https://suno.com/song/" + sid(5), "Demo Straight Back"));
await reach();
await holds(/Demo Straight Back/);
sh("input keyevent 4");
await sleep(3);
console.log("CHECK   Back right after a share from cold, nothing touched:", await place(), front());

kill();
sh(`am start -W -n ${PKG}/.MainActivity`);
await reach();
await sleep(4);
sh("input keyevent 4");
await sleep(3);
console.log("CHECK   Back right after an ordinary start:", await place(), front());

/* ---------- the old intent again ---------- */
// A new simulated phone restarts Google Play services in its first minutes, and Android then closes every app that got a
// font from it. For that reason only, and no other, the same start is done again.
const playServicesTookIt = () => !sh(`pidof ${PKG}`).trim() && /depends on provider com\.google\.android\.gms/.test(sh(`dumpsys activity exit-info ${PKG}`).split("ApplicationExitInfo #").slice(0, 4).join(" "));
for (let i = 0; i < 3; i++) {
  kill();
  sh(`am start -W -f 0x10100000 -a android.intent.action.SEND -t text/plain ${words("https://suno.com/song/" + sid(4), "Demo Old Share")} -n ${PKG}/.MainActivity`);
  await reach();
  await sleep(4);
  if (!playServicesTookIt()) break;
  console.log("CHECK   Google Play services restarted and took the app with it, starting it again");
}
await sleep(4);
const again = await placeWhen((at) => at !== undefined);
say(again === "/" && shelf().length === 0, "opened again from the recent apps, an old share doesn't come back", again);

/* ---------- files ---------- */
const FILES = { "Demo Lantern.mp3": mp3("Demo Lantern Tagged", 11), "Demo Kettle.wav": wav("Demo Kettle Tagged", 12, 40), "Demo Big.wav": wav("Demo Big Tagged", 13, 300, 100_000), "Demo songs.zip": zip([["Demo A.wav", wav("Demo Zip One", 14, 34)], ["Demo B.mp3", mp3("Demo Zip Two", 15)], ["note.txt", Buffer.from("demo")]]), "Demo words.mp3": Buffer.from("<html>this is no song</html>") };
sh("mkdir -p /sdcard/Download");
for (const [name, body] of Object.entries(FILES)) {
  writeFileSync(`/tmp/${name}`, body);
  adbRaw("push", `/tmp/${name}`, `/sdcard/Download/${name}`);
  sh(`content call --uri content://media --method scan_file --arg ${q(`/sdcard/Download/${name}`)}`);
}
await sleep(3);
const ids = Object.fromEntries([...sh("content query --uri content://media/external/file --projection _id:_display_name").matchAll(/_id=(\d+), _display_name=(Demo .*)/g)].map((m) => [m[2].trim(), m[1]]));
console.log("CHECK   on the phone:", JSON.stringify(ids));
// As the data too: only then does this way of starting an app pass on the right to read the file. A real Share does it by itself.
const stream = (name) => { const u = `content://media/external/file/${ids[name]}`; return `-d ${u} --eu android.intent.extra.STREAM ${u} --grant-read-uri-permission`; };
for (const [name, type, want, pic] of [["Demo Lantern.mp3", "audio/mpeg", [/Demo Lantern Tagged/], "3-mp3"], ["Demo Big.wav", "audio/x-wav", [/Demo Big Tagged/], "4-big-wav"], ["Demo songs.zip", "application/zip", [/Demo Zip One/, /Demo Zip Two/], "5-zip"]]) {
  kill();
  const said = share(stream(name), type);
  if (/rror|xception/.test(said)) console.log("CHECK   ", said.replace(/\s+/g, " ").slice(0, 300));
  await reach();
  [ok, seen] = await holds(...want);
  await sleep(1);
  shot(pic);
  say(ok, `${name} (${(FILES[name].length / 1048576).toFixed(1)} MB) opens in the box with the title inside it`, seen);
  say((await nothingSent()) && shelf().length === 0, `${name}: nothing added by itself, and the copy is gone from the phone`, shelf().join());
}

/* ---------- what must not work ---------- */
sh(`run-as ${PKG} sh -c 'mkdir -p cache/shared; echo ID3secret > cache/shared/own.mp3'`);
for (const [what, uri] of [["ONUS's own files", `content://${PKG}.fileprovider/my_cache_images/shared/own.mp3`], ["a file path", `file:///data/data/${PKG}/cache/shared/own.mp3`]]) {
  kill();
  share(`--eu android.intent.extra.STREAM ${uri}`, "audio/mpeg");
  await reach();
  await sleep(6);
  say((await list()).length === 0 && !/own\.mp3|secret/i.test(await text()), `${what} can't be shared in`, (await text()).slice(0, 200));
}
shot("6-refused");

/* ---------- not signed in ---------- */
kill();
signedOut = true;
share(words("https://suno.com/song/" + sid(20), "Demo Waits For Me"));
await reach();
for (let i = 0; i < 10 && !(await place())?.startsWith("/auth"); i++) await sleep(1);
shot("7-signed-out");
const auth = await place();
say(auth === "/auth?next=%2Fsongs%2Fnew%3Fshared%3D1" && shelf().length === 1, "signed out, it asks to sign in first, and the song waits", `${auth} ${shelf().join()}`);
signedOut = false;
await val(`localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(fakeSession()))});location.reload();0`);
[ok, seen] = await holds(/Demo Waits For Me/);
shot("8-after-signing-in");
say(ok, "after signing in the song is in the box", seen);

/* ---------- an older site behind a newer app ---------- */
kill();
oldSite = true;
share(words("https://suno.com/song/" + sid(21), "Demo Newer App"));
await reach();
await sleep(2);
say(/OLDER SITE.*\/songs\/new/.test(await text()), "an older site opens its own page for adding songs", (await text()).slice(0, 80));
share(words("https://suno.com/song/" + sid(22), "Demo Newer App Two"));
await sleep(3);
say(/OLDER SITE.*\/songs\/new/.test(await text()), "and again while it is open");
oldSite = false;
kill();
sh(`am start -W -a android.intent.action.VIEW -d 'onus://open/songs/new?shared=1' ${PKG}`);
await reach();
[ok, seen] = await holds(/Demo Newer App /, /Demo Newer App Two/);
say(ok, "once the site is new, both are still there", seen);

/* ---------- the phone's own picker and file manager ---------- */
kill();
sh(`am start -W -a android.intent.action.VIEW -d 'onus://open/songs/new' ${PKG}`);
await reach();
await sleep(5);
await calm();
const btn = JSON.parse((await val(`(()=>{const b=[...document.querySelectorAll('main button')].find(b=>/Choose files/i.test(b.textContent));if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return JSON.stringify({x:(r.x+r.width/2)*devicePixelRatio,y:(r.y+r.height/2)*devicePixelRatio})})()`)) ?? "null");
if (btn) {
  const [, left, top] = dump().match(/class="android\.webkit\.WebView"[^>]*bounds="\[(\d+),(\d+)\]/) ?? [0, 0, 0];
  sh(`input tap ${Math.round(btn.x + +left)} ${Math.round(btn.y + +top)}`);
  await sleep(5);
  await calm();
  shot("9-picker");
  say(/documentsui/.test(front()), "Choose files opens the phone's picker", front());
  await downloads();
  const all = nodes().map((x) => x.text).filter((t) => /^Demo /.test(t));
  console.log("CHECK   files shown", all.join(" / "));
  await tapOn(/^Demo Kettle\.wav$/, { hold: true });
  await tapOn(/^Demo songs\.zip$/);
  shot("10-picked");
  await tapOn(/^(Select|Open)$/i);
  [ok, seen] = await holds(/Demo Kettle Tagged/, /Demo Zip One/, /Demo Zip Two/);
  shot("11-picked-in-the-box");
  say(ok, "a song and a ZIP picked together are both read", seen);
} else say(false, "Choose files is on the page", (await text()).slice(0, 200));

kill();
sh("am start -W -a android.intent.action.VIEW -t vnd.android.document/root -d content://com.android.providers.downloads.documents/root/downloads");
await sleep(4);
await calm();
await downloads();
if (await tapOn(/^Demo Kettle\.wav$/, { hold: true, tries: 3 })) {
  await tapOn(/^Demo Big\.wav$/);
  await tapOn(/^Share$|action_menu_share/);
  await sleep(3);
  shot("12-share-sheet");
  for (let i = 0; i < 3 && !nodes().some((x) => /^ONUS/.test(x.text)); i++) { sh("input swipe 540 1900 540 700 300"); await sleep(1.5); }
  shot("13-share-sheet-onus");
  const picked = await tapOn(/^ONUS/, { tries: 3 });
  await reach();
  [ok, seen] = await holds(/Demo Big Tagged/, /Demo Kettle Tagged/);
  shot("14-two-files-shared");
  say(picked && ok, "two files shared from the phone's own Files app open in the box", seen);
} else { shot("12-files-app"); say(false, "the phone's Files app shows the songs", front()); }

const crash = sh("logcat -d -b crash");
say(!crash.includes(PKG), "no crash", crash.split("\n").filter((l) => /onus|Exception/i.test(l)).slice(0, 4).join(" "));
writeFileSync(`${out}/log.txt`, sh("logcat -d -s ONUS:* OnusShareIn:* Capacitor:* Capacitor/Console:* chromium:*").slice(-200_000));
process.exit(failed ? 1 : 0);
