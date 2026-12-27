// "While you were away": who sees it, what it says, playing one and all of its songs, Not now, and that the player
// stays where it was.
import { listeningDemo } from "../mock-listening.mjs";
import { tables, uuid } from "../mock-data.mjs";

/** A quiet 8 bit sound. Short, so a list can be heard to move on by itself. */
function wav(seconds) {
  const n = seconds * 8000;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  return b;
}
const SOUND = wav(6);
const audio = (route) => {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const from = Math.min(Number(range?.[1] ?? 0), SOUND.length - 1);
  const to = range?.[2] ? Math.min(Number(range[2]), SOUND.length - 1) : SOUND.length - 1;
  return route.fulfill({ status: range ? 206 : 200, headers: { "content-type": "audio/wav", "accept-ranges": "bytes", ...(range ? { "content-range": `bytes ${from}-${to}/${SOUND.length}` } : {}) }, body: SOUND.subarray(from, to + 1) });
};

let turn = 0;
/** Reloads as if this device last had the station on some hours ago. */
async function gone(p, hours, channel = "onus") {
  await p.addInitScript(
    ([flag, channel, ms]) => {
      try {
        if (sessionStorage.getItem(flag)) return;
        sessionStorage.setItem(flag, "1");
        sessionStorage.removeItem(`onus:radio:away:${channel}`);
        localStorage.setItem(`onus:radio:last:${channel}`, String(Date.now() - ms));
      } catch {
        /* another site's frame */
      }
    },
    [`look-away-${++turn}`, channel, hours * 3_600_000],
  );
  await p.reload();
}

export default async ({ open, say, picture, seen, sideways, APP }) => {
  // Every song that aired has a file. The demo tables only give two of them one.
  const before = tables.radio_tracks;
  const file = before.find((r) => r.song_id === uuid(702));
  tables.radio_tracks = [702, 703, 704, 701, 709, 706].map((n) => ({ ...file, id: uuid(n + 90000), song_id: uuid(n), explicit: false, r2_key: `radio/${String(n).repeat(11).slice(0, 32)}.mp3`, car_r2_key: null }));
  listeningDemo.reset();
  const HOME = APP ? "/" : "/radio";
  const go = (path = HOME, opts = {}) => open(path, { routes: [["**/radio/audio/**", audio]], ...opts });
  const panel = (p) => p.getByTestId("away-panel");
  const songs = (p) => p.getByTestId("away-song");
  const player = (p) => (APP ? p.locator(".oa-controls") : p.locator("#now-h")).first().boundingBox();
  const bar = (p, title) => (APP ? p.locator(".oa-mini").getByText(title) : p.getByRole("region", { name: `Song player: ${title}` }));

  try {
    let p = await go();
    await seen(APP ? p.locator(".oa-controls") : p.locator("#next-h"));
    await p.waitForTimeout(800);
    say("a first visit shows nothing", (await panel(p).count()) === 0);
    const still = await player(p);

    await gone(p, 1);
    await seen(APP ? p.locator(".oa-controls") : p.locator("#next-h"));
    await p.waitForTimeout(800);
    say("an hour away shows nothing", (await panel(p).count()) === 0);

    await gone(p, 5);
    say("five hours away shows the list", await seen(songs(p)));
    const moved = await player(p);
    say("the player stands where it stood", Math.abs(moved.y - still.y) < 1 && Math.abs(moved.height - still.height) < 1, `${still.y} then ${moved.y}`);
    say("six songs, and how many played", (await songs(p).count()) === 6 && (await seen(p.getByText(/^23 songs played on .+\. Here are 6 to catch up on\.$/))));
    say("each says when it aired and carries its tags", (await songs(p).filter({ hasText: /Aired (\d+ (min|h) ago|yesterday)/ }).count()) === 6 && (await songs(p).filter({ has: p.locator(".made-tag") }).count()) === 6);
    if (APP) {
      const label = p.getByRole("button", { name: "6 songs while you were away" });
      say("a label on the cover leads there", await seen(label));
      await picture(p, "phone-cover-label");
      await label.click();
      await p.waitForTimeout(900);
      say("and brings the list on screen", (await panel(p).boundingBox()).y < 200, `${(await panel(p).boundingBox()).y}`);
    } else await panel(p).scrollIntoViewIfNeeded();
    await picture(panel(p), "phone");
    await picture(p, "phone-screen");
    const small = await panel(p).evaluate((el) => [...el.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().height < 43.5 || b.getBoundingClientRect().width < 43.5).map((b) => b.getAttribute("aria-label") ?? b.textContent));
    say("every button is 44 or more", small.length === 0, small.join(", "));

    await p.getByRole("button", { name: "Play Demo song: Paper Boats" }).first().click();
    say("one song plays", await seen(bar(p, "Demo song: Paper Boats")));
    say("and its button says so", await seen(songs(p).getByRole("button", { name: "Pause Demo song: Paper Boats" })));
    await p.getByRole("button", { name: "Play them all" }).click();
    say("Play them all starts with the first", await seen(bar(p, "Demo song: Night Bus Home")));
    say("and goes on by itself", await seen(bar(p, "Demo song: Paper Boats")));
    await picture(p, "phone-playing");

    await p.reload();
    say("a reload keeps the list", await seen(songs(p)));
    await p.getByRole("button", { name: "Not now" }).click();
    await p.waitForTimeout(300);
    say("Not now puts it away", (await panel(p).count()) === 0);
    say("and the focus is not lost", await p.evaluate(() => document.activeElement?.getAttribute("role") === "status"));
    await p.reload();
    await seen(APP ? p.locator(".oa-controls") : p.locator("#next-h"));
    await p.waitForTimeout(800);
    say("it stays away after a reload", (await panel(p).count()) === 0);
    await gone(p, 30);
    say("the next time away it is back", await seen(songs(p)));

    listeningDemo.aired = 2;
    await gone(p, 5);
    await seen(APP ? p.locator(".oa-controls") : p.locator("#next-h"));
    await p.waitForTimeout(1200);
    say("two songs are nothing to catch up on", (await panel(p).count()) === 0);
    listeningDemo.reset();

    p = await go(APP ? "/radio/station" : "/radio?ch=beats", { signedIn: false, wide: true });
    await gone(p, 5, APP ? "onus" : "beats");
    say(APP ? "signed out, on the station page" : "signed out, on another station, by its name", await seen(APP ? songs(p) : p.getByText(/songs played on ONUS Beats/)));
    await panel(p).scrollIntoViewIfNeeded();
    await picture(panel(p), "wide");
    if (!APP) {
      await p.goto(p.url().replace("beats", "heavy"));
      await seen(p.locator("#next-h"));
      await p.waitForTimeout(800);
      say("a station never heard before has nothing to catch up on", (await panel(p).count()) === 0);
    }

    for (const size of [[320, 640], [390, 844], [360, 374], [768, 900], [844, 390], [616, 816], [1080, 792]]) {
      p = await go(HOME, { size });
      await gone(p, 5);
      await seen(songs(p));
      const over = await sideways(p);
      say(`no sideways scroll at ${size.join("x")}`, over <= 0, `${over}px`);
      if (APP) await picture(p, `cover-${size.join("x")}`);
      await panel(p).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await p.waitForTimeout(200);
      await picture(p, `at-${size.join("x")}`);
    }
  } finally {
    tables.radio_tracks = before;
    listeningDemo.reset();
  }
};
