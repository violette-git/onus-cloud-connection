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


for (let r = 0; r < 4; r++) {
  kill();
  share(words("https://suno.com/song/" + sid(5), "Demo Straight Back"));
  await reach(); await holds(/Demo Straight Back/);
  sh("input keyevent 4"); await sleep(3);
  kill();
  sh(`am start -W -n ${PKG}/.MainActivity`);
  await reach(); await sleep(4);
  sh("input keyevent 4"); await sleep(3);
  console.log("CHECK round", r, "after back:", front());
  kill();
  console.log("CHECK start:", sh(`am start -W -f 0x10100000 -a android.intent.action.SEND -t text/plain ${words("https://suno.com/song/" + sid(4), "Demo Old Share")} -n ${PKG}/.MainActivity`).replace(/\s+/g, " "));
  for (let i = 0; i < 12; i++) { await sleep(1); const p = sh(`pidof ${PKG}`).trim(); if (!p) { console.log("CHECK GONE after", i + 1, "s"); break; } if (i === 11) console.log("CHECK stays, pid", p, front()); }
  console.log("CHECK exit:", sh(`dumpsys activity exit-info ${PKG}`).split("\n").slice(0, 16).join(" | ").replace(/\s+/g, " "));
  console.log("CHECK events:", sh("logcat -d -b events -s am_kill:* am_proc_died:* am_proc_start:* wm_task_removed:* am_anr:* am_low_memory:* wm_finish_activity:* wm_destroy_activity:*").split("\n").filter((l) => /onus|low_mem|task_removed/.test(l)).slice(-14).join("\nCHECK   "));
  console.log("CHECK system:", sh("logcat -d -b system,main").split("\n").filter((l) => /(Killing|Force stopping|Force finishing|has died|lowmemorykiller|WIN DEATH).*(onus|u0a)/.test(l)).slice(-10).join("\nCHECK   "));
}
process.exit(0);
