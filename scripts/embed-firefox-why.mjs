// Temporary: why Firefox does not start Suno's player.
import { firefox } from "playwright";
const b = await firefox.launch(); const p = await (await b.newContext()).newPage();
p.on("console", (m) => /error|warn/i.test(m.type()) && console.log("console:", m.text().slice(0, 300)));
p.on("requestfailed", (r) => /suno/.test(r.url()) && console.log("failed:", r.url().split("?")[0].slice(0, 120), r.failure()?.errorText));
p.on("response", (r) => /audio|mp3|mp4|m4a|media/i.test((r.headers()["content-type"] ?? "") + r.url()) && console.log("media answer:", r.status(), r.headers()["content-type"], new URL(r.url()).host));
for (const how of ["straight on Suno's page", "straight, plain"]) {
  await p.goto("https://suno.com/embed/e67ec028-172b-4e2d-89fb-08f079e8d463" + (how.includes("plain") ? "" : "?autoplay=1")); await p.waitForTimeout(6000);
  const st = () => p.evaluate(() => [...document.querySelectorAll("audio")].map((a) => ({ paused: a.paused, t: a.currentTime, ready: a.readyState, net: a.networkState, err: a.error?.message?.slice(0, 200) ?? null, src: (a.currentSrc || "").split("?")[0].split("/").slice(0, 3).join("/"), type: (a.currentSrc || "").split("?")[0].split(".").pop() })));
  console.log(how, "before:", JSON.stringify(await st())); await p.locator("button").first().click(); await p.waitForTimeout(5000); console.log(how, "after a press:", JSON.stringify(await st()));
}
await b.close();
