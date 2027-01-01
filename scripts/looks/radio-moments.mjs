// Comments on the radio that point at a second of the song: a new one keeps the second its writer started typing at, stays
// with its song when the next one starts, has no time while a host talks, and shows on the player for whoever hears the
// song pass it, also the next time round.
import { mockRest, uuid } from "../mock-data.mjs";

const SECONDS = 200;
/** Quiet 8 bit sound, 8 kHz. */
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
const BUS = uuid(702);
const PORCH = uuid(701);

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };
  const json = (route, status, body) => route.fulfill({ status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(body) });

  /** A station that keeps its own schedule: plan is [kind, song, seconds], and the first one is `into` seconds old. */
  const station = (plan, into, said, sent = []) => {
    let first = null;
    const posted = said.map((c, i) => ({ id: uuid(4700 + i), song_id: BUS, post_id: null, parent_id: null, author_id: uuid(3), created_at: new Date(Date.now() - 3600_000).toISOString(), author: { id: uuid(3), handle: "demo_listener", display_name: "Demo Listener", avatar_url: null }, ...c }));
    const now = (route) => {
      const q = route.request();
      if (q.method() === "OPTIONS") return route.fallback();
      const base = JSON.parse(mockRest(q.method(), q.url(), "", undefined, q.postData()).body);
      const tracks = Object.fromEntries(base.items.map((x) => [x.track.song_id, x.track]));
      first ??= Date.now() - into * 1000;
      let at = first;
      const items = plan.map(([kind, song, seconds], i) => {
        const x = { id: 9000 + i, kind, starts_ms: at, ends_ms: at + seconds * 1000, line: "Demo line from the host.", host: { id: "main", name: "Dez" }, track: { ...tracks[song], duration_ms: seconds * 1000 } };
        at = x.ends_ms;
        return x;
      });
      return json(route, 200, { ...base, server_now_ms: Date.now(), items: items.filter((x) => x.ends_ms > Date.now()) });
    };
    return [
      ["**/radio/audio/**", audio],
      ["**/radio/levels/**", (r) => r.fulfill({ status: 404 })],
      [`${SUPABASE}/rest/v1/rpc/radio_now*`, now],
      [`${SUPABASE}/rest/v1/rpc/radio_channel_now*`, now],
      [`${SUPABASE}/rest/v1/song_conversation_stats*`, (route) => (route.request().url().includes(BUS) ? json(route, 200, { song_id: BUS, like_count: 2, dislike_count: 0, comment_count: posted.length, reaction_count: 0, heat_count: 0 }) : route.fallback())],
      [`${SUPABASE}/rest/v1/comments?*`, (route) => {
        const q = route.request();
        if (q.method() === "GET") return q.url().includes(BUS) ? json(route, 200, posted) : route.fallback();
        if (q.method() !== "POST") return route.fallback();
        const row = q.postDataJSON();
        sent.push(row);
        posted.push({ id: uuid(4600 + sent.length), created_at: new Date().toISOString(), at_ms: null, ...row, author: { id: row.author_id, handle: "demo_you", display_name: "Demo You", avatar_url: null } });
        return json(route, 201, posted.at(-1));
      }],
    ];
  };
  const heard = (p) => p.evaluate(() => [...document.querySelectorAll("audio[data-onus-radio]")].find((a) => !a.paused)?.currentTime ?? -1);
  const tune = async (p) => {
    await p.getByRole("button", { name: "Tune in", exact: true }).first().click();
    await p.waitForFunction(() => [...document.querySelectorAll("audio[data-onus-radio]")].some((a) => !a.paused && a.readyState > 2));
  };
  const talk = (p) => (APP ? p.getByRole("button", { name: /^Comments on this song/ }).click() : null);
  const words = (p) => p.getByRole("textbox", { name: "Add a comment", exact: true });
  const time = (p) => p.getByRole("textbox", { name: "Time in the song, minutes and seconds" });
  const form = (p) => p.locator("form").filter({ has: words(p) });
  const post = (p) => form(p).getByRole("button", { name: "Comment", exact: true }).click();
  const peek = (p, text) => p.locator("[data-moment-peek]").getByText(text);
  const seconds = (t) => t.split(":").reduce((a, b) => a * 60 + Number(b), 0);

  // Two rounds of one song with a host between them.
  const sent = [];
  const p = await open("/radio", { routes: station([["song", BUS, 45], ["host", BUS, 7], ["song", BUS, 150]], 4, [{ body: "Demo: right here, the bass drops out", at_ms: 13000 }], sent) });
  await tune(p);
  await peek(p, "the bass drops out").waitFor({ timeout: 20000 });
  const at = await heard(p);
  say("a comment shows on the radio player as the song passes it", at >= 12.8 && at < 16.5, `${at.toFixed(1)} s, wanted 13`);
  await picture(p, "popup");
  say("its mark is on the bar", (await p.locator("[data-moment-ticks]").first().getAttribute("data-moment-ticks")) === "1");
  say("a screen reader is not told", (await p.locator("[data-moment-peek]").getAttribute("aria-hidden")) === "true");

  await talk(p);
  await words(p).waitFor();
  say("on the radio a time is only shown, no press ends the radio", (await seen(p.getByText("0:13").first())) && (await p.getByRole("button", { name: /^Play from/ }).count()) === 0);
  const began = await heard(p);
  await words(p).pressSequentially("Demo: this breath");
  const kept = await time(p).inputValue();
  say("a new comment keeps the second the typing began", Math.abs(seconds(kept) - began) <= 1.5, `${kept}, the song was at ${began.toFixed(1)} s`);
  await picture(p, "write");
  await p.getByRole("button", { name: "Take the time off" }).click();
  say("one press takes the time off", (await time(p).count()) === 0);
  await p.getByRole("button", { name: `At ${kept}, add this moment` }).click();
  await post(p);
  await p.waitForTimeout(500);
  say("it is sent with its second", sent.length === 1 && sent[0].at_ms === seconds(kept) * 1000 && sent[0].song_id === BUS, JSON.stringify(sent));

  // A stream that is down is asked every 10 seconds; the song may not stutter for it.
  await p.evaluate(() => {
    window.stops = 0;
    for (const a of document.querySelectorAll("audio[data-onus-radio]")) {
      a.addEventListener("pause", () => window.stops++);
      // The furthest second heard: the next song is lined up in the same player the moment this one is over.
      setInterval(() => !a.paused && (window.left = Math.max(window.left ?? 0, a.currentTime)), 100);
    }
  });
  // The host talks: nobody knows a second.
  await p.waitForFunction(() => ![...document.querySelectorAll("audio[data-onus-radio]")].some((a) => !a.paused), undefined, { timeout: 45000 });
  const place = await p.evaluate(() => [window.left, window.stops]);
  say("the song plays to its end without a stop", place[0] > 43 && place[1] === 1, `${place[0].toFixed(1)} of 45 s, ${place[1]} stops`);
  await words(p).pressSequentially("Demo: hello Dez");
  say("while the host talks there is no time", (await time(p).count()) === 0 && (await p.getByRole("button", { name: /add this moment|^Add a time/ }).count()) === 0);
  await post(p);
  await p.waitForTimeout(500);
  say("and none is sent", sent.length === 2 && !("at_ms" in sent[1]), JSON.stringify(sent[1]));
  if (APP) await p.getByRole("button", { name: "Close", exact: true }).click();
  await peek(p, "this breath").waitFor({ timeout: 45000 });
  const again = await heard(p);
  say("the next time round the new comment shows at its second", again >= seconds(kept) - 0.2 && again < seconds(kept) + 6.5, `${again.toFixed(1)} s, wanted ${kept}`);
  await picture(p, "next-round");

  // The song changes under someone's typing.
  const moved = [];
  const c = await open("/radio", { routes: station([["song", BUS, 30], ["song", PORCH, 150]], 12, [], moved) });
  await tune(c);
  await talk(c);
  await words(c).pressSequentially("Demo: that last");
  const mine = await time(c).inputValue();
  await c.waitForFunction(() => [...document.querySelectorAll("audio[data-onus-radio]")].some((a) => !a.paused && a.currentTime < 8), undefined, { timeout: 30000 });
  await words(c).pressSequentially(" note");
  say("the next song leaves the words and their time alone", (await time(c).inputValue()) === mine && (await words(c).inputValue()) === "Demo: that last note", mine);
  await post(c);
  await c.waitForTimeout(500);
  say("the comment goes to the song it began on", moved.length === 1 && moved[0].song_id === BUS && moved[0].at_ms === seconds(mine) * 1000, JSON.stringify(moved));

  // Other shapes: nothing sticks out and no button is covered.
  for (const [label, opts] of APP ? [["flip", { size: [360, 374] }], ["fold", { size: [768, 830] }], ["side", { size: [844, 390] }]] : [["narrow", { size: [320, 640] }], ["wide", { wide: true }]]) {
    const w = await open("/radio", { ...opts, routes: station([["song", BUS, 150]], 5, [{ body: "Demo: a longer thought about this very moment, the one where everything stops and then comes back twice as big", at_ms: 11000 }]) });
    await tune(w);
    await w.locator("[data-moment-peek]").waitFor({ timeout: 20000 });
    const over = await sideways(w);
    const on = await w.locator("[data-moment-peek]").evaluate((x) => {
      const a = x.getBoundingClientRect();
      return [...document.querySelectorAll("main button, .oa-now button")].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width && a.left < r.right && r.left < a.right && a.top < r.bottom - 1 && r.top < a.bottom - 1;
      }).length;
    });
    say(`it fits and covers no button, ${label}`, over <= 0 && on === 0, `${over} px over, ${on} covered`);
    await picture(w, label);
  }

  const calm = await open("/radio", { routes: station([["song", BUS, 150]], 5, [{ body: "Demo: quiet", at_ms: 20000 }]) });
  await calm.evaluate(() => localStorage.setItem("onus:display", JSON.stringify({ simple: true })));
  await calm.reload();
  await tune(calm);
  await calm.waitForFunction(() => [...document.querySelectorAll("audio[data-onus-radio]")].some((a) => a.currentTime > 21.2), undefined, { timeout: 30000 });
  say("Simpler look has no marks and no passing words", (await calm.locator("[data-moment-ticks], [data-moment-peek]").count()) === 0);
};
