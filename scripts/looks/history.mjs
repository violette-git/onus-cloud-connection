// The listening history: off until it is turned on, real seconds from a song and from the radio, the summary, deleting
// it, and nothing left behind after signing out.
import { listeningDemo } from "../mock-listening.mjs";
import { tables, uuid } from "../mock-data.mjs";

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
const SOUND = wav(210);
const audio = (route) => {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const from = Math.min(Number(range?.[1] ?? 0), SOUND.length - 1);
  const to = range?.[2] ? Math.min(Number(range[2]), SOUND.length - 1) : SOUND.length - 1;
  return route.fulfill({ status: range ? 206 : 200, headers: { "content-type": "audio/wav", "accept-ranges": "bytes", ...(range ? { "content-range": `bytes ${from}-${to}/${SOUND.length}` } : {}) }, body: SOUND.subarray(from, to + 1) });
};
/** Long enough for the few seconds between looks, short enough for a check. */
const LISTEN = 17_000;

export default async ({ open, say, picture, seen, sideways, APP }) => {
  const before = tables.radio_tracks;
  tables.radio_tracks = before.map((r) => ({ ...r, r2_key: `radio/${"1".repeat(32)}.mp3`, stream_license_at: new Date().toISOString() }));
  const go = (path, opts = {}) => open(path, { routes: [["**/radio/audio/**", audio]], ...opts });
  const card = (p) => p.getByTestId("history-card");
  const knob = (p) => p.getByRole("switch", { name: "Keep my listening history" });
  const here = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("onus:heard:")));
  /** What a page does when it goes away, while it is still here to be watched. */
  const leave = async (p) => {
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide")));
    await p.waitForTimeout(700);
  };
  /** The seconds count from the first sound, not from the press: a busy computer takes a while in between. */
  const play = async (p) => {
    const from = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll("audio")].map((a) => a.currentTime)));
    await p.getByRole("button", { name: "Play Demo song: Night Bus Home" }).first().click();
    await p.waitForFunction((t) => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > t + 0.2), from).catch(() => undefined);
  };
  const hear = async (p) => {
    await play(p);
    await p.waitForTimeout(LISTEN);
  };
  try {
    listeningDemo.reset();
    let p = await go(`/songs/${uuid(702)}`);
    await hear(p);
    await leave(p);
    say("off: nothing is noted and nothing is sent", listeningDemo.sent.length === 0 && (await here(p)).length === 0);

    p = await go("/settings");
    await seen(knob(p));
    await p.waitForFunction(() => !document.querySelector('[data-testid="history-card"] [role=switch]')?.disabled);
    say("it is off, and nothing to delete", (await knob(p).getAttribute("aria-checked")) === "false" && (await p.getByRole("button", { name: "Delete my history" }).count()) === 0);
    await card(p).scrollIntoViewIfNeeded();
    await picture(card(p), "off");
    listeningDemo.refuse.history_set = "Try again in a minute";
    await knob(p).click();
    say("a refusal says why, and the switch stays off", (await seen(card(p).getByText("Try again in a minute."))) && (await knob(p).getAttribute("aria-checked")) === "false");
    await picture(card(p), "refused");
    await knob(p).click();
    say("on, with nothing in it yet", (await seen(card(p).getByText("Nothing here yet"))) && (await knob(p).getAttribute("aria-checked")) === "true");
    await picture(card(p), "on-empty");

    // The same person, on: a song, a pause, and the page going away.
    p = await go(`/songs/${uuid(702)}`);
    await p.waitForTimeout(1200);
    await hear(p);
    await p.getByRole("button", { name: "Pause Demo song: Night Bus Home" }).first().click();
    await p.waitForTimeout(6000);
    await play(p);
    await p.waitForTimeout(6000);
    // On a busy computer the sound starts late: go by the song's own time, not the clock's.
    await p.waitForFunction(() => [...document.querySelectorAll("audio")].some((x) => !x.paused && x.currentTime >= 20), undefined, { timeout: 30000 }).catch(() => undefined);
    await leave(p);
    const one = listeningDemo.sent;
    say("one listen, its real seconds, no pause counted", one.length === 1 && one[0].song === uuid(702) && one[0].channel === "" && one[0].seconds >= 14 && one[0].seconds <= 25, JSON.stringify(one));

    listeningDemo.sent = [];
    p = await go(APP ? "/" : "/radio");
    await p.getByRole("button", { name: "Tune in" }).first().click();
    await p.waitForTimeout(LISTEN + 3000);
    await leave(p);
    const air = listeningDemo.sent;
    say("the radio counts with its station", air.length >= 1 && air.every((h) => h.channel === "onus" && h.seconds >= 10 && h.seconds <= 24), JSON.stringify(air));
    say("nothing is left waiting", (await here(p)).length === 0, (await here(p)).join(", "));

    listeningDemo.rows = listeningDemo.month();
    p = await go("/settings");
    say("the summary: time, songs and days", (await seen(card(p).getByText("4 h 22 min"))) && (await seen(card(p).getByText("6 songs on 5 days"))));
    say("five songs with their tags, and three stations", (await card(p).locator("ol > li").count()) === 5 && (await card(p).locator("ol .made-tag").count()) >= 5 && (await card(p).locator("ul > li").count()) === 3);
    await card(p).scrollIntoViewIfNeeded();
    await picture(card(p), "summary");
    await p.getByRole("button", { name: "Delete my history" }).click();
    await seen(p.getByRole("dialog"));
    await picture(p, "delete");
    await p.getByRole("button", { name: "No, keep it" }).click();
    say("keeping it keeps it", listeningDemo.rows.length > 0);
    await p.getByRole("button", { name: "Delete my history" }).click();
    await p.getByRole("button", { name: "Delete it all" }).click();
    say("deleted, and still on", (await seen(card(p).getByText("Nothing here yet"))) && listeningDemo.rows.length === 0 && (await knob(p).getAttribute("aria-checked")) === "true");
    listeningDemo.rows = listeningDemo.month();
    await p.reload();
    await seen(card(p).getByText("4 h 22 min"));
    await knob(p).click();
    say("off keeps what was kept, until it is deleted", (await seen(card(p).getByText("What was kept while it was on is still here"))) && (await seen(p.getByRole("button", { name: "Delete my history" }))));
    await picture(card(p), "off-kept");

    await p.evaluate(() => localStorage.setItem("onus:heard:wait:someone", "[]"));
    await p.getByRole("button", { name: "Sign out" }).last().click();
    await p.waitForTimeout(1000);
    say("signing out leaves nothing on the device", (await p.evaluate(() => Object.keys(localStorage).filter((k) => /^onus:(heard|history):/.test(k)).length)) === 0);

    if (APP) {
      p = await go("/you");
      await p.getByRole("link", { name: /Your listening history/ }).click();
      await seen(card(p));
      await p.waitForTimeout(1500);
      const y = (await p.locator("#history-h").boundingBox())?.y ?? -1;
      say("the row on You leads to the card", y > 0 && y < 844, `${y}`);
      await picture(p, "from-you");
    }
    p = await go("/privacy#listening-history", { signedIn: false });
    say("Privacy says it in plain words", await seen(p.getByText("While it is off, nothing is kept")));
    await p.locator("#listening-history").scrollIntoViewIfNeeded();
    await picture(p, "privacy");

    listeningDemo.reset({ on: new Date().toISOString() });
    listeningDemo.rows = listeningDemo.month();
    for (const size of [[320, 640], [390, 844], [360, 374], [768, 900], [844, 390]]) {
      p = await go("/settings", { size });
      await seen(card(p).getByText("4 h 22 min"));
      const over = await sideways(p);
      say(`no sideways scroll at ${size.join("x")}`, over <= 0, `${over}px`);
      await card(p).scrollIntoViewIfNeeded();
      await picture(p, `at-${size.join("x")}`);
    }
  } finally {
    tables.radio_tracks = before;
    listeningDemo.reset();
  }
};
