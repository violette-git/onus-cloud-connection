// Social sign-in, end to end, in a real Chrome against a real (local, throwaway) Supabase and a stand-in GitHub.
// Runs in GitHub Actions (.github/workflows/social-login-check.yml). Needs: SB_URL, SB_ANON, SB_SERVICE and the
// site served at BASE, built with VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY pointing at that Supabase.
import assert from "node:assert/strict";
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
  await page.waitForLoadState("networkidle");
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

test("all five on: how the sign-in and sign-up pages look", async () => {
  const all = { external: { email: true, google: true, github: true, facebook: true, discord: true, apple: true } };
  for (const [name, opts] of [["phone", {}], ["desktop", { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }], ["narrow", { viewport: { width: 320, height: 640 } }]]) {
    const page = await newPage(opts);
    await page.route("**/auth/v1/settings", (r) => r.fulfill({ json: all }));
    await page.goto(`${BASE}/auth`);
    await page.getByRole("button", { name: "Continue with Apple" }).waitFor();
    assert.equal(await page.getByRole("button", { name: /Continue with/ }).count(), 5);
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${name} scrolls sideways`);
    await page.screenshot({ path: `${OUT}/02-all-on-${name}.png`, fullPage: true });
    if (name === "phone") {
      await page.goto(`${BASE}/auth?mode=signup`);
      await page.getByRole("button", { name: "Continue with Apple" }).waitFor();
      await page.screenshot({ path: `${OUT}/03-signup-phone.png`, fullPage: true });
    }
  }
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
  await page.getByRole("heading", { name: "Pick your handle" }).waitFor();
  await page.screenshot({ path: `${OUT}/06-welcome.png`, fullPage: true });
  await page.getByLabel("Handle").first().fill("samey");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await page.getByText("That handle is taken").waitFor();
  await page.getByLabel("Handle").first().fill("newbie_1");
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
