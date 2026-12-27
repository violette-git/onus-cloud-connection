// Runs today's app on a simulated phone against a tiny page, and picks a photo the way a person does.
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
const [apk, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PKG = "com.spottventures.onus";
const adbRaw = (...a) => { try { return execFileSync("adb", a, { timeout: 90000, maxBuffer: 64e6, stdio: ["ignore", "pipe", "ignore"] }); } catch (e) { return e.stdout ?? Buffer.alloc(0); } };
const sh = (c) => adbRaw("shell", c).toString();
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const say = (ok, what, more = "") => { const l = `${ok ? "PASS" : "FAIL"} ${what}${more ? `: ${more}` : ""}`; console.log("CHECK", l); appendFileSync(`${out}/results.md`, `- ${l}\n`); if (!ok) process.exitCode = 1; };
createServer((req, res) => { res.writeHead(200, { "content-type": "text/html" }); res.end(`<!doctype html><meta name=viewport content="width=device-width"><body style="padding-top:90px;background:#111;color:#fff"><h1>PAGE /</h1>
<input id=f type=file accept="image/*" style="display:none"><button id=b style="display:block;width:90%;height:160px;font-size:24px">Add your picture</button><p id=o>nothing yet</p>
<script>b.onclick=()=>f.click();f.onchange=async()=>{const x=f.files[0];const i=new Image();i.src=URL.createObjectURL(x);try{await i.decode();o.textContent='GOT '+i.naturalWidth+'x'+i.naturalHeight+' '+x.type+' '+x.size}catch(e){o.textContent='BAD '+x.type+' '+x.size}}</script>`); }).listen(8099);
adbRaw("install", "-r", apk);
adbRaw("reverse", "tcp:8099", "tcp:8099");
adbRaw("push", "scripts/fixtures/photo-tall-turned.jpg", "/sdcard/DCIM/Camera/IMG_0001.jpg");
sh("am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/DCIM/Camera/IMG_0001.jpg; content call --uri content://media --method scan_volume --arg external_primary");
sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS; svc power stayon true; settings put global hide_error_dialogs 1`);
const dump = () => { sh("uiautomator dump /sdcard/ui.xml"); return adbRaw("exec-out", "cat", "/sdcard/ui.xml").toString(); };
const nodes = (xml) => [...xml.matchAll(/<node [^>]*>/g)].map(([n]) => { const g = (k) => n.match(new RegExp(` ${k}="([^"]*)"`))?.[1] ?? ""; const b = g("bounds").match(/\d+/g)?.map(Number) ?? [0, 0, 0, 0]; return { text: g("text"), desc: g("content-desc"), id: g("resource-id"), click: g("clickable") === "true", x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, w: b[2] - b[0], h: b[3] - b[1] }; });
const tap = (n) => sh(`input swipe ${Math.round(n.x)} ${Math.round(n.y)} ${Math.round(n.x)} ${Math.round(n.y)} 120`);
const shot = (name) => writeFileSync(`${out}/${name}.png`, adbRaw("exec-out", "screencap", "-p"));
const front = () => sh("dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity'").trim().split("\n")[0];
sh(`am start -W -n ${PKG}/.MainActivity`);
let add;
for (let i = 0; i < 12 && !add; i++) { await sleep(4); add = nodes(dump()).find((n) => /Add your picture/i.test(n.text + n.desc)); }
say(Boolean(add), "the app shows the page");
for (let i = 0; i < 3 && front().includes(PKG); i++) { tap(add); await sleep(5); }
shot("1-picker");
say(!front().includes(PKG), "the phone's photo picker opens", front());
const asks = /permission/i.test(front());
say(!asks, "without asking for any permission");
let got = "";
for (let i = 0; i < 6 && !/GOT|BAD/.test(got); i++) {
  const all = nodes(dump());
  const photo = all.find((n) => /photo taken|IMG_0001|^Photo \S/i.test(n.desc + n.text) && n.w > 80) ?? all.filter((n) => /thumb|item_root/.test(n.id) && n.w > 100 && n.h > 100 && n.h < 900).sort((x, y) => y.w * y.h - x.w * x.h)[0] ?? all.find((n) => n.text === "Camera");
  if (!photo) console.log("CHECK   sees", all.map((n) => n.text || n.desc || n.id.split("/")[1]).filter(Boolean).slice(0, 45).join(" | "));
  else { console.log("CHECK   taps", photo.id, photo.desc || photo.text, photo.w, photo.h); tap(photo); await sleep(3); const done = nodes(dump()).find((n) => /^(Add|Done|Select|Open)( \(1\))?$/i.test(n.text)); shot("2-picked"); if (done) { tap(done); await sleep(3); } }
  await sleep(2);
  got = nodes(dump()).map((n) => n.text || n.desc).find((t) => /^(GOT|BAD)/.test(t)) ?? "";
}
shot("3-back");
say(/GOT 1200x1600 image\/jpeg/.test(got), "the app gets the photo, the right way up", got);
say(!sh("logcat -d -b crash").includes(PKG), "no crash");
process.exit(process.exitCode ?? 0);
