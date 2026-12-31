// Send a song to a friend, songs inside messages, tagging people in comments, and the settings for both. Demo data only.
import { tables, uuid } from "../mock-data.mjs";

const NIGHT = `/songs/${uuid(702)}`;
const PORCH = `/songs/${uuid(701)}`;
const POST = `/posts/${uuid(801)}`;
/** A minute of quiet 8 bit sound, 8 kHz. */
const SOUND = Buffer.alloc(44 + 60 * 8000, 128);
SOUND.write("RIFF", 0);
SOUND.writeUInt32LE(36 + 60 * 8000, 4);
SOUND.write("WAVEfmt ", 8);
SOUND.writeUInt32LE(16, 16);
SOUND.writeUInt16LE(1, 20);
SOUND.writeUInt16LE(1, 22);
SOUND.writeUInt32LE(8000, 24);
SOUND.writeUInt32LE(8000, 28);
SOUND.writeUInt16LE(1, 32);
SOUND.writeUInt16LE(8, 34);
SOUND.write("data", 36);
SOUND.writeUInt32LE(60 * 8000, 40);
const audio = (route) => {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const from = Number(range?.[1] ?? 0);
  const to = range?.[2] ? Math.min(Number(range[2]), SOUND.length - 1) : SOUND.length - 1;
  return route.fulfill({ status: range ? 206 : 200, headers: { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": String(to - from + 1), ...(range ? { "content-range": `bytes ${from}-${to}/${SOUND.length}` } : {}) }, body: SOUND.subarray(from, to + 1) });
};
const SMALL = [[320, 640], [360, 374], [768, 830], [844, 390]];

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };
  const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
  /** Notes what the page asks the database to do, and lets the demo answer it. */
  const listen = (path, sent, method = "POST") => [`${SUPABASE}/rest/v1/${path}*`, (route) => {
    const q = route.request();
    if (q.method() === method) sent.push(method === "DELETE" ? q.url() : q.postDataJSON());
    return route.fallback();
  }];
  const panel = (p) => p.getByTestId("send-song");
  const openSend = (p) => p.getByRole("button", { name: "Send to a friend", exact: true }).first().click();
  /** Nothing to press under 44 px, inside `l`. */
  const small = (l) => l.locator("button, input:not(.sr-only), textarea, label:has(input), [role=option]").evaluateAll((els) => els.map((e) => [e.textContent || e.getAttribute("aria-label") || e.id, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height < 43.5).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
  const inside = (p, l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.left >= -0.5 && r.right <= innerWidth + 0.5; });

  /** Nothing in a dialog or sheet can be pushed sideways. */
  const slides = (l) => l.evaluate((e) => { let most = 0; for (let p = e; p && p !== document.body; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX)) most = Math.max(most, p.scrollWidth - p.clientWidth); return most; });

  // 1. From a song's page, to two friends with a few words.
  const sent = [];
  const p = await open(NIGHT, { routes: [listen("rpc/send_song", sent)] });
  await openSend(p);
  await panel(p).waitFor();
  const row = (n) => panel(p).locator("label").filter({ hasText: n });
  await row("@demo_creator").waitFor();
  say("a friend who has the song already can't be picked", (await seen(panel(p).getByText("Has it from you already"))) && (await panel(p).locator("input[type=checkbox]:disabled").count()) === 1);
  await panel(p).getByRole("button", { name: "Send", exact: true }).click();
  say("nobody picked is said in words", (await seen(panel(p).getByText("Pick who gets the song."))) && sent.length === 0);
  await row("@demo_creator").click();
  await row("Ada Quill").click();
  await panel(p).getByLabel(/Add a few words/).fill("Demo words: listen to the second verse");
  const tight = await small(panel(p));
  say("everything in it is 44 px or more", tight.length === 0, tight.join(", "));
  say("nothing in it slides sideways, with a very long name in the list", (await slides(panel(p))) <= 0, `${await slides(panel(p))}`);
  await picture(p, "phone-send");
  await panel(p).getByRole("button", { name: "Send to 2 people" }).click();
  say("it says who it went to", await seen(p.getByText(/^Sent to .+ and Ada Quill\.$/)));
  const s = sent[0] ?? {};
  say("song, both people and the words go out once", sent.length === 1 && s.p_song === uuid(702) && s.p_to?.length === 2 && s.p_note === "Demo words: listen to the second verse", JSON.stringify(sent));
  say("and the picker closes", (await panel(p).count()) === 0);

  // Someone who stopped taking songs while the list was open.
  await openSend(p);
  await panel(p).getByLabel("Find a friend").fill("newcomer");
  await panel(p).locator("label").filter({ hasText: "ewcomer" }).click();
  await panel(p).getByRole("button", { name: "Send", exact: true }).click();
  say("a no is shown beside the person", (await seen(panel(p).getByText("This person isn't taking songs right now."))) && (await panel(p).count()) === 1);
  await panel(p).getByLabel("Find a friend").fill("zzz");
  say("no friend by that name", await seen(panel(p).getByText("No friend by that name.")));

  // Nobody follows back yet.
  const e = await open(NIGHT, { routes: [[`${SUPABASE}/rest/v1/rpc/song_friends*`, (r) => json(r, 200, [])]] });
  await openSend(e);
  say("without friends it says how to get one", (await seen(panel(e).getByText("When you follow someone and they follow you back"))) && (await seen(panel(e).getByRole("link", { name: "Find musicians" }))));
  await picture(e, "phone-no-friends");

  // Signed out.
  const o = await open(NIGHT, { signedIn: false });
  await openSend(o);
  if (APP) await o.waitForTimeout(300);
  if (!/\/auth/.test(o.url())) await o.getByRole("button", { name: "Sign in", exact: true }).first().click().catch(() => undefined);
  await o.waitForURL(/\/auth/).catch(() => undefined);
  say("signed out it leads to sign-in", /\/auth/.test(o.url()), o.url());

  // 2. In messages.
  const mail = [];
  const night = tables.radio_tracks.find((r) => r.song_id === uuid(702));
  const was = { ...night };
  Object.assign(night, { r2_key: `radio/${"3".repeat(32)}.mp3` });
  const t = await open("/inbox/demo_creator", { routes: [["**/radio/audio/**", audio], listen("rpc/send_song", mail), listen("messages", mail)] });
  const card = t.getByTestId("sent-song");
  await card.first().waitFor();
  say("a sent song has its name and a play button", (await card.count()) === 2 && (await seen(card.getByRole("button", { name: /^(Play|Show the player for) Demo song: Night Bus Home$/ }))));
  say("a song that is gone says so", await seen(t.getByText("This song isn't on ONUS right now.")));
  await picture(t, "phone-messages");
  await card.getByRole("button", { name: /Demo song: Night Bus Home$/ }).first().click();
  // The website shows Suno's own player for a song it can only play there, and that player says nothing back.
  const suno = !APP && (await card.getByRole("button", { name: "Show the player for Demo song: Night Bus Home" }).waitFor({ timeout: 4000 }).then(() => true, () => false));
  if (suno) say("pressing it opens the song's player on the same page", t.url().endsWith("/inbox/demo_creator"));
  else {
    const plays = await t.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 0.3)).then(() => true, () => false);
    say("pressing it plays right there, and the button turns to Pause", plays && (await seen(card.getByRole("button", { name: "Pause Demo song: Night Bus Home" }))) && t.url().endsWith("/inbox/demo_creator"), `sound ${plays}`);
    await card.getByRole("button", { name: "Pause Demo song: Night Bus Home" }).click();
    say("and pauses again", await seen(card.getByRole("button", { name: "Play Demo song: Night Bus Home" })));
  }
  await t.getByRole("button", { name: "Add a song", exact: true }).click();
  const pick = t.getByTestId("song-chooser");
  await pick.locator("button").first().waitFor();
  await picture(t, "phone-add-song");
  await t.getByLabel("Any song on ONUS").fill("porch");
  await pick.getByRole("button", { name: /Porch Light/ }).first().click();
  say("the song waits above the words", await seen(t.getByTestId("song-to-go").getByText("Demo song: Porch Light")));
  await t.locator("form textarea").last().fill("Demo words: this one too");
  await picture(t, "phone-song-to-go");
  await t.getByRole("button", { name: /^Send/ }).last().click();
  await t.getByTestId("song-to-go").waitFor({ state: "detached" });
  say("song and words go out together, once", mail.length === 1 && mail[0].p_song === uuid(701) && mail[0].p_note === "Demo words: this one too" && mail[0].p_to?.length === 1, JSON.stringify(mail));
  await t.locator("form textarea").last().fill("Demo words only");
  await t.getByRole("button", { name: /^Send/ }).last().click();
  await t.waitForTimeout(400);
  say("words alone still go as before", mail.length === 2 && mail[1].body === "Demo words only" && !("song_id" in mail[1]), JSON.stringify(mail[1]));

  for (const k of Object.keys(night)) if (!(k in was)) delete night[k];
  // The list shows each talk's newest message, so the one with the song goes last.
  const boats = tables.messages.find((m) => m.song?.title === "Demo song: Paper Boats");
  boats.created_at = new Date().toISOString();
  const i = await open("/inbox");
  say("the list of messages names the song", await seen(i.getByText("Demo song: Paper Boats")));
  await picture(i, "phone-inbox");

  // 3. Tagging, on a song.
  const said = [];
  const asked = [];
  const c = await open(PORCH, { routes: [listen("comments", said), listen("rpc/tag_people", asked)] });
  const box = c.getByRole("textbox", { name: "Add a comment", exact: true });
  await box.click();
  await box.pressSequentially("Mail me at a@b.co ");
  await c.waitForTimeout(400);
  say("an e-mail address asks for nobody", asked.length === 0);
  await box.pressSequentially("hey @demo_c");
  const names = c.getByTestId("tag-people");
  await names.waitFor();
  const one = names.getByRole("option").first();
  say("typing @ and a few letters offers people", /@demo_c/.test(await one.textContent()), await names.textContent());
  say("the names are in view and 44 px high", (await inside(c, names)) && (await one.evaluate((x) => x.getBoundingClientRect().height)) >= 43.5);
  await picture(c, "phone-tag-song");
  await box.press("Escape");
  await names.waitFor({ state: "detached" });
  say("Escape closes the names and keeps the words", (await box.inputValue()).endsWith("hey @demo_c"));
  await box.pressSequentially("r");
  await box.press("Backspace");
  await box.fill("Demo: ");
  await box.pressSequentially("@demo_c");
  await names.waitFor();
  await box.press("Enter");
  await c.waitForTimeout(100);
  const now = await box.inputValue();
  say("Enter puts the name in and sends nothing", now === "Demo: @demo_creator " && said.length === 0, now);
  await box.pressSequentially("hear this");
  await c.locator("#comments form").getByRole("button", { name: "Comment", exact: true }).click();
  await c.waitForTimeout(600);
  say("the comment goes out with the name in it", said.length === 1 && said[0].body === "Demo: @demo_creator hear this" && !("tags" in said[0]), JSON.stringify(said));
  const tag = c.locator("#comments").getByRole("link", { name: "@demo_creator", exact: true });
  say("a tagged name is a link to that person", (await tag.last().getAttribute("href"))?.endsWith("/u/demo_creator"));

  // On a post, and taking your own tag off.
  const gone = [];
  const said2 = [];
  const q = await open(POST, { routes: [listen("comment_tags", gone, "DELETE"), listen("comments", said2)] });
  const mine = q.locator("#comments").getByRole("link", { name: "@demo_you", exact: true });
  await mine.waitFor();
  say("a tag made under an old handle shows and opens the new one", (await mine.getAttribute("href")).endsWith("/u/demo_you"));
  const area = q.locator("#comments textarea, form textarea").last();
  await area.click();
  await area.pressSequentially("@dem");
  const names2 = q.getByTestId("tag-people");
  await names2.waitFor();
  await names2.getByRole("option").first().click();
  const v = await area.inputValue();
  say("a tap puts the name in, and the box keeps the cursor", /^@demo_\w+ $/.test(v) && (await area.evaluate((x) => document.activeElement === x)), v);
  await picture(q, "phone-tag-post");
  await q.getByRole("button", { name: "Remove my tag" }).click();
  say("your own tag comes off", (await seen(q.getByText("Your tag is off that comment."))) && gone.length === 1 && gone[0].includes(uuid(1003)), gone.join());

  // The alert opens the comment, five replies deep.
  const n = await open("/notifications");
  const alert = n.getByRole("link").filter({ hasText: "tagged you in a comment on" });
  await alert.first().waitFor();
  await picture(n, "phone-alert");
  const deep = n.locator(`a[href$="#comment-${uuid(1006)}"]`).first();
  say("a tag alert leads to its comment", (await deep.count()) === 1);
  await deep.click();
  const it = n.locator(`#comment-${uuid(1006)}`);
  await it.waitFor();
  await n.waitForTimeout(1900);
  const at = await it.evaluate((x) => { const r = x.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight, lit: x.hasAttribute("data-found") }; });
  say("the comment is open, in view and lit up", at.top >= 0 && at.top < at.h && at.lit, JSON.stringify(at));
  await picture(n, "phone-alert-opens");

  // 4. Settings.
  const kept = [];
  const g = await open("/settings#songs-and-tags", { routes: [listen("social_prefs", kept)] });
  const card2 = g.locator("#songs-and-tags");
  await card2.getByText("Who can tag you in comments").waitFor();
  await card2.getByText("People you follow", { exact: true }).click();
  say("who may tag you is saved at once", (await seen(g.getByText("Saved.", { exact: true }))) && kept.at(-1)?.tags_from === "following" && kept.at(-1)?.songs_from === "friends", JSON.stringify(kept));
  await picture(card2, "phone-settings");

  // 5. The app's own way in, from the song that is on or any song's More.
  if (APP) {
    const x = await open("/explore");
    await x.getByRole("button", { name: "More for Demo song: Porch Light" }).first().click();
    await x.getByText("Share outside ONUS").waitFor();
    await picture(x, "app-more");
    await x.getByRole("button", { name: /^Send to a friend/ }).last().click();
    await panel(x).locator("label").first().waitFor();
    await x.waitForTimeout(400);
    await picture(x, "app-send-sheet");
    say("the More sheet opens the picker", await inside(x, panel(x)));
  }

  // 6. Flip and fold phones, and a phone on its side.
  for (const [w, h] of SMALL) {
    const f = await open(NIGHT, { size: [w, h] });
    await openSend(f);
    await panel(f).locator("label").first().waitFor();
    const go = panel(f).getByRole("button", { name: "Send", exact: true });
    await go.scrollIntoViewIfNeeded();
    const r = await go.evaluate((b) => { const k = b.getBoundingClientRect(); return k.top >= 0 && k.bottom <= innerHeight && document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2)?.closest("button") === b; });
    say(`${w}x${h}: Send can be reached, nothing goes sideways`, r && (await sideways(f)) <= 0 && (await slides(panel(f))) <= 0, `sideways ${await sideways(f)}, reach ${r}`);
    await picture(f, `${w}x${h}-send`);
    const m = await open("/inbox/demo_creator", { size: [w, h] });
    await m.getByTestId("sent-song").first().waitFor();
    say(`${w}x${h}: messages with songs fit`, (await sideways(m)) <= 0 && (await inside(m, m.getByTestId("sent-song").first())), `${await sideways(m)}`);
    await picture(m, `${w}x${h}-messages`);
    const k = await open(POST, { size: [w, h] });
    const a = k.locator("#comments textarea, form textarea").last();
    await a.click();
    await a.pressSequentially("@demo");
    await k.getByTestId("tag-people").waitFor();
    say(`${w}x${h}: the names to tag fit`, (await sideways(k)) <= 0 && (await inside(k, k.getByTestId("tag-people"))), `${await sideways(k)}`);
    await picture(k, `${w}x${h}-tag`);
  }

  // 7. A computer.
  const d = await open(NIGHT, { wide: true });
  await openSend(d);
  await panel(d).locator("label").first().waitFor();
  await d.waitForTimeout(300);
  await picture(d, "wide-send");
  const dm = await open("/inbox/demo_creator", { wide: true });
  await dm.getByTestId("sent-song").first().waitFor();
  await picture(dm, "wide-messages");
  const dl = await open(`/playlists/${uuid(1101)}`, { wide: true });
  const quick = dl.getByRole("button", { name: /^Send Demo song.+ to a friend$/ });
  // The app has its own rows, with More on each.
  if (!APP) say("song lists have a send button on a computer", await seen(quick), `${await quick.count()}`);
};
