// Google updates its services on a phone by stopping and starting them. Android then closes every app that holds a
// line open to them. This opens the app on a tiny site, stops Google's services, and checks that ONUS lives on.
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";

const PKG = "com.spottventures.onus";
const adb = (...a) => { try { return execFileSync("adb", a, { encoding: "utf8", maxBuffer: 1 << 27, stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return String(e.stdout ?? "") + String(e.stderr ?? ""); } };
const sh = (c) => adb("shell", c).trim();
let failed = 0;
const say = (ok, what, more = "") => { if (!ok) failed++; console.log(`CHECK ${ok ? "PASS" : "FAIL"} ${what}${more ? `: ${more}` : ""}`); };

const pages = {
  plain: "<p>Plain words only</p>",
  emoji: "<p>Emoji \u{1F3B5}\u{1FAE8}\u{1F525}</p>",
  named: "<style>p{font-family:'Google Sans','Noto Color Emoji',sans-serif}</style><p>Named fonts \u{1F3B5}</p>",
};
let now = "plain";
createServer((q, r) => { r.setHeader("content-type", "text/html; charset=utf-8"); r.end(`<!doctype html><title>${now}</title><body>${pages[now]}`); }).listen(8099);

adb("install", "-r", "-g", process.argv[2]);
adb("root"); await wait(4000); adb("wait-for-device");
adb("reverse", "tcp:8099", "tcp:8099");
console.log("CHECK web view", sh("dumpsys webviewupdate | grep -m1 'Current WebView'"));
const lines = (pid) => {
  console.log("CHECK   holds:", sh(`dumpsys activity processes ${PKG} | grep -i -A12 conProviders | head -14`).replace(/\s*\n\s*/g, " | ") || "none");
  console.log("CHECK   provider:", sh("dumpsys activity providers | grep -A45 'fonts.provider.FontsProvider' | grep -iE 'connection|proc=|onus' | head -12").replace(/\s*\n\s*/g, " | ") || "none");
  console.log("CHECK   files:", sh(`ls -l /proc/${pid}/fd 2>/dev/null | grep -iE 'font|gms' | sed 's/.*-> //' | sort | uniq -c | head`).replace(/\s*\n\s*/g, " | ") || "none");
};
for (const name of Object.keys(pages)) for (const turn of [1, 2]) {
  now = name;
  sh(`am force-stop ${PKG}`); await wait(1500); adb("logcat", "-b", "all", "-c");
  sh(`am start -W -n ${PKG}/.MainActivity`);
  await wait(12000);
  const pid = sh(`pidof ${PKG}`);
  console.log(`CHECK ${name} ${turn}, app ${pid}`);
  lines(pid);
  console.log("CHECK   fonts log:", adb("logcat", "-d", "-v", "tag").split("\n").filter((l) => /font/i.test(l)).slice(0, 12).join(" | ").slice(0, 1500));
  sh("kill -9 $(pidof com.google.android.gms.persistent)");
  await wait(5000);
  const after = sh(`pidof ${PKG}`);
  const why = adb("logcat", "-d", "-b", "events").split("\n").filter((l) => /am_kill/.test(l) && l.includes(PKG)).join(" ").slice(0, 300);
  say(pid && after === pid, `ONUS stays open when Google's services restart (${name}, ${turn})`, why || `${pid} ${after}`);
}
process.exit(failed ? 1 : 0);
