// Social sign-in, end to end, in a real Chrome against a real (local, throwaway) Supabase and a stand-in GitHub.
// Runs in GitHub Actions (.github/workflows/social-login-check.yml). Needs: SB_URL, SB_ANON, SB_SERVICE and the
// site served at BASE, built with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY pointing at that Supabase.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { setDeny, setPerson, startMockGithub } from "./mock-github.mjs";

const BASE = process.env.BASE ?? "http://localhost:4173";
const OUT = process.env.OUT_DIR ?? "social-login-shots";
const { SB_URL, SB_ANON, SB_SERVICE } = process.env;
mkdirSync(OUT, { recursive: true });
const admin = createClient(SB_URL, SB_SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
const gh = await startMockGithub();
const browser = await chromium.launch({ channel: "chrome" });

const must = ({ data, error }) => {
  if (error) throw error;
  return data;
};
const users = async () => must(await admin.auth.admin.listUsers({ perPage: 200 })).users;
const byEmail = async (e) => (await users()).filter((u) => u.email === e);
const profile = async (id) => must(await admin.from("profiles").select("*").eq("id", id).maybeSingle());
let gid = 1000;
const PASSWORD = "demo-password-1";

async function emailUser(email, handle, confirmed = true) {
  const { user } = must(await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: confirmed, user_metadata: { handle, display_name: handle } }));
  must(await admin.from("songs").insert({ owner_id: user.id, title: `Song of ${handle}` }).select());
  return user;
}
const songsOf = async (id) => must(await admin.from("songs").select("id").eq("owner_id", id)).length;

const errors = [];
async function newPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, ...opts });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.setDefaultTimeout(20_000);
  return page;
}
const sessionUser = (page) =>
  page.evaluate(() => {
    const k = Object.keys(localStorage).find((x) => /^sb-.*-auth-token$/.test(x));
    return k ? (JSON.parse(localStorage.getItem(k))?.user?.id ?? null) : null;
  });
const gitHubButton = (page) => page.getByRole("button", { name: "Continue with GitHub" });
const path = (page) => new URL(page.url()).pathname;
const waitPath = (page, p) => page.waitForURL((u) => u.pathname === p);

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("no service switched on: the page looks like today, with no button and no divider", async () => {
  const page = await newPage();
  await page.route("**/auth/v1/settings", (r) => r.fulfill({ json: { external: { email: true, github: false } } }));
  await page.goto(`${BASE}/auth`);
  await page.getByRole("button", { name: "Sign in", exact: true }).last().waitFor();
  await page.waitForTimeout(1500);
  assert.equal(await page.getByRole("button", { name: /Continue with/ }).count(), 0);
  assert.equal(await page.getByText("or use your email").count(), 0);
  await page.screenshot({ path: `${OUT}/01-none-on.png`, fullPage: true });
});

test("settings can't be read: no dead button", async () => {
  const page = await newPage();
  await page.route("**/auth/v1/settings", (r) => r.abort());
  await page.goto(`${BASE}/auth`);
  await page.waitForTimeout(3000);
  assert.equal(await page.getByRole("button", { name: /Continue with/ }).count(), 0);
});

const ALL = { external: { email: true, google: true, github: true, facebook: true, discord: true, apple: true } };
const only = (n) => ({ external: Object.fromEntries(Object.keys(ALL.external).slice(0, n + 1).map((k) => [k, true])) });

/** Names under the logos that are wider than their tile. */
const spills = (page) => page.evaluate(() => [...document.querySelectorAll(".pass-social")].filter((b) => b.querySelector("span").getBoundingClientRect().width > b.clientWidth).map((b) => b.textContent));

/** WCAG contrast of every visible piece of text on the pass against the nearest solid color behind it. */
const lowContrast = (page) =>
  page.evaluate(() => {
    const lum = ([r, g, b]) => {
      const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const nums = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const bad = [];
    for (const el of document.querySelectorAll("main *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own || !el.offsetParent || el.closest("[aria-hidden=true] svg") || el.classList.contains("sr-only")) continue;
      let at = el;
      let bg = null;
      while (at && !bg) {
        const c = nums(getComputedStyle(at).backgroundColor);
        if (c.length === 3 || c[3] === 1) bg = c;
        at = at.parentElement;
      }
      const fg = nums(getComputedStyle(el).color);
      const [a, b] = [lum(fg), lum(bg ?? [14, 13, 11])].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < 4.5) bad.push(`${el.textContent.trim().slice(0, 30)}: ${ratio.toFixed(2)}`);
    }
    return bad;
  });

const LOOKS = [
  ["phone", {}],
  ["small", { viewport: { width: 360, height: 640 } }],
  ["narrow", { viewport: { width: 320, height: 640 } }],
  ["desktop", { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }],
];
const PREFS = { simple: { simple: true }, large: { largeText: true } };

test("all five on: sign in fits one phone screen, nothing sideways, text is readable", async () => {
  for (const [name, opts] of LOOKS) {
    const page = await newPage(opts);
    await page.route("**/auth/v1/settings", (r) => r.fulfill({ json: ALL }));
    await page.goto(`${BASE}/auth`);
    await page.getByRole("button", { name: "Continue with Apple" }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.getByRole("button", { name: /Continue with/ }).count(), 5);
    await page.screenshot({ path: `${OUT}/02-signin-${name}.png` });
    await page.screenshot({ path: `${OUT}/02-signin-${name}-full.png`, fullPage: true });
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} scrolls sideways`);
    const box = await page.locator(".pass-go").boundingBox();
    assert.ok(box.y + box.height <= page.viewportSize().height, `${name}: the Sign in button is below the screen (${Math.round(box.y + box.height)})`);
    const tall = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    console.log(`    ${name}: ${tall <= 0 ? "no scrolling" : `${tall}px of scrolling`}`);
    if (name === "phone" || name === "desktop") assert.ok(tall <= 0, `${name} scrolls ${tall}px`);
    assert.deepEqual(await spills(page), [], `${name} names`);
    assert.deepEqual(await lowContrast(page), [], `${name} contrast`);
  }
});

test("sign-up steps, link, reset, one to four services, Simpler look and Larger text", async () => {
  const page = await newPage();
  await page.route("**/auth/v1/settings", (r) => r.fulfill({ json: ALL }));
  await page.goto(`${BASE}/auth?mode=signup`);
  await page.getByRole("button", { name: "Continue with Apple" }).waitFor();
  await page.screenshot({ path: `${OUT}/03-signup-1.png` });
  await page.getByRole("button", { name: "Next: pick your handle" }).click();
  await page.getByText("Enter your email address.").waitFor();
  await page.screenshot({ path: `${OUT}/03-signup-1-errors.png` });
  assert.deepEqual(await lowContrast(page), []);
  await page.getByLabel("Email").fill("handle@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Next: pick your handle" }).click();
  await page.getByLabel("Handle", { exact: true }).fill("night_static");
  await page.screenshot({ path: `${OUT}/03-signup-2.png` });
  assert.ok((await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)) <= 0, "the handle step scrolls");
  assert.deepEqual(await lowContrast(page), []);
  for (const m of ["link", "forgot"]) {
    await page.goto(`${BASE}/auth?mode=${m}`);
    await page.locator(".pass-go").waitFor();
    await page.screenshot({ path: `${OUT}/03-${m}.png` });
  }
  for (const n of [1, 2, 3, 4]) {
    const p = await newPage();
    await p.route("**/auth/v1/settings", (r) => r.fulfill({ json: only(n) }));
    await p.goto(`${BASE}/auth`);
    await p.getByRole("button", { name: "Continue with Google" }).waitFor();
    assert.equal(await p.getByRole("button", { name: /Continue with/ }).count(), n);
    await p.screenshot({ path: `${OUT}/03-services-${n}.png` });
  }
  for (const [name, prefs] of Object.entries(PREFS)) {
    const p = await newPage();
    await p.addInitScript((v) => localStorage.setItem("onus:display", JSON.stringify(v)), prefs);
    await p.route("**/auth/v1/settings", (r) => r.fulfill({ json: ALL }));
    await p.goto(`${BASE}/auth`);
    await p.getByRole("button", { name: "Continue with Apple" }).waitFor();
    await p.screenshot({ path: `${OUT}/03-look-${name}.png` });
    assert.ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} scrolls sideways`);
    assert.deepEqual(await spills(p), [], `${name} names`);
    assert.deepEqual(await lowContrast(p), [], `${name} contrast`);
  }
});

test("making an account with an email: a taken handle is said at once, then the email goes out", async () => {
  await emailUser("holder@example.com", "taken_one");
  const page = await newPage();
  await page.goto(`${BASE}/auth?mode=signup`);
  await page.getByLabel("Email").fill("fresh@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Next: pick your handle" }).click();
  await page.getByLabel("Handle", { exact: true }).fill("Taken_One");
  await page.getByRole("button", { name: "Create account" }).last().click();
  await page.getByText("That handle is taken").waitFor();
  assert.equal((await byEmail("fresh@example.com")).length, 0);
  await page.getByLabel("Handle", { exact: true }).fill("fresh_one");
  await page.getByLabel(/How did you find ONUS/).selectOption("friend");
  await page.locator(".pass-go").click();
  await page.getByRole("heading", { name: "Check your email" }).waitFor();
  await page.screenshot({ path: `${OUT}/03-check-email.png` });
  const [u] = await byEmail("fresh@example.com");
  assert.equal((await profile(u.id)).handle, "fresh_one");
});

test("same email as an existing account: same account, songs still there, next page kept", async () => {
  const u = await emailUser("same@example.com", "samey");
  setPerson({ id: ++gid, email: "same@example.com" });
  const page = await newPage();
  await page.goto(`${BASE}/auth?next=/settings`);
  await gitHubButton(page).click();
  await waitPath(page, "/settings");
  assert.equal(await sessionUser(page), u.id);
  assert.equal((await byEmail("same@example.com")).length, 1);
  assert.equal(await songsOf(u.id), 1);
  assert.equal((await profile(u.id)).handle, "samey");
  // The password still works too.
  const c = createClient(SB_URL, SB_ANON, { auth: { persistSession: false } });
  assert.equal(must(await c.auth.signInWithPassword({ email: "same@example.com", password: PASSWORD })).user.id, u.id);
  await page.getByRole("heading", { name: "Ways to sign in" }).scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "Disconnect GitHub", exact: true }).waitFor();
  await page.screenshot({ path: `${OUT}/04-settings-connected.png` });
});

test("disconnect asks first, then GitHub is off the account and the account stays", async () => {
  const u = await emailUser("off@example.com", "offy");
  setPerson({ id: ++gid, email: "off@example.com" });
  const page = await newPage();
  await page.goto(`${BASE}/auth?next=/settings`);
  await gitHubButton(page).click();
  await page.getByRole("button", { name: "Disconnect GitHub", exact: true }).click();
  await page.waitForTimeout(500);
  await page.getByRole("dialog").screenshot({ path: `${OUT}/05-disconnect.png` });
  await page.getByRole("dialog").getByRole("button", { name: "Disconnect", exact: true }).click();
  await page.getByRole("button", { name: "Connect GitHub", exact: true }).waitFor();
  const { user } = must(await admin.auth.admin.getUserById(u.id));
  assert.deepEqual(user.identities.map((i) => i.provider), ["email"]);
  assert.equal(await songsOf(u.id), 1);
});

test("a new person: picks a handle, real name from GitHub is not shown, then goes on", async () => {
  setPerson({ id: ++gid, email: "new@example.com" });
  const page = await newPage();
  await page.goto(`${BASE}/auth?mode=signup&next=/help`);
  await gitHubButton(page).click();
  await waitPath(page, "/auth/welcome");
  const [u] = await byEmail("new@example.com");
  assert.doesNotMatch((await profile(u.id)).display_name, /Demo Person/);
  await page.getByRole("heading", { name: "Put your name on it" }).waitFor();
  await page.screenshot({ path: `${OUT}/06-welcome.png` });
  await page.getByLabel("Handle", { exact: true }).fill("samey");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.getByText("That handle is taken").waitFor();
  await page.getByLabel("Handle", { exact: true }).fill("newbie_1");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await waitPath(page, "/help");
  assert.equal((await profile(u.id)).handle, "newbie_1");
  // The next sign-in skips the handle page.
  const again = await newPage();
  await again.goto(`${BASE}/auth?next=/help`);
  await gitHubButton(again).click();
  await waitPath(again, "/help");
  assert.equal(await sessionUser(again), u.id);
});

test("different email, has an account: undo the new one, sign in the old way, connect, sign in by GitHub", async () => {
  const u = await emailUser("old@example.com", "oldie");
  setPerson({ id: ++gid, email: "relay123@privaterelay.example.com" });
  const page = await newPage();
  await page.goto(`${BASE}/auth`);
  await gitHubButton(page).click();
  await waitPath(page, "/auth/welcome");
  await page.getByRole("button", { name: "Use my other account" }).click();
  await page.getByRole("dialog").screenshot({ path: `${OUT}/07-undo.png` });
  await page.getByRole("button", { name: "Remove it and go back" }).click();
  await waitPath(page, "/auth");
  assert.equal((await byEmail("relay123@privaterelay.example.com")).length, 0);
  assert.equal(new URL(page.url()).searchParams.get("next"), "/settings");
  await page.getByText("The new account is gone").waitFor();
  await page.screenshot({ path: `${OUT}/07b-after-undo.png` });
  await page.getByLabel("Email").fill("old@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await waitPath(page, "/settings");
  await page.getByRole("button", { name: "Connect GitHub", exact: true }).click();
  await page.getByRole("button", { name: "Disconnect GitHub", exact: true }).waitFor();
  assert.equal(await sessionUser(page), u.id);
  const fresh = await newPage();
  await fresh.goto(`${BASE}/auth?next=/help`);
  await gitHubButton(fresh).click();
  await waitPath(fresh, "/help");
  assert.equal(await sessionUser(fresh), u.id);
  assert.equal(await songsOf(u.id), 1);
});

test("connecting a GitHub account that belongs to someone else is refused and nobody is switched", async () => {
  setPerson({ id: ++gid, email: "first@example.com" });
  const a = await newPage();
  await a.goto(`${BASE}/auth`);
  await gitHubButton(a).click();
  await waitPath(a, "/auth/welcome");
  const u = await emailUser("second@example.com", "second");
  const page = await newPage();
  await page.goto(`${BASE}/auth?next=/settings`);
  await page.getByLabel("Email").fill("second@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Connect GitHub", exact: true }).click();
  await page.getByText("already signs in to a different ONUS account").waitFor();
  await page.screenshot({ path: `${OUT}/08-taken.png` });
  assert.equal(await sessionUser(page), u.id);
});

test("leaving GitHub halfway: a plain message, still signed out; while connecting, still signed in", async () => {
  setDeny();
  const page = await newPage();
  await page.goto(`${BASE}/auth?next=/help`);
  await gitHubButton(page).click();
  await page.getByText("You left GitHub before the sign-in finished").waitFor();
  await page.screenshot({ path: `${OUT}/09-cancelled.png` });
  assert.equal(await sessionUser(page), null);
  assert.equal(new URL(page.url()).search, "");
  const u = await emailUser("cancel@example.com", "cancely");
  await page.goto(`${BASE}/auth?next=/settings`);
  await page.getByLabel("Email").fill("cancel@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Connect GitHub", exact: true }).click();
  await page.getByText("GitHub wasn't connected").waitFor();
  assert.equal(await sessionUser(page), u.id);
});

test("an email GitHub has not confirmed never opens someone's account", async () => {
  const u = await emailUser("victim@example.com", "victim");
  setPerson({ id: ++gid, email: "victim@example.com", verified: false });
  const page = await newPage();
  await page.goto(`${BASE}/auth`);
  await gitHubButton(page).click();
  await waitPath(page, "/auth/callback");
  await page.getByRole("heading", { name: "You're not signed in yet" }).waitFor();
  await page.screenshot({ path: `${OUT}/10-unconfirmed.png` });
  assert.equal(await sessionUser(page), null);
  const { user } = must(await admin.auth.admin.getUserById(u.id));
  assert.deepEqual(user.identities.map((i) => i.provider), ["email"]);
});

test("the Android app: out to the phone's browser, back into the app, signed in only there", async () => {
  const u = await emailUser("droid@example.com", "droid");
  setPerson({ id: ++gid, email: "droid@example.com" });
  const APP = "http://127.0.0.1:4173"; // a second address, like the app's own, so its return page must be allowed on its own
  const androidUa = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
  const app = await newPage({ userAgent: `${androidUa} ONUS-Android` });
  // ?app=1 shows the app's own frame on the android-app branch; the website branch ignores it.
  await app.goto(`${APP}/auth?app=1&next=/help`);
  await gitHubButton(app).waitFor();
  await app.screenshot({ path: `${OUT}/12-in-the-app.png` });
  // The app hands every address outside ONUS to the phone's browser: catch it instead of following it.
  let out = null;
  await app.route("**/auth/v1/authorize**", (r) => {
    out = r.request().url();
    return r.abort();
  });
  await gitHubButton(app).click();
  for (let i = 0; i < 50 && !out; i++) await app.waitForTimeout(100);
  assert.ok(out, "the app never left for the service");
  const phone = await newPage({ userAgent: androidUa });
  await phone.goto(out);
  await waitPath(phone, "/auth/app");
  const link = phone.getByRole("link", { name: "Open the ONUS app" });
  await link.waitFor();
  await phone.screenshot({ path: `${OUT}/11-back-to-app.png` });
  const intent = await link.getAttribute("href");
  assert.match(intent, /^intent:\/\/open\/auth\/callback\?code=[^#]+#Intent;scheme=onus;package=com\.spottventures\.onus;end$/);
  const back = intent.match(/^intent:\/\/open(\/[^#]*)#/)[1];
  assert.equal(await sessionUser(phone), null);
  // The code is useless anywhere but in the app that asked for it.
  await phone.goto(`${APP}${back}`);
  await phone.getByText("took too long or was already used").waitFor();
  assert.equal(await sessionUser(phone), null);
  await app.goto(`${APP}${back}`);
  await waitPath(app, "/help");
  assert.equal(await sessionUser(app), u.id);
});

/* ---------------- Google, straight from ONUS's own address ---------------- */

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
/** A stand-in for Google's page: remembers what ONUS asked and answers like Google, in the # part. */
const googleStandIn = (ctx, seen, answer) =>
  ctx.route("https://accounts.google.com/**", (r) => {
    const q = new URL(r.request().url()).searchParams;
    seen.push(q);
    const token = `${b64({ alg: "none" })}.${b64({ aud: q.get("client_id"), nonce: q.get("nonce") })}.x`;
    const hash = new URLSearchParams(answer ? answer(q) : { state: q.get("state"), id_token: token, authuser: "0" });
    return r.fulfill({ status: 302, headers: { location: `${q.get("redirect_uri")}#${hash}` } });
  });
/** Supabase can't check a made-up Google note, so this does its nonce check and answers with the person's real session. */
const supabaseStandIn = (ctx, asked, email) =>
  ctx.route("**/auth/v1/token?grant_type=id_token", async (r) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    const body = r.request().postDataJSON();
    asked.push({ body, bearer: r.request().headers().authorization });
    const claims = JSON.parse(Buffer.from(body.id_token.split(".")[1], "base64url").toString());
    if (createHash("sha256").update(body.nonce ?? "").digest("hex") !== claims.nonce)
      return r.fulfill({ status: 400, headers: cors, json: { code: 400, error_code: "validation_failed", msg: "Nonces mismatch" } });
    const c = createClient(SB_URL, SB_ANON, { auth: { persistSession: false } });
    return r.fulfill({ headers: cors, json: must(await c.auth.signInWithPassword({ email, password: PASSWORD })).session });
  });
const googleOn = (page) => page.route("**/auth/v1/settings", (r) => r.fulfill({ json: ALL }));
const googleButton = (page) => page.getByRole("button", { name: "Continue with Google" });

test("Google answers ONUS's own address: signed in, next page kept, nothing left in the address", async () => {
  const u = await emailUser("goog@example.com", "googy");
  const page = await newPage();
  const seen = [];
  const asked = [];
  await googleStandIn(page.context(), seen);
  await supabaseStandIn(page.context(), asked, "goog@example.com");
  await googleOn(page);
  await page.goto(`${BASE}/auth?next=/help`);
  await googleButton(page).click();
  await waitPath(page, "/help");
  assert.equal(await sessionUser(page), u.id);
  assert.equal(seen[0].get("redirect_uri"), `${BASE}/auth/callback`);
  assert.equal(seen[0].get("response_type"), "id_token");
  assert.notEqual(asked[0].body.nonce, seen[0].get("nonce"), "the raw nonce went to Google");
  assert.equal(asked[0].body.provider, "google");
  assert.equal(new URL(page.url()).hash, "");
  assert.equal(await page.evaluate(() => localStorage.getItem("onus:social-login")), null);
});

test("connecting Google from Settings goes on the account that is signed in", async () => {
  const u = await emailUser("goolink@example.com", "goolinky");
  const page = await newPage();
  const asked = [];
  await googleStandIn(page.context(), []);
  await supabaseStandIn(page.context(), asked, "goolink@example.com");
  await googleOn(page);
  await page.goto(`${BASE}/auth?next=/settings`);
  await page.getByLabel("Email").fill("goolink@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator("form").getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Connect Google", exact: true }).click();
  await page.getByText("Google is connected").waitFor();
  assert.equal(asked[0].body.link_identity, true);
  const claims = JSON.parse(Buffer.from(asked[0].bearer.split(".")[1], "base64url").toString());
  assert.equal(claims.sub, u.id);
  assert.equal(await sessionUser(page), u.id);
});

test("a Google answer ONUS did not ask for signs nobody in", async () => {
  // Someone else's answer: a wrong state never reaches Supabase.
  const page = await newPage();
  const asked = [];
  await googleStandIn(page.context(), [], (q) => ({ state: "someone-else", id_token: `x.${b64({ nonce: q.get("nonce") })}.x` }));
  await supabaseStandIn(page.context(), asked, "goog@example.com");
  await googleOn(page);
  await page.goto(`${BASE}/auth`);
  await googleButton(page).click();
  await page.getByText("took too long or was already used").waitFor();
  assert.equal(asked.length, 0);
  assert.equal(await sessionUser(page), null);
  // An answer out of the blue, with no trip started here.
  await page.goto(`${BASE}/auth/callback#state=x&id_token=x.y.z`);
  await page.getByText("took too long or was already used").waitFor();
  assert.equal(asked.length, 0);
  // Leaving Google's page.
  const left = await newPage();
  await googleStandIn(left.context(), [], (q) => ({ state: q.get("state"), error: "access_denied" }));
  await googleOn(left);
  await left.goto(`${BASE}/auth`);
  await googleButton(left).click();
  await left.getByText("You left Google before the sign-in finished").waitFor();
  assert.equal(new URL(left.url()).hash, "");
});

test("the real sign-in server refuses a made-up Google note", async () => {
  const page = await newPage();
  await googleStandIn(page.context(), []);
  await googleOn(page);
  await page.goto(`${BASE}/auth`);
  await googleButton(page).click();
  await page.getByRole("heading", { name: "You're not signed in yet" }).waitFor();
  assert.equal(await sessionUser(page), null);
});

test("Google in the Android app: ONUS's own return page, and the answer works only in the app", async () => {
  const u = await emailUser("googdroid@example.com", "googdroid");
  const APP = "http://127.0.0.1:4173";
  const androidUa = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
  const app = await newPage({ userAgent: `${androidUa} ONUS-Android` });
  const asked = [];
  await supabaseStandIn(app.context(), asked, "googdroid@example.com");
  await googleOn(app);
  await app.goto(`${APP}/auth?app=1&next=/help`);
  let out = null;
  await app.route("https://accounts.google.com/**", (r) => {
    out = r.request().url();
    return r.abort();
  });
  await googleButton(app).click();
  for (let i = 0; i < 50 && !out; i++) await app.waitForTimeout(100);
  assert.ok(out, "the app never left for Google");
  assert.equal(new URL(out).searchParams.get("redirect_uri"), `${APP}/auth/app`);
  const phone = await newPage({ userAgent: androidUa });
  const wrong = [];
  await googleStandIn(phone.context(), []);
  await supabaseStandIn(phone.context(), wrong, "googdroid@example.com");
  await phone.goto(out);
  await waitPath(phone, "/auth/app");
  const link = phone.getByRole("link", { name: "Open the ONUS app" });
  await link.waitFor();
  const back = (await link.getAttribute("href")).match(/^intent:\/\/open(\/[^#]*)#Intent;/)[1];
  assert.match(back, /^\/auth\/callback\?id_token=/);
  await phone.goto(`${APP}${back}`);
  await phone.getByText("took too long or was already used").waitFor();
  assert.equal(wrong.length, 0);
  assert.equal(await sessionUser(phone), null);
  await app.goto(`${APP}${back}`);
  await waitPath(app, "/help");
  assert.equal(await sessionUser(app), u.id);
});

let bad = 0;
for (const [name, fn] of tests) {
  const before = errors.length;
  try {
    await fn();
    assert.deepEqual(errors.slice(before), []);
    console.log(`ok - ${name}`);
  } catch (err) {
    bad++;
    console.log(`NOT OK - ${name}\n    ${String(err?.message ?? err).split("\n").slice(0, 12).join("\n    ")}`);
    let i = 0;
    for (const ctx of browser.contexts())
      for (const p of ctx.pages()) {
        console.log(`    page: ${p.url().slice(0, 200)}`);
        await p.screenshot({ path: `${OUT}/fail-${tests.findIndex((t) => t[0] === name)}-${i++}.png`, fullPage: true }).catch(() => undefined);
      }
  }
  for (const ctx of browser.contexts()) await ctx.close();
}
await browser.close();
gh.close();
console.log(`\n${tests.length - bad} of ${tests.length} passed`);
process.exit(bad ? 1 : 0);
