// Throwaway: taps the app's own tabs on a simulated phone, the way a finger does, and says which page came up.
import { execFileSync } from "node:child_process";
const adb = (...a) => { try { return execFileSync("adb", a, { timeout: 60000, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) { return String(e.stdout ?? ""); } };
const sh = (c) => adb("shell", c);
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const PKG = "com.spottventures.onus", t0 = Date.now(), label = process.env.LABEL;
const log = (...a) => console.log("TAPS", label, ((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a);
adb("install", "app.apk"); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS; svc power stayon true; settings put global hide_error_dialogs 1`);
let ws, n = 0, wait = new Map();
const send = (method, params = {}) => Promise.race([new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), sleep(6)]);
async function open() {
  sh(`am force-stop ${PKG}; logcat -c`); sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(18);
  adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${sh(`pidof ${PKG}`).trim()}`);
  const page = (await (await fetch("http://localhost:9333/json")).json()).find((t) => t.type === "page");
  ws = new WebSocket(page.webSocketDebuggerUrl); wait = new Map(); await new Promise((r) => (ws.onopen = r));
  const urls = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data); if (d.id) return wait.get(d.id)?.(d.result ?? d.error); const p = d.params;
    if (d.method === "Network.requestWillBeSent" && /Document|Prefetch|Preload|Other/.test(p.type)) { urls.set(p.requestId, p.request.url); log("  ->", p.type, JSON.stringify(p.initiator?.type), p.request.url.slice(0, 90), p.request.headers["Sec-Purpose"] ?? p.request.headers["sec-purpose"] ?? ""); }
    if (d.method === "Network.responseReceived" && urls.has(p.requestId)) log("  <-", p.response.status, p.type, p.response.url.slice(0, 90));
    if (d.method === "Preload.prefetchStatusUpdated") log("  prefetch", p.status, p.prefetchStatus ?? "", p.prefetchUrl);
    if (d.method === "Page.frameNavigated" && !p.frame.parentId) log("  page is now", p.frame.url);
  };
  for (const m of ["Network.enable", "Page.enable", "Preload.enable"]) await send(m);
}
const val = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true }))?.result?.value;
log("web view", sh("dumpsys webviewupdate | grep -i 'current webview'").trim());
let good = 0, bad = 0;
for (const path of ["/explore", "/library", "/community", "/you"]) {
  try { await open(); } catch (e) { log("could not attach", e.message); continue; }
  const box = await val(`(()=>{const a=[...document.querySelectorAll('nav a')].filter(a=>new URL(a.href).pathname==='${path}').map(a=>a.getBoundingClientRect()).find(r=>r.width&&r.height&&r.top<innerHeight);return a&&{x:(a.x+a.width/2)*devicePixelRatio,y:(a.y+a.height/2)*devicePixelRatio}})()`);
  if (!box) { log(path, "no tab found; page is", await val("location.href+' '+document.body.innerText.slice(0,80)")); continue; }
  log("TAP", path, Math.round(box.x), Math.round(box.y)); await val("window.__t=[];for(const k of ['pointerdown','click'])addEventListener(k,e=>__t.push(k+' '+Math.round(e.clientX)+','+Math.round(e.clientY)+' '+(e.target.closest?.('a')?.getAttribute('href')??e.target.tagName)),true)");
  log("front window", sh("dumpsys window | grep mCurrentFocus").trim());
  sh(`input swipe ${Math.round(box.x)} ${Math.round(box.y)} ${Math.round(box.x)} ${Math.round(box.y)} 120`);
  for (let i = 0; i < 14; i++) { await sleep(1); const u = await val("location.href"); if (!u || u.includes(path) || /offline/.test(u)) break; }
  await sleep(3); log("touches", await val("(window.__t||[]).join(' ; ')"));
  const at = await val("location.href+' | '+document.body.innerText.replace(/\\s+/g,' ').slice(0,70)");
  const dead = !at || /offline\.html|DEAD AIR|can't reach the internet/i.test(at) || !at.includes(path);
  dead ? bad++ : good++; log(dead ? "RESULT BAD " : "RESULT GOOD", path, at);
  for (const l of sh("logcat -d -s ONUS:*").split("\n").filter((l) => /page answer/.test(l))) log("  phone:", l.slice(-160));
  ws.close();
}
log("SUMMARY good", good, "bad", bad); process.exit(0);
