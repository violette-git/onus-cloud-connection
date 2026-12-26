// Throwaway: watches the app's page and service worker on a simulated phone while links are opened.
import { execFileSync } from "node:child_process";
const adb = (...a) => { try { return execFileSync("adb", a, { timeout: 60000, stdio: ["ignore", "pipe", "ignore"] }).toString(); } catch (e) { return String(e.stdout ?? ""); } };
const sh = (c) => adb("shell", c);
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const PKG = "com.spottventures.onus", t0 = Date.now();
const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(2).padStart(7), ...a);
adb("install", "app.apk"); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS; svc power stayon true; settings put global hide_error_dialogs 1`);
sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(25);
const pid = sh(`pidof ${PKG}`).trim(); adb("forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`);
const seen = new Set(); let page;
async function attach() {
  const list = await (await fetch("http://localhost:9333/json")).json().catch(() => []);
  for (const t of list) {
    if (seen.has(t.id) || !["page", "service_worker"].includes(t.type)) continue;
    seen.add(t.id); const ws = new WebSocket(t.webSocketDebuggerUrl); let n = 0; const wait = new Map();
    await new Promise((r) => (ws.onopen = r));
    const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    const urls = new Map(); const tag = t.type === "page" ? "PAGE" : "SW  ";
    log("attached", tag, t.url);
    ws.onclose = () => { log(tag, "gone"); seen.delete(t.id); };
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data); if (d.id) return wait.get(d.id)?.(d.result ?? d.error);
      const p = d.params, u = (id) => (urls.get(id) ?? id).slice(0, 130);
      if (d.method === "Network.requestWillBeSent") { urls.set(p.requestId, p.request.url); log(tag, "->", p.type, u(p.requestId)); }
      else if (d.method === "Network.responseReceived") log(tag, "<-", p.response.status, p.response.fromServiceWorker ? "sw" : "", p.response.protocol, u(p.requestId));
      else if (d.method === "Network.loadingFailed") log(tag, "xx", p.errorText, p.blockedReason ?? "", u(p.requestId));
      else if (/frameNavigated|frameStartedLoading|frameStoppedLoading|frameRequestedNavigation|loadEventFired/.test(d.method)) log(tag, d.method, p.frame?.url ?? p.url ?? "");
      else if (d.method === "Runtime.exceptionThrown") log(tag, "EXC", p.exceptionDetails.exception?.description?.slice(0, 200) ?? p.exceptionDetails.text);
      else if (d.method === "Log.entryAdded") log(tag, "LOG", p.entry.text.slice(0, 200));
    };
    if (t.type === "page") page = send;
    await Promise.all(["Network.enable", "Page.enable", "Runtime.enable", "Log.enable"].map((m) => Promise.race([send(m), sleep(3)])));
  }
}
const where = async () => log("   now at", (await Promise.race([page("Runtime.evaluate", { expression: "location.href + ' | ' + document.title + ' | ' + document.visibilityState" }), sleep(5)]))?.result?.value ?? "no answer");
const go = async (path, s = 20) => { log("OPEN", path); sh(`am start -a android.intent.action.VIEW -d 'onus://open${path}' ${PKG}`); for (let i = 0; i < s / 2; i++) { await attach(); await sleep(2); } await where(); };
await attach(); await where();
for (const tune of [true, false, true]) {
  await go("/radio", 14);
  if (tune) { log("TUNE IN"); await page("Runtime.evaluate", { expression: "[...document.querySelectorAll('button')].find(b=>/^tune in$/i.test(b.ariaLabel||b.textContent.trim()))?.click()", userGesture: true }); await sleep(20); }
  else await sleep(30);
  await go("/explore", 40); await go("/explore?tab=trending", 14);
}
process.exit(0);
