// The fuller feed, reposts, playlists built together and group messages. Demo data only.
import { uuid } from "../mock-data.mjs";
import { menu, openMenu, row as message } from "../talk-fingers.mjs";

const NIGHT = `/songs/${uuid(702)}`;
const GROUP = `/inbox/g/${uuid(9101)}`;
const SMALL = [[320, 640], [360, 374], [768, 830], [844, 390]];

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  /** Notes what the page asks the database to do, and lets the demo answer it. */
  const listen = (path, sent, method = "POST") => [`${SUPABASE}/rest/v1/${path}*`, (route) => {
    const q = route.request();
    if (q.method() === method) sent.push(q.postDataJSON());
    return route.fallback();
  }];
  const small = (l) => l.locator("button, input:not(.sr-only), textarea, label:has(input)").evaluateAll((els) => els.map((e) => [e.getAttribute("aria-label") || e.textContent || e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height < 35.5).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
  /** Nothing in a dialog or sheet can be pushed sideways. */
  const slides = (l) => l.evaluate((e) => { let most = 0; for (let p = e; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) most = Math.max(most, p.scrollWidth - p.clientWidth); return most; });
  const reach = async (b) => {
    await b.scrollIntoViewIfNeeded();
    return b.evaluate((x) => { const k = x.getBoundingClientRect(); return k.top >= 0 && k.bottom <= innerHeight + 0.5 && Boolean(document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2)?.closest("button") === x); });
  };
  const feedAt = APP ? "/feed" : "/";
  const post = (sent) => sent[0] ?? {};

  // 1. The feed: one request, five kinds of card.
  const asked = [];
  const f = await open(feedAt, { routes: [listen("rpc/home_feed_items", asked)] });
  const card = (kind) => f.locator(`[data-feed="${kind}"]`);
  await card("songs").first().waitFor();
  say("songs, likes and a playlist are in the feed", (await card("songs").count()) === 1 && (await card("likes").count()) === 1 && (await card("playlist").count()) === 1);
  say("a big upload is one card", await seen(card("songs").getByText("added 14 songs")));
  say("a repost has the words and the song", (await seen(f.getByText("Demo words: the second verse is why."))) && (await seen(f.getByText(/reposted/i))));
  say("one request brings the feed", asked.length === 1, JSON.stringify(asked));
  say("the feed goes nowhere sideways", (await sideways(f)) <= 0);
  await picture(f, "phone-feed");
  await card("likes").scrollIntoViewIfNeeded();
  await picture(f, "phone-feed-2");

  // 2. Repost, with a line and without.
  const posts = [];
  const p = await open(NIGHT, { routes: [listen("posts", posts)] });
  await p.getByRole("button", { name: "Repost", exact: true }).first().click();
  const box = p.getByTestId("repost");
  await box.getByLabel(/Say why/).fill("Demo words: hear the bridge");
  await p.waitForTimeout(300);
  await picture(p, "phone-repost");
  await box.getByRole("button", { name: "Repost", exact: true }).click();
  say("it says it went out", await seen(p.getByText("Reposted to your followers.")));
  const r = post(posts);
  say("one repost with the song and the words", posts.length === 1 && r.is_repost === true && r.song_id === uuid(702) && r.body === "Demo words: hear the bridge", JSON.stringify(posts));
  const own = await open(`/songs/${uuid(701)}`);
  await own.getByRole("button", { name: "Send to a friend", exact: true }).first().waitFor();
  say("your own song has no Repost", (await own.getByRole("button", { name: "Repost", exact: true }).count()) === 0);

  // 3. A playlist with friends: ask, a no beside the name, and take someone off.
  const invites = [];
  const l = await open(`/playlists/${uuid(1101)}`, { routes: [listen("rpc/playlist_ask", invites)] });
  const who = l.getByTestId("playlist-people");
  await who.waitFor();
  await picture(l, "phone-playlist");
  await who.getByRole("button", { name: "Build it with friends" }).click();
  const pick = l.getByTestId("pick-friends");
  const row = (n) => pick.locator("label").filter({ hasText: n });
  await row("Ada Quill").waitFor();
  say("who is in already can't be asked again", (await seen(pick.getByText("Builds it with you"))) && (await seen(pick.getByText("Has your invite"))) && (await pick.locator("input[type=checkbox]:disabled").count()) === 2);
  await row("Ada Quill").click();
  await row("Bram").click();
  await picture(l, "phone-playlist-ask");
  await pick.getByRole("button", { name: "Ask 2 friends" }).click();
  say("a no is shown beside the person", await seen(pick.getByText("This person isn't joining playlists right now.")));
  say("both were asked once", invites.length === 1 && invites[0].p_who?.length === 2, JSON.stringify(invites));

  const yes = [];
  const j = await open(`/playlists/${uuid(1106)}`, { routes: [listen("rpc/playlist_answer", yes)] });
  await j.getByRole("button", { name: "Join", exact: true }).waitFor();
  await picture(j, "phone-playlist-invite");
  await j.getByRole("button", { name: "Join", exact: true }).click();
  say("saying yes goes out", (await seen(j.getByText("You're in. Add your first song."))) && yes[0]?.p_yes === true, JSON.stringify(yes));
  const t = await open(`/playlists/${uuid(1105)}`);
  await t.getByTestId("playlist-people").waitFor();
  say("a shared playlist says who built it and has a way out", (await seen(t.getByText("Built with"))) && (await seen(t.getByRole("button", { name: "Leave this playlist" }))));
  await picture(t, "phone-playlist-shared");

  // 4. Groups.
  const start = [];
  const i = await open("/inbox", { routes: [listen("rpc/group_start", start)] });
  await i.getByTestId("group-line").first().waitFor();
  say("groups and people are in one list", (await i.getByTestId("group-line").count()) === 2 && (await seen(i.locator('a[href$="/inbox/demo_creator"]'))));
  await picture(i, "phone-inbox");
  await i.getByRole("button", { name: "New group" }).click();
  await i.getByTestId("pick-friends").locator("label").filter({ hasText: "Ada Quill" }).click();
  await i.getByTestId("pick-friends").locator("label").filter({ hasText: "Cleo Marsh" }).click();
  await i.getByLabel("Name", { exact: true }).fill("Demo crew");
  await i.waitForTimeout(200);
  await picture(i, "phone-new-group");
  await i.getByRole("button", { name: "Start with 2 friends" }).click();
  await i.waitForURL(/\/inbox\/g\//).catch(() => undefined);
  say("a new group opens", i.url().includes(GROUP) && start.length === 1 && start[0].p_name === "Demo crew" && start[0].p_who?.length === 2, JSON.stringify(start));

  const said = [];
  const looks = [];
  const g = await open(GROUP, { routes: [listen("rpc/group_say", said), listen("rpc/group_look", looks)] });
  const talk = g.getByTestId("group");
  await talk.waitFor();
  await g.waitForTimeout(500);
  say("names, a song, a line for who came and a message ONUS took away", (await seen(talk.getByRole("link", { name: "Ada Quill" }))) && (await seen(g.getByTestId("sent-song"))) && (await seen(talk.getByText("Demo Creator added you"))) && (await seen(talk.getByText("ONUS took this message away."))));
  const reports = async (words) => {
    await openMenu(g, message(g, words));
    const n = await menu(g).getByRole("button", { name: "Report", exact: true }).count();
    await g.keyboard.press("Escape");
    await menu(g).first().waitFor({ state: "detached" });
    return n;
  };
  say("other people's messages can be reported, yours can't", (await reports("adding it to the drive playlist")) === 1 && (await reports("that bridge though")) === 0);
  await picture(g, "phone-group");
  await g.locator("#message-body").fill("Demo words for everyone");
  await g.getByRole("button", { name: /^Send/ }).last().click();
  await g.waitForTimeout(500);
  say("words go out once", said.length === 1 && said[0].p_body === "Demo words for everyone" && said[0].p_song === null, JSON.stringify(said));
  say("after the first look it asks only for what is new", looks.length >= 2 && looks[0].p_after === null && Boolean(looks.at(-1).p_after), JSON.stringify(looks));
  await g.getByRole("button", { name: "People", exact: true }).click();
  const set = g.getByTestId("group-settings");
  await set.waitFor();
  await g.waitForTimeout(200);
  await picture(g, "phone-group-people");
  say("add, take out, name, quiet and leave are there", (await seen(set.getByRole("button", { name: "Add friends" }))) && (await set.getByRole("button", { name: /^Take .+ out$/ }).count()) === 3 && (await seen(set.getByLabel("Name", { exact: true }))) && (await seen(set.getByRole("switch", { name: "Quiet" }))) && (await seen(set.getByRole("button", { name: "Leave the group" }))));
  const tight = await small(set);
  say("nothing to press is tiny", tight.filter((x) => !/^Quiet| 44x24$/.test(x)).length === 0, tight.join(", "));
  say("the group's sheet can't be pushed sideways", (await slides(set)) <= 0);
  await set.getByRole("button", { name: "Leave the group" }).click();
  say("leaving asks first", await seen(g.getByText("Leave this group?")));
  await g.getByRole("button", { name: "Leave", exact: true }).click();
  await g.waitForURL(/\/inbox$/).catch(() => undefined);
  say("after leaving you are back in the inbox", /\/inbox$/.test(g.url()), g.url());

  // 5. Alerts and settings.
  const n = await open("/notifications");
  await n.getByText("added you to a group.").waitFor();
  say("alerts for a repost, an invite, a group and a song in a playlist", (await seen(n.getByText("reposted your song"))) && (await seen(n.getByText("wants you to build a playlist together:"))) && (await seen(n.getByText(/^.*added Demo song.* to/))) && (await n.locator(`a[href$="${GROUP}"]`).count()) === 1);
  await picture(n, "phone-alerts");
  const kept = [];
  const s = await open("/settings#songs-and-tags", { routes: [listen("social_prefs", kept)] });
  const prefs = s.locator("#songs-and-tags");
  await prefs.getByRole("switch", { name: "Show my likes in my followers' feeds" }).click();
  await s.getByText("Saved.", { exact: true }).waitFor();
  say("likes can stay out of other people's feeds", kept.at(-1)?.likes_in_feed === false && kept.at(-1)?.together_from === "friends", JSON.stringify(kept));
  await picture(prefs, "phone-settings");

  // 6. The app's own ways in.
  if (APP) {
    const x = await open("/explore");
    await x.getByRole("button", { name: /^More for Demo song: Night Bus Home/ }).first().click();
    await x.getByRole("button", { name: /^Repost/ }).last().click();
    await x.getByTestId("repost").getByRole("button", { name: "Repost", exact: true }).waitFor();
    await x.waitForTimeout(400);
    await picture(x, "app-repost-sheet");
    const y = await open("/library");
    say("the library shows an invite and what you build together", (await seen(y.getByText("wants to build it with you"))) && (await seen(y.getByText(/built together/))) && (await seen(y.getByText(/Built with friends/))));
    await picture(y, "app-library");
  }

  // 7. Flip and fold phones, and a phone on its side.
  for (const [w, h] of SMALL) {
    const at = `${w}x${h}`;
    const a = await open(feedAt, { size: [w, h] });
    await a.locator('[data-feed="songs"]').first().waitFor();
    say(`${at}: the feed fits`, (await sideways(a)) <= 0, `${await sideways(a)}`);
    await picture(a, `${at}-feed`);
    const b = await open(GROUP, { size: [w, h] });
    await b.getByTestId("group").waitFor();
    await b.waitForTimeout(400);
    const word = await b.locator("#message-body").evaluate((e) => { const k = e.getBoundingClientRect(); return k.top >= 0 && k.bottom <= innerHeight && k.width > 90; });
    say(`${at}: a group fits, and you can write without scrolling`, (await sideways(b)) <= 0 && (word || (!APP && h < 500)), `sideways ${await sideways(b)}, box ${word}`);
    await picture(b, `${at}-group`);
    await b.getByRole("button", { name: "People", exact: true }).click();
    const q = b.getByTestId("group-settings");
    await q.waitFor();
    await b.waitForTimeout(200);
    say(`${at}: the way out of a group can be reached`, (await reach(q.getByRole("button", { name: "Leave the group" }))) && (await slides(q)) <= 0);
    await picture(b, `${at}-group-people`);
    const c = await open(NIGHT, { size: [w, h] });
    await c.getByRole("button", { name: "Repost", exact: true }).first().click();
    const d = c.getByTestId("repost");
    await d.waitFor();
    await c.waitForTimeout(300);
    say(`${at}: Repost can be reached`, (await reach(d.getByRole("button", { name: "Repost", exact: true }))) && (await sideways(c)) <= 0);
    await picture(c, `${at}-repost`);
    const e = await open(`/playlists/${uuid(1101)}`, { size: [w, h] });
    await e.getByTestId("playlist-people").waitFor();
    say(`${at}: a playlist with friends fits`, (await sideways(e)) <= 0, `${await sideways(e)}`);
    await picture(e, `${at}-playlist`);
  }

  // 8. A computer.
  for (const [path, name, wait] of [[feedAt, "feed", '[data-feed="songs"]'], [GROUP, "group", '[data-testid="group"]'], ["/inbox", "inbox", '[data-testid="group-line"]'], [`/playlists/${uuid(1105)}`, "playlist", '[data-testid="playlist-people"]']]) {
    const w = await open(path, { wide: true });
    await w.locator(wait).first().waitFor();
    await w.waitForTimeout(300);
    say(`computer: ${name} fits`, (await sideways(w)) <= 0);
    await picture(w, `wide-${name}`);
  }
};
