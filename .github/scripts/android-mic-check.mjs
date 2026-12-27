// Runs the app on a simulated phone against a tiny site on this computer, and checks the microphone:
// the phone asks only when the page starts a recording, a no is handled, a yes records, and other sites' frames get nothing.
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";

const [apk, out] = process.argv.slice(2);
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

// Records the way src/lib/voice/record.ts does. The answer is kept on the page, because old web views do not wait for a promise.
const RECORD = `window.record=async(ms)=>{window.__r=null;try{
const s=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
const c=new AudioContext(),parts=[],m=new MediaRecorder(s);m.ondataavailable=e=>e.data.size&&parts.push(e.data);
const done=new Promise(r=>m.onstop=r);m.start();await new Promise(r=>setTimeout(r,ms));m.stop();s.getTracks().forEach(t=>t.stop());await done;
const b=new Blob(parts,{type:m.mimeType});const h=await c.decodeAudioData(await new Response(b).arrayBuffer());await c.close();
window.__r=JSON.stringify({bytes:b.size,seconds:h.duration,type:m.mimeType,off:s.getTracks().every(t=>t.readyState==='ended')})}
catch(e){window.__r=JSON.stringify({error:e.name,message:e.message})}
if(window!==parent)parent.postMessage(window.__r,'*')};`;
createServer((req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/favicon.ico") { res.writeHead(204); return res.end(); }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  if (path === "/frame") return res.end(`<!doctype html><script>${RECORD}record(1000)</script>`);
  res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="padding-top:70px;background:#111;color:#fff"><h1>PAGE ${path}</h1><script>${RECORD}
addEventListener('message',e=>{if(typeof e.data==='string'&&e.data[0]==='{')window.__f=e.data})</script>`);
}).listen(8099);

adbRaw("install", "-r", apk);
adbRaw("reverse", "tcp:8099", "tcp:8099");
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS; svc power stayon true; settings put global hide_error_dialogs 1`);

let ws, n = 0;
const wait = new Map();
const send = (method, params = {}, limit = 15) => Promise.race([new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), sleep(limit)]);
const val = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, userGesture: true }))?.result?.value;
async function open() {
  sh(`am force-stop ${PKG}; am start -W -n ${PKG}/.MainActivity`);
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
    if (i === 6) { console.log("CHECK   no page yet, starting the app again"); sh(`am force-stop ${PKG}; am start -W -n ${PKG}/.MainActivity`); }
  }
  shot("no-page");
  console.log("CHECK   front", sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'").trim().replace(/\s+/g, " ").slice(0, 300), "process", sh(`pidof ${PKG}`).trim() || "none");
  console.log("CHECK   words", [...dump().matchAll(/ text="([^"]+)"/g)].map((m) => m[1]).join(" / ").slice(0, 300));
  throw new Error("the app did not open the page");
}
const shot = (name) => writeFileSync(`${out}/${name}.png`, adbRaw("exec-out", "screencap", "-p"));
const dump = () => { sh("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml"); return adbRaw("exec-out", "cat", "/sdcard/ui.xml").toString(); };
const allowed = () => /RECORD_AUDIO: granted=true/.test(sh(`dumpsys package ${PKG}`));
const asking = (ui) => /permission_(allow|deny)/.test(ui);
async function press(id) {
  for (let i = 0; i < 8; i++) {
    const box = dump().match(new RegExp(`resource-id="[^"]*:id/(?:${id})"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`));
    if (box) { shot(`asks-${id.split("|")[0]}`); sh(`input tap ${(+box[1] + +box[3]) / 2} ${(+box[2] + +box[4]) / 2}`); return true; }
    await sleep(1);
  }
  shot(`no-${id.split("|")[0]}`);
  console.log("CHECK   front", sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'").trim().replace(/\s+/g, " ").slice(0, 300));
  console.log("CHECK   window", sh("dumpsys window | grep -E 'mCurrentFocus|mFocusedApp'").trim().replace(/\s+/g, " ").slice(0, 300));
  console.log("CHECK   words", [...dump().matchAll(/ text="([^"]+)"/g)].map((m) => m[1]).join(" / ").slice(0, 300) || "none could be read");
  console.log("CHECK   ids", [...dump().matchAll(/resource-id="([^"]+)"/g)].map((m) => m[1]).join(" ").slice(0, 400));
  console.log("CHECK   phone", sh("logcat -d -s ONUS:* Capacitor:* chromium:* GrantPermissionsActivity:* ActivityTaskManager:*").split("\n").slice(-12).join("\nCHECK   phone "));
  return false;
}
async function answer(name = "__r", limit = 20) {
  for (let i = 0; i < limit; i++) {
    const got = await val(`window.${name}`);
    if (typeof got === "string") return JSON.parse(got);
    await sleep(1);
  }
  return {};
}

console.log("CHECK web view", sh("dumpsys webviewupdate").match(/Current WebView package.*/i)?.[0] ?? "unknown");
await open();
say(!allowed() && !asking(dump()), "opening the app asks for no microphone");

await val("{const f=document.createElement('iframe');f.allow='microphone';f.src='http://127.0.0.1:8099/frame';document.body.append(f)}0");
await sleep(5);
const frameAsked = asking(dump());
const frame = await answer("__f", 10);
say(!frameAsked && frame.error === "NotAllowedError", "another site's frame is turned down without asking", JSON.stringify(frame));

await val("record(2500);0");
say(await press("permission_deny_button"), "pressing Record makes the phone ask");
const no = await answer();
say(no.error === "NotAllowedError" && !allowed(), "a no reaches the page", JSON.stringify(no));
say(Boolean(await val("document.body.innerText.includes('PAGE /')")), "the app stays on its page after a no");

await val("record(2500);0");
say(await press("permission_allow_foreground_only_button|permission_allow_button"), "pressing Record again asks again");
const yes = await answer();
say(yes.bytes > 0 && yes.seconds > 1.5 && yes.off, "a yes records", JSON.stringify(yes));
await sleep(3);
// Older phones leave the app's name off the line that says it stopped, so the lines are followed by their session.
const sound = sh("dumpsys audio").split("\n").filter((l) => /rec (start|stop|update)/i.test(l));
const session = sound.filter((l) => l.includes(PKG)).slice(-1)[0]?.match(/session:(\d+)/)?.[1];
const recording = sound.filter((l) => session && l.includes(`session:${session}`)).slice(-1)[0] ?? "";
say(/rec stop/i.test(recording), "the microphone is let go afterwards", recording.trim().slice(0, 160));
const mode = sh("dumpsys audio").match(/- (?:Actual )?mode ?[=:] ?(\S+)|mMode ?[=:] ?(\S+)/i);
console.log("CHECK sound mode afterwards", mode?.[0] ?? "not shown");
if (mode) say(!/COMMUNICATION|IN_CALL/i.test(mode[0]), "music goes back to its normal sound afterwards", mode[0]);

ws.close();
await open();
await val("record(2000);0");
await sleep(2);
const again = asking(dump());
const more = await answer();
say(!again && more.bytes > 0, "it records the next time without asking", JSON.stringify(more));
say(!sh("logcat -d -b crash").includes(PKG), "no crash");
writeFileSync(`${out}/log.txt`, sh("logcat -d -s ONUS:* Capacitor:* chromium:* cr_media:*"));
process.exit(failed ? 1 : 0);
