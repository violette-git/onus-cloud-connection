// Comments that point at a moment: the chip plays the song from there, the box offers the second you are at or takes a
// typed one, marks and passing words on the player, sorting by moment, and a song or a database without any of it.
import { tables, uuid } from "../mock-data.mjs";

/** Quiet 8 bit sound, 8 kHz, as long as the demo song. */
const SECONDS = 151;
const SOUND = Buffer.alloc(44 + SECONDS * 8000, 128);
SOUND.write("RIFF", 0);
SOUND.writeUInt32LE(36 + SECONDS * 8000, 4);
SOUND.write("WAVEfmt ", 8);
SOUND.writeUInt32LE(16, 16);
SOUND.writeUInt16LE(1, 20);
SOUND.writeUInt16LE(1, 22);
SOUND.writeUInt32LE(8000, 24);
SOUND.writeUInt32LE(8000, 28);
SOUND.writeUInt16LE(1, 32);
SOUND.writeUInt16LE(8, 34);
SOUND.write("data", 36);
SOUND.writeUInt32LE(SECONDS * 8000, 40);
const audio = (route) => {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const from = Number(range?.[1] ?? 0);
  const to = range?.[2] ? Math.min(Number(range[2]), SOUND.length - 1) : SOUND.length - 1;
  return route.fulfill({
    status: range ? 206 : 200,
    headers: { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": String(to - from + 1), ...(range ? { "content-range": `bytes ${from}-${to}/${SOUND.length}` } : {}) },
    body: SOUND.subarray(from, to + 1),
  });
};

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  const SONG = `/songs/${uuid(701)}`;
  const file = tables.radio_tracks.find((r) => r.song_id === uuid(701));
  if (file) file.stream_license_at = new Date().toISOString();
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };
  const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });
  const levels = ["**/radio/levels/**", (r) => r.fulfill({ status: 404 })];

  /** Comments that were sent, answered the way the database does. `old`: a database without at_ms. */
  const base = (sent, old = false, posted = []) => [
    ["**/radio/audio/**", audio],
    levels,
    [`${SUPABASE}/rest/v1/comments?*`, (route) => {
      const q = route.request();
      if (q.method() === "GET") return json(route, 200, [...tables.comments.filter((c) => c.song_id === uuid(701)), ...posted].map(({ at_ms, ...c }) => (old ? c : { ...c, at_ms })));
      if (q.method() !== "POST") return route.fallback();
      const row = q.postDataJSON();
      sent.push(row);
      if (old && "at_ms" in row) return json(route, 400, { code: "PGRST204", message: "Could not find the 'at_ms' column of 'comments' in the schema cache" });
      posted.push({ id: uuid(4600 + sent.length), created_at: new Date().toISOString(), at_ms: null, ...row, author: { id: row.author_id, handle: "demo_you", display_name: "Demo You", avatar_url: null } });
      return json(route, 201, posted.at(-1));
    }],
  ];
  /** The second the sound is at, or -1 while nothing plays. */
  const heard = (p) => p.evaluate(() => [...document.querySelectorAll("audio")].find((a) => !a.paused)?.currentTime ?? -1);
  const box = (p) => p.getByRole("textbox", { name: "Add a comment", exact: true });
  const post = (p) => p.locator("#comments form").getByRole("button", { name: "Comment", exact: true }).click();
  const chip = (p, t) => p.getByRole("button", { name: `Play from ${t}`, exact: true });

  const sent = [];
  const p = await open(SONG, { routes: base(sent) });
  await chip(p, "0:12").waitFor();
  say("before anything plays a time can be typed", await seen(p.getByRole("button", { name: /^Add a time/ })));
  await chip(p, "0:41").click();
  await p.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 41));
  const from = await heard(p);
  say("a chip starts the song at its second", from >= 41 && from < 46, `${from.toFixed(1)} s`);

  const peek = p.locator("[data-moment-peek]");
  if (!APP) {
    say("the words show as the song passes them", await seen(peek.getByText("the vocals sit a little low")));
    await picture(p, "phone-peek");
    const on = await peek.evaluate((x) => {
      const a = x.getBoundingClientRect();
      return [...document.querySelectorAll("#song-bar button, #song-bar a, #song-bar input")].filter((c) => {
        const b = c.getBoundingClientRect();
        return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      }).length;
    });
    say("they cover no control of the player", on === 0, `${on}`);
    say("a screen reader is not told", (await peek.getAttribute("aria-hidden")) === "true");
    say("and they go after about 3 seconds", await peek.waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false));
    say("the bar has a mark for each comment but the buried one", (await p.locator("#song-bar [data-moment-ticks]").getAttribute("data-moment-ticks")) === "3");
  }
  await chip(p, "0:12").click();
  await p.waitForTimeout(600);
  const again = await heard(p);
  say("a chip moves the song that is on", again >= 12 && again < 16, `${again.toFixed(1)} s`);

  // Write one at the second the song is at: it gets that second by itself, and it can be taken off and put back.
  await box(p).pressSequentially("Demo: this breath here");
  await p.getByRole("textbox", { name: "Time in the song, minutes and seconds" }).waitFor();
  await p.getByRole("button", { name: "Take the time off" }).click();
  const offer = p.getByRole("button", { name: /^At 0:1\d, add this moment$/ });
  await offer.waitFor();
  const words = await offer.textContent();
  await p.waitForTimeout(2200);
  say("the offer stays at the first letter", (await offer.textContent()) === words, words);
  await offer.click();
  const time = p.getByRole("textbox", { name: "Time in the song, minutes and seconds" });
  const at = await time.inputValue();
  await p.getByRole("button", { name: "One second later" }).click();
  await p.getByRole("button", { name: "One second later" }).click();
  await p.getByRole("button", { name: "One second earlier" }).click();
  const [m, s] = at.split(":").map(Number);
  say("one second later and earlier", (await time.inputValue()) === `${m}:${String(s + 1).padStart(2, "0")}`, `${at} to ${await time.inputValue()}`);
  await picture(p.locator("#comments"), "phone-write");
  const small = await p.locator("#comments form button, #comments form input").evaluateAll((els) => els.map((e) => [e.textContent || e.getAttribute("aria-label"), e.getBoundingClientRect()]).filter(([t, r]) => !/^Comment$/.test(t) && (r.width < 43.5 || r.height < 43.5)).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
  const chips = await p.getByRole("button", { name: /^Play from/ }).evaluateAll((els) => els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).length);
  say("chips and the time box are 44 px or more", small.length === 0 && chips === 0, small.join(", "));
  await time.fill("soon");
  await post(p);
  say("a time that is none is refused in words", (await seen(p.getByRole("alert").getByText(/like 1:23/))) && sent.length === 0);
  await time.fill("5:00");
  await post(p);
  say("so is one past the end", (await seen(p.getByRole("alert").getByText(/The song ends at 2:31/))) && sent.length === 0);
  await time.fill("1:05");
  await post(p);
  await chip(p, "1:05").waitFor();
  say("it is sent with its moment", sent.length === 1 && sent[0].at_ms === 65000 && sent[0].parent_id === null, JSON.stringify(sent));
  say("the box is empty again, without a time", (await box(p).inputValue()) === "" && (await time.count()) === 0);

  await p.getByRole("button", { name: "By moment" }).click();
  await p.waitForTimeout(300);
  const order = await p.locator("#comments ul").first().locator("> li").evaluateAll((els) => els.map((e) => e.querySelector("article").textContent.match(/Play from (\d+:\d\d)/)?.[1] ?? "none"));
  const timed = order.filter((x) => x !== "none" && x !== "1:05");
  say("By moment follows the song", timed.join() === [...timed].sort().join() && order.includes("0:12") && order.indexOf("0:12") < order.indexOf("0:41"), order.join(", "));
  await p.getByRole("button", { name: /^Reply$/ }).first().click();
  say("a reply has no time", (await p.getByRole("button", { name: /add this moment|^Add a time/ }).count()) === 1);

  await p.locator("#happy-accidents").getByRole("button", { name: "Play from 1:23" }).click();
  await p.waitForTimeout(700);
  const surprise = await heard(p);
  say("a happy accident plays from its second", surprise >= 83 && surprise < 88, `${surprise.toFixed(1)} s`);
  await picture(p.locator("#happy-accidents"), "phone-accidents");

  if (APP) {
    await p.locator(".oa-mini .oa-open").click();
    const bar = p.getByRole("slider", { name: "Move through the song" });
    await bar.waitFor();
    say("the full player has the marks", (await p.locator(".oa-run [data-moment-ticks]").getAttribute("data-moment-ticks")) >= "3");
    await bar.fill("93");
    await bar.press("ArrowRight");
    say("and the words, on the cover", await seen(p.locator(".oa-wall [data-moment-peek]").getByText("added it to my late night list")));
    const on = await p.locator("[data-moment-peek]").evaluate((x) => {
      const a = x.getBoundingClientRect();
      return [...document.querySelectorAll(".oa-now button, .oa-now a, .oa-now input")].filter((c) => {
        const b = c.getBoundingClientRect();
        return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      }).length;
    });
    say("they cover no control of the player", on === 0, `${on}`);
    await picture(p, "phone-player");
    for (const [label, width, height] of [["flip", 360, 374], ["fold", 768, 830], ["side", 844, 390]]) {
      await p.setViewportSize({ width, height });
      await bar.fill("93");
      await bar.press("ArrowRight");
      await p.locator("[data-moment-peek]").waitFor({ timeout: 4000 }).catch(() => undefined);
      await picture(p, `player-${label}`);
      say(`the player fits, ${label}`, (await sideways(p)) <= 0);
    }
  }

  // Not the song that is on: a typed time.
  const typed = [];
  const q = await open(SONG, { routes: base(typed) });
  await box(q).fill("Demo: typed by hand");
  await q.getByRole("button", { name: /^Add a time/ }).click();
  say("the time box gets the focus", await q.getByRole("textbox", { name: "Time in the song, minutes and seconds" }).evaluate((x) => x === document.activeElement));
  await q.keyboard.type("0:50");
  await q.getByRole("button", { name: "Take the time off" }).click();
  say("a time can be taken off", await seen(q.getByRole("button", { name: /^Add a time/ })));
  await post(q);
  await q.waitForTimeout(600);
  say("then none is sent", typed.length === 1 && !("at_ms" in typed[0]), JSON.stringify(typed));

  // A database that does not have moments yet.
  const early = [];
  const o = await open(SONG, { routes: base(early, true) });
  await o.getByText("Demo comment: love the chord change").first().waitFor();
  say("without the column the comments are as before", (await o.locator("#comments").getByRole("button", { name: /^Play from/ }).count()) === 0 && (await o.getByRole("button", { name: "By moment" }).count()) === 0);
  await box(o).fill("Demo: early");
  await o.getByRole("button", { name: /^Add a time/ }).click();
  await o.keyboard.type("0:50");
  await post(o);
  await o.waitForTimeout(900);
  say("and the words still go through", early.length === 2 && !("at_ms" in early[1]) && (await seen(o.getByText("Demo: early"))), JSON.stringify(early));

  // No file on ONUS: the time is only a time.
  const none = await open(SONG, { routes: [[`${SUPABASE}/rest/v1/radio_tracks?*`, (r) => (r.request().method() === "GET" ? json(r, 200, []) : r.fallback())], levels] });
  await none.locator("#comments").getByText("0:41").waitFor();
  say("a song ONUS can't play shows the time as words", (await none.getByRole("button", { name: /^Play from/ }).count()) === 0 && (await seen(none.getByText("Play the song and watch its clock to find each moment."))));

  const guest = await open(SONG, { routes: base([]), signedIn: false });
  await chip(guest, "0:41").click();
  await guest.waitForTimeout(900);
  say("signed out: chips play, writing asks to sign in", (await heard(guest)) >= 41 && (await seen(guest.getByRole("button", { name: "Sign in to comment" }))));

  if (!APP) {
    const calm = await open(SONG, { routes: base([]) });
    await calm.evaluate(() => localStorage.setItem("onus:display", JSON.stringify({ simple: true })));
    await calm.reload();
    await chip(calm, "0:41").click();
    await calm.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 41));
    say("Simpler look has no marks and no passing words", (await calm.locator("[data-moment-ticks], [data-moment-peek]").count()) === 0 && (await calm.locator("#song-bar").count()) === 1);
  }

  for (const [label, opts] of [["phone", {}], ["flip", { size: [360, 374] }], ["narrow", { size: [320, 640] }], ["fold", { size: [768, 830] }], ["wide", { wide: true }]]) {
    const w = await open(SONG, { routes: base([]), ...opts });
    await chip(w, "0:41").click();
    await w.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 41));
    await w.getByRole("button", { name: /add this moment/ }).click();
    const over = await sideways(w);
    say(`nothing sticks out, ${label}`, over <= 0, `${over} px`);
    await picture(w, `song-${label}`);
  }
};
