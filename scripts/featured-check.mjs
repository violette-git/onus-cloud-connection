// ONUS Featured on the built site with demo data, in Chrome: add a song, be refused a second one in the same
// month, take it off, and the song page's box. Pictures and results.md go to the out folder. Nothing live is touched.
//   npx vite build && node scripts/featured-check.mjs <site|app> <out dir>
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { STORAGE_KEY, SUPABASE, fakeSession, mockRest, uuid } from "./mock-data.mjs";
const [where = "site", out = "out"] = process.argv.slice(2);
const APP = where === "app";
const SOON = process.env.MOCK_FEATURED === "soon";
const BASE = "http://localhost:4173";
const STATION = APP ? "/radio/station?ch=featured" : "/radio?ch=featured";
mkdirSync(out, { recursive: true });
const rows = [];
let failed = 0;
const say = (name, ok, more = "") => {
  rows.push(`| ${name} | ${ok ? "pass" : "FAIL"} | ${more} |`);
  if (!ok) failed++;
  console.log(ok ? "pass" : "FAIL", name, more);
};
const server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", "4173", "--strictPort"], { stdio: "ignore" });
for (let i = 0; i < 40; i++) {
  if (await fetch(BASE).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 250));
}
const browser = await chromium.launch({ channel: "chrome", args: ["--mute-audio"] });
const faults = [];
async function open(path, { signedIn = true, wide = false } = {}) {
  const ctx = await browser.newContext(wide ? { viewport: { width: 1280, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript(([key, session]) => {
    try {
      if (session) localStorage.setItem(key, session);
      localStorage.setItem("onus.noTrack", "1");
    } catch { /* another site's frame */ }
  }, [STORAGE_KEY, signedIn ? JSON.stringify(fakeSession()) : null]);
  await ctx.route(`${SUPABASE}/**`, (route) => {
    const q = route.request();
    const r = mockRest(q.method(), q.url(), q.headers()["accept"] ?? "", fakeSession().user, q.postData() ?? null);
    return route.fulfill({ status: r.status, headers: r.headers, body: r.body ?? undefined });
  });
  await ctx.route("**/radio/status", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ on: true, uploads: true }) }));
  await ctx.route("https://radio.onus.social/**", (route) => route.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => faults.push(`${path}: ${e.message}`));
  await page.goto(`${BASE}${APP ? `/?app=1` : ""}`);
  await page.goto(BASE + path);
  return page;
}
const seen = (l) => l.waitFor({ state: "visible" }).then(() => true, () => false);
const picture = (l, name) => l.screenshot({ path: `${out}/${where}-${name}.png` });
const box = (p) => p.getByTestId("featured-panel");
const sideways = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);

if (SOON) {
  for (const wide of [true, false]) {
    const p = await open(APP ? "/radio/station" : "/radio", { wide });
    const link = p.getByRole("link", { name: "Add the first song" });
    say(`${wide ? "Wide" : "Phone"}: the station waits with a way in`, await seen(link));
    await link.click();
    say(`${wide ? "Wide" : "Phone"}: that opens the box`, await seen(box(p).getByText("opens with its first song")));
    await p.waitForTimeout(900);
    const at = await box(p).evaluate((b) => b.getBoundingClientRect().top);
    say(`${wide ? "Wide" : "Phone"}: and brings it into view`, at >= 0 && at < 420, `${Math.round(at)} px down`);
    await picture(p, `soon-${wide ? "wide" : "phone"}`);
  }
} else {
  const A = await open(STATION, { wide: !APP });
  const B = await open(STATION); // a second phone, opened before the month is used
  say("The box asks for this month's song", (await seen(box(A).getByText("One song a month, and you choose it"))) && (await seen(box(B).getByRole("combobox"))));
  await A.waitForTimeout(1200);
  await picture(A, "0-stations");
  await box(A).evaluate((b) => window.scrollTo(0, b.getBoundingClientRect().top + scrollY - 120));
  await A.waitForTimeout(300);
  await picture(A, "1-open");
  const names = await box(A).getByRole("combobox").locator("option").allInnerTexts();
  say("Only the artist's own songs with audio are listed", names.length === 3, names.join(", "));
  const add = box(A).getByRole("button", { name: "Add my December song" });
  say("Nothing to press until a song is picked", await add.isDisabled());
  await box(A).getByRole("combobox").selectOption({ index: 1 });
  await add.click();
  const ask = A.getByRole("dialog");
  say("It asks first, and says there is no swapping", await seen(ask.getByText("you can't swap it")), await ask.innerText().then((t) => t.replace(/\s+/g, " ")));
  await A.waitForTimeout(400);
  await picture(A, "2-ask");
  await ask.getByRole("button", { name: "Add my December song" }).click();
  say("The song is in", await seen(box(A).getByText("You're in for December")), await box(A).innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 200)));
  say("There is nothing left to add this month", (await box(A).getByRole("combobox").count()) === 0 && (await seen(box(A).getByText("January 1"))));
  await A.waitForTimeout(5500); // the toast goes
  await picture(A, "3-in");
  // The phone still thinks the month is open: the server says no, in words.
  await box(B).getByRole("combobox").selectOption({ index: 2 });
  await box(B).getByRole("button", { name: "Add my December song" }).click();
  await B.getByRole("dialog").getByRole("button", { name: "Add my December song" }).click();
  const no = B.getByRole("dialog").getByRole("alert");
  await seen(no);
  const said = await no.innerText();
  say("A second add in the same month is refused in words", /^You already added ".+" for December\. Your next one opens January 1\.$/.test(said), said);
  await B.waitForTimeout(400);
  await picture(B, "4-refused");
  await B.getByRole("dialog").getByRole("button", { name: "Not now" }).click();
  say("And the box then shows the month as used", await seen(box(B).getByText("You're in for December")));
  await box(B).evaluate((b) => window.scrollTo(0, b.getBoundingClientRect().top + scrollY - 80));
  await B.waitForTimeout(300);
  await picture(B, "5-phone");
  say("Nothing runs off the side", (await sideways(A)) <= 0 && (await sideways(B)) <= 0, `${await sideways(A)}, ${await sideways(B)}`);
  // The song's page: on, then another song, then taken off.
  const S = await open(`/songs/${uuid(701)}`);
  const songBox = S.getByTestId("featured-song");
  say("The song's page says it is this month's song", await seen(songBox.getByText("This is your December song.")));
  await songBox.scrollIntoViewIfNeeded();
  await picture(songBox, "6-song-page");
  const T = await open(`/songs/${uuid(706)}`);
  say("Another song's page says the month is used", await seen(T.getByTestId("featured-song").getByText("is your December song")));
  await songBox.getByRole("button", { name: "Take it off" }).click();
  say("Taking it off warns that the month stays used", await seen(S.getByRole("dialog").getByText("It still counts as your December song")));
  await S.getByRole("dialog").getByRole("button", { name: "Take it off" }).click();
  say("Taken off, and the month is still used", await seen(songBox.getByText("it still counts as your December song")), await songBox.innerText().then((t) => t.replace(/\s+/g, " ")));
  const O = await open(STATION, { signedIn: false });
  say("Signed out: a way to sign in", await seen(box(O).getByRole("link", { name: "Sign in to add a song" })));
  await picture(O, "7-signed-out");
  if (APP) {
    const L = await open("/");
    await L.getByRole("button", { name: "Add or make something" }).first().click();
    const lead = L.getByText("Add your song of the month");
    say("The app's + has it", await seen(lead));
    await L.waitForTimeout(500);
    await picture(L, "8-plus");
    await lead.click();
    say("And it opens the box", await seen(box(L)));
    await L.waitForTimeout(900);
    say("In view", await box(L).evaluate((b) => b.getBoundingClientRect().top >= 0 && b.getBoundingClientRect().top < innerHeight - 200));
  }
}
say("No errors on the pages", faults.length === 0, faults.join("; "));
writeFileSync(`${out}/${where}-results${SOON ? "-soon" : ""}.md`, `| Check | Result | Seen |\n|---|---|---|\n${rows.join("\n")}\n`);
await browser.close();
server.kill();
process.exit(failed ? 1 : 0);
