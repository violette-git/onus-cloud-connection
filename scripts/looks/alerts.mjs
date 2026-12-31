// Alerts inside ONUS: the slip, the counts, the two lists and the switches. Demo data only.
import { uuid } from "../mock-data.mjs";

const iso = (mins) => new Date(Date.now() - mins * 60000).toISOString();
const ada = { id: uuid(6700), handle: "demo_friend_1", display_name: "Ada Quill", avatar_url: null };
const bo = { id: uuid(6701), handle: "demo_friend_2", display_name: "Demo friend with a very long name", avatar_url: null };
const like = (n, actor) => ({ id: uuid(n), kind: "song_like", actor, song_id: uuid(701), song_title: "Demo song: Porch Light", created_at: iso(0) });
const MAIL = { id: uuid(9901), kind: "message", actor: ada, body: "Demo words: that second verse is ridiculous. Can I send you a take on it tonight?", has_song: false, group_id: null, created_at: iso(0) };

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  /** Answers the look for what waits. The second look brings `news`. */
  const waits = (news = [], more = {}) => {
    const asked = [];
    const route = [`${SUPABASE}/rest/v1/rpc/whats_waiting*`, (r) => {
      asked.push(r.request().postDataJSON());
      const second = asked.length === 2;
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ at: new Date().toISOString(), messages: 3, notes: 7, from: ["Ada Quill", "Demo crew"], kinds: ["comment", "song_like", "follow"], news: second ? news : [], ...more }) });
    }];
    return { asked, route };
  };
  const old = [];
  const notOld = ["messages_waiting", "notifications"].map((path) => [`${SUPABASE}/rest/v1/**${path}*`, (r) => { old.push(r.request().url()); return r.fallback(); }]);
  const slip = (p) => p.getByTestId("slip");
  /** The next look is ten seconds away: coming back to the page asks at once. */
  const again = (p) => p.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));
  const inside = async (p, l) => { const b = await l.boundingBox(); const v = p.viewportSize(); return Boolean(b) && b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width && b.y + b.height <= v.height; };

  // 1. A message arrives while something else is on screen.
  const one = waits([MAIL]);
  const p = await open("/", { routes: [one.route, ...notOld] });
  const count = p.locator(APP ? ".oa-tabs .al-n" : ".nav-bell .al-n");
  say("the number is messages and notifications together", (await seen(count)) && (await count.textContent()) === "10");
  say("one look at the start, and none of the old ones", one.asked.length === 1 && old.length === 0, JSON.stringify([one.asked, old]));
  say("nothing drops in for what was there already", (await slip(p).count()) === 0);
  await again(p);
  say("a message drops in", (await seen(slip(p).getByText("Ada Quill"))) && (await seen(slip(p).getByText(/second verse/))));
  await p.waitForTimeout(600);
  say("the slip is whole on the screen", await inside(p, slip(p)));
  await picture(p, "phone-slip");
  await slip(p).getByRole("link").click();
  say("a tap opens the talk and the slip goes", (await p.waitForURL(/\/inbox\/demo_friend_1$/).then(() => true, () => false)) && (await slip(p).count()) === 0);

  // 2. Likes together, over the player in the app; closed with its button; gone by itself.
  const many = waits([like(9911, ada), like(9912, bo), like(9913, { ...ada, handle: "demo_c", display_name: "Cy" })]);
  const l = await open(APP ? "/player" : "/radio", { routes: [many.route] });
  await l.waitForTimeout(1200);
  await again(l);
  say("three likes of a song are one slip", (await seen(slip(l).getByText(/and 2 others$/))) && (await slip(l).count()) === 1, await slip(l).textContent().catch(() => ""));
  await l.waitForTimeout(600);
  await picture(l, "phone-slip-likes");
  if (APP) say("the full player has the bell and its number", await seen(l.locator(".oa-head .al-n")));
  await slip(l).getByRole("button", { name: "Close this alert" }).click();
  say("its button closes it", (await slip(l).count()) === 0);

  // 3. Off means off, and words can stay out.
  const quiet = waits([MAIL, like(9914, ada)]);
  const s = await open("/settings#alerts", { routes: [quiet.route] });
  const box = s.locator("#alerts");
  await box.getByRole("switch", { name: "Likes and reposts" }).click();
  await box.getByRole("switch", { name: "Show what a message says" }).click();
  await box.scrollIntoViewIfNeeded();
  await picture(box, "phone-settings");
  await again(s);
  say("a slip without its words", (await seen(slip(s).getByText("Sent you a message"))) && (await s.getByText(/second verse/).count()) === 0);
  await slip(s).getByRole("button", { name: "Close this alert" }).click();
  await s.waitForTimeout(400);
  say("likes are off", (await slip(s).count()) === 0);

  // 4. The list: new on top with the word, filters, read after a moment without losing the marks.
  const read = [];
  const mark = [`${SUPABASE}/rest/v1/rpc/mark_notifications_read*`, (r) => { read.push(r.request().postDataJSON()); return r.fulfill({ status: 200, contentType: "application/json", body: "null" }); }];
  const n = await open("/notifications", { routes: [waits().route, mark] });
  await seen(n.getByTestId("note"));
  const fresh = n.locator(".al-row[data-new]");
  const had = await fresh.count();
  say("new ones are on top and say NEW", had > 0 && (await fresh.first().getByText("NEW").count()) === 1);
  await picture(n, "phone-notifications");
  await n.waitForTimeout(1700);
  say("looking reads them once, and they keep their mark", read.length === 1 && (await fresh.count()) === had, JSON.stringify(read).slice(0, 80));
  await n.getByRole("button", { name: /^Comments/ }).click();
  say("comments alone", (await n.getByTestId("note").count()) > 0 && (await n.locator('.al-row:not([data-kind="talk"])').count()) === 0);
  say("nothing goes sideways", (await sideways(n)) <= 0);
  await n.getByRole("button", { name: "Mark all read" }).click();
  await n.waitForTimeout(200);
  say("Mark all read takes the marks away", (await fresh.count()) === 0);

  // 5. Messages.
  const m = await open("/inbox", { routes: [waits().route] });
  await seen(m.locator(".al-row"));
  say("an unread talk has its number", await seen(m.locator(".al-row[data-new] .al-n")));
  await picture(m, "phone-messages");
  await m.getByRole("link", { name: /^Notifications/ }).first().click();
  say("the switch goes to the other list", await m.waitForURL(/\/notifications$/).then(() => true, () => false));

  if (APP) {
    const y = await open("/you", { routes: [waits().route] });
    await seen(y.locator(".al-door[data-new]"));
    await picture(y, "phone-you");
    const none = await open("/you", { routes: [waits([], { messages: 0, notes: 0, from: [], kinds: [] }).route] });
    await seen(none.locator(".al-door"));
    say("nothing waiting: no number anywhere", (await none.locator(".al-n").count()) === 0);
    await picture(none, "phone-you-quiet");
  } else {
    const w = await open("/", { wide: true, routes: [waits([MAIL]).route] });
    await w.waitForTimeout(1200);
    await again(w);
    await seen(slip(w));
    await w.waitForTimeout(600);
    say("the number on the tab", /^\(10\) /.test(await w.title()), await w.title());
    // The inbox is an icon in the wide row, so its number has the account button beside it.
    say("the inbox number is clear of the account button", await w.evaluate(() => document.querySelector('.nav-wide a[href="/inbox"] .al-n').getBoundingClientRect().right <= document.querySelector('.nav-wide button[aria-haspopup="menu"]').getBoundingClientRect().left + 0.5));
    await picture(w, "wide-slip");
  }

  // 6. Every shape: a flip's outside, a small phone, a phone on its side, folds both ways.
  for (const size of [[320, 640], [360, 374], [840, 380], [768, 830], [951, 669]]) {
    const z = await open(APP ? "/player" : "/", { size, routes: [waits([MAIL]).route] });
    await z.waitForTimeout(900);
    await again(z);
    const there = await seen(slip(z));
    await z.waitForTimeout(600);
    say(`the slip fits at ${size.join("x")}`, there && (await inside(z, slip(z))) && (await sideways(z)) <= 0);
    await picture(z, `slip-${size.join("x")}`);
    const t = await open(APP ? "/you" : "/notifications", { size, routes: [waits().route, mark] });
    await seen(t.locator(APP ? ".al-door" : ".al-row"));
    // Measured once they have come in, not on the way.
    await t.waitForTimeout(700);
    say(`the lists fit at ${size.join("x")}`, (await sideways(t)) <= 0);
    await picture(t, `list-${size.join("x")}`);
  }
};
