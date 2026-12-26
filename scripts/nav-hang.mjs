import { chromium, devices } from "playwright";
const base = process.argv[2];
const b = await chromium.launch();
for (const idle of [5, 35, 35]) {
  const ctx = await b.newContext({ ...devices["Pixel 7"] });
  const p = await ctx.newPage();
  const t0 = Date.now(); const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a);
  p.on("requestfailed", (r) => log("failed", r.url().slice(0, 120), r.failure()?.errorText));
  p.on("console", (m) => m.type() === "error" && log("console", m.text().slice(0, 200)));
  for (const path of ["/", "/radio", "/explore", "/explore?tab=trending", "/community"]) {
    const s = Date.now();
    const r = await p.goto(base + path, { waitUntil: "load", timeout: 60000 }).catch((e) => e.message.split("\n")[0]);
    log(base, "idle", idle, path, typeof r === "string" ? r : `${r.status()} sw=${r.fromServiceWorker()}`, `${Date.now() - s} ms`, p.url());
    await p.waitForTimeout(idle * 1000);
    log("   title", await p.title(), "h1", (await p.locator("h1").first().textContent({ timeout: 2000 }).catch(() => "none"))?.slice(0, 40));
  }
  await ctx.close();
}
await b.close();
