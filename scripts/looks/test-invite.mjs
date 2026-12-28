// The invite to the Android test: the pop-up on the website, each answer, the link, Settings, and the owner's button and page. Demo data only.
import { uuid } from "../mock-data.mjs";

const LINK = "https://play.google.com/apps/internaltest/0000000000";

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  const json = (r, body) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  /** A small stand-in for the invite on the server. */
  const invited = (start = {}) => {
    const i = { state: "asked", email: null, laters: 0, way: "list", link: null, group_page: null, ...start };
    let unread = i.state === "sent" ? "test_link" : "test_invite";
    const said = [];
    const asked = [];
    const routes = [
      [`${SUPABASE}/rest/v1/rpc/whats_waiting*`, (r) => json(r, { at: new Date().toISOString(), messages: 0, notes: unread ? 1 : 0, from: [], kinds: unread ? [unread] : [], news: [] })],
      [`${SUPABASE}/rest/v1/rpc/my_test_invite*`, (r) => { asked.push(1); return json(r, i); }],
      [`${SUPABASE}/rest/v1/rpc/test_invite_answer*`, (r) => {
        const { p_answer: a, p_email: e } = r.request().postDataJSON();
        said.push(e ? `${a} ${e}` : a);
        unread = null;
        if (a === "yes") Object.assign(i, i.way === "group" ? { state: "sent", link: LINK, group_page: "https://groups.google.com/g/demo-testers/about" } : { state: "waiting", email: e });
        if (a === "later") i.laters += 1;
        if (a === "no" || a === "iphone") i.state = a;
        if (a === "off") Object.assign(i, { state: "off", email: null, link: null });
        return json(r, i);
      }],
    ];
    return { i, said, asked, routes };
  };
  const pop = (p) => p.getByTestId("test-invite");
  const press = (p, name) => pop(p).getByRole("button", { name, exact: true }).click();
  const inside = async (p) => { const b = await pop(p).locator(".al-slip").boundingBox(); const v = p.viewportSize(); return Boolean(b) && b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height; };

  // 1. The four steps on a phone.
  const one = invited();
  const p = await open("/", { routes: one.routes });
  say("the pop-up asks", await seen(pop(p).getByRole("heading", { name: "Want to try ONUS on your Android phone?" })));
  await p.waitForTimeout(700);
  await picture(p, "1-asks");
  await press(p, "Yes, I'm in");
  const box = pop(p).getByRole("textbox", { name: "Google email" });
  say("the email box is ready to type in", await box.evaluate((e) => e === document.activeElement));
  await box.fill("not an email");
  await press(p, "Put me on the list");
  say("a wrong email is said, not sent", (await seen(pop(p).getByRole("alert"))) && one.said.length === 0);
  await box.fill(" Demo.Listener@gmail.com ");
  await picture(p, "2-email");
  await press(p, "Put me on the list");
  say("in line, with the email", (await seen(pop(p).getByRole("heading", { name: "You're in line" }))) && one.said[0] === "yes demo.listener@gmail.com", JSON.stringify(one.said));
  await picture(p, "3-in-line");
  await press(p, "Got it");
  say("Got it closes it", (await pop(p).count()) === 0);
  const two = invited({ state: "sent", email: "demo.listener@gmail.com", link: LINK });
  const l = await open("/", { routes: two.routes });
  say("the link drops in", (await pop(l).getByRole("link", { name: "Get ONUS on Google Play" }).getAttribute("href")) === LINK);
  await l.waitForTimeout(900);
  await picture(l, "4-link");
  await press(l, "It won't open");
  say("help when it won't open", await seen(pop(l).getByText(/check who is signed in/)));
  await pop(l).getByRole("button", { name: "Close this alert" }).click();
  await l.waitForTimeout(400);
  say("closing it marks it seen", two.said.at(-1) === "seen" && (await pop(l).count()) === 0, JSON.stringify(two.said));

  // 2. Later asks once more, on another day. No never asks again. Nobody else is asked for anything.
  const later = invited();
  const t = await open("/", { routes: later.routes });
  await press(t, "Later");
  await t.reload();
  await t.waitForTimeout(1500);
  say("Later stays away today", (await pop(t).count()) === 0 && later.said.join() === "later");
  await t.evaluate(() => { const [who] = localStorage.getItem("onus.testInvite.again").split(" "); localStorage.setItem("onus.testInvite.again", `${who} 1`); });
  await t.reload();
  say("and asks once more the next day", await seen(pop(t)));
  await press(t, "Later");
  await t.reload();
  await t.waitForTimeout(1500);
  say("then never by itself", (await pop(t).count()) === 0 && (await t.evaluate(() => localStorage.getItem("onus.testInvite.again"))) === null);
  const no = invited();
  const n = await open("/", { routes: no.routes });
  await press(n, "I have an iPhone");
  say("iPhone has its own answer", await seen(pop(n).getByRole("heading", { name: "iPhone is on the way" })));
  await picture(n, "iphone");
  const plain = await open("/");
  const calls = [];
  plain.on("request", (r) => /test_invite|admin_test/.test(r.url()) && calls.push(r.url()));
  await plain.reload();
  await plain.waitForTimeout(1500);
  say("someone who isn't invited sends nothing extra", calls.length === 0, calls.join());

  // 3. The group way: no email, both links at once.
  const g = invited({ way: "group" });
  const gp = await open("/", { routes: g.routes });
  await press(gp, "Yes, I'm in");
  say("the group way needs no email", (await seen(pop(gp).getByRole("link", { name: "join the tester group" }))) && g.said.join() === "yes");
  await picture(gp, "group");

  // 4. Settings holds it for good.
  const s = await open("/settings#android-test", { routes: invited({ state: "sent", email: "demo.listener@gmail.com", link: LINK }).routes });
  const card = s.locator("#android-test");
  say("Settings has the link too, and no pop-up on top", (await seen(card.getByRole("link", { name: "Get ONUS on Google Play" }))) && (await pop(s).count()) === 0);
  await picture(card, "settings");

  // 5. The owner: the button on a member's page, then the page in the admin panel.
  const who = await open("/u/demo_creator");
  const has = who.getByRole("link", { name: "Has the Android test link" });
  say("a member's page says where they are", await seen(has));
  const ask = await open(`/admin/users/${uuid(6)}`);
  await ask.getByRole("button", { name: "Invite to the Android test" }).click();
  say("one press asks", await seen(ask.getByRole("link", { name: "Asked to join the Android test" })));
  for (const wide of [false, true]) {
    const a = await open("/admin/android-test", { wide });
    const send = a.getByRole("button", { name: "Added, send the link" });
    say(`the admin page fits, ${wide ? "computer" : "phone"}`, (await seen(send)) && (await sideways(a)) <= 0);
    await a.screenshot({ path: `${process.argv[3] ?? "out"}/${APP ? "app" : "site"}-test-invite-admin-${wide ? "wide" : "phone"}.png`, fullPage: true });
    if (!wide) say("its buttons are thumb size", (await send.boundingBox()).height >= 44 && (await send.boundingBox()).width > 250);
  }

  // 6. Every shape, with the longest step.
  for (const size of [[320, 640], [360, 374], [840, 380], [768, 830], [1280, 800]]) {
    const z = await open("/", { size, wide: size[0] > 900, routes: invited().routes });
    await seen(pop(z));
    await z.waitForTimeout(700);
    const first = await inside(z);
    await press(z, "Yes, I'm in");
    await pop(z).getByRole("button", { name: "Put me on the list" }).scrollIntoViewIfNeeded();
    say(`it fits at ${size.join("x")}`, first && (await inside(z)) && (await sideways(z)) <= 0);
    await picture(z, `shape-${size.join("x")}`);
  }
};
