// Lyric cards on a song page: picking neighbors by press and by keyboard, the limits, the three looks in both shapes
// (each made card is saved to the out folder), Save, and who does not get the button.
import { statSync, writeFileSync } from "node:fs";
import { uuid } from "../mock-data.mjs";

const THEIRS = `/songs/${uuid(702)}`;
const MINE = `/songs/${uuid(701)}`;

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE, out }) => {
  const kept = `${out}/${APP ? "app" : "site"}-lyric-cards`;
  const panel = (p) => p.locator("#lyric-card");
  const start = async (path, opts = {}) => {
    const p = await open(path, opts);
    await p.getByRole("button", { name: "Make a lyric card" }).click();
    await panel(p).getByRole("listbox", { name: "Lines of the song" }).waitFor();
    return p;
  };
  const line = (p, name) => panel(p).getByRole("option", { name, exact: true });
  const card = (p) => panel(p).locator("img");
  /** Waits for a newly drawn card, and reads it back. */
  const drawn = async (p, change) => {
    const before = await card(p).getAttribute("src").catch(() => null);
    await change();
    // Two presses in a row make one card: let it settle.
    await p.waitForTimeout(600);
    await p.waitForFunction((b) => {
      const i = document.querySelector("#lyric-card img");
      return i && i.getAttribute("src") !== b && i.complete && i.naturalWidth > 0;
    }, before);
    return card(p).evaluate(async (i) => {
      const c = document.createElement("canvas");
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const x = c.getContext("2d");
      x.drawImage(i, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const seen = new Map();
      for (let k = 0; k < d.length; k += 16) {
        const key = (d[k] << 16) | (d[k + 1] << 8) | d[k + 2];
        seen.set(key, (seen.get(key) ?? 0) + 1);
      }
      const most = Math.max(...seen.values()) / (d.length / 16);
      const blob = await (await fetch(i.src)).blob();
      const url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
      return { w: c.width, h: c.height, most, type: blob.type, size: blob.size, url };
    });
  };
  const keep = (got, name) => writeFileSync(`${kept}-${name}.png`, Buffer.from(got.url.split(",")[1], "base64"));

  // Someone else's song, with shared lyrics.
  const p = await start(THEIRS);
  say("section tags can't be picked", (await panel(p).getByRole("option").count()) === 4 && (await panel(p).getByRole("option", { name: /Chorus|Verse/ }).count()) === 0);
  say("nothing is drawn before a line is picked", (await card(p).count()) === 0 && (await seen(panel(p).getByText("Your card shows here once you pick a line."))));
  let got = await drawn(p, () => line(p, "Take the long way").click());
  say("one press makes a card", got.w === 1080 && got.h === 1350 && got.type === "image/png" && got.size > 20_000, JSON.stringify({ ...got, url: undefined }));
  keep(got, "one-line");
  await drawn(p, () => line(p, "Take the long way home").click());
  say("a line next to it joins", (await seen(panel(p).getByText(/^2 lines, 40 of 240 letters/))) && (await panel(p).locator('[role=option][aria-selected="true"]').count()) === 2);
  say("the picture says what is on it", /Take the long way \/ Take the long way home$/.test((await card(p).getAttribute("alt")) ?? ""), await card(p).getAttribute("alt"));
  await drawn(p, () => panel(p).getByRole("button", { name: "Line above" }).click());
  say("Line above adds one", await seen(panel(p).getByText(/^3 lines/)));
  await picture(p, "phone-screen");
  for (const shape of ["Tall", "Story"])
    for (const look of ["Print", "Ink", "Quote"]) {
      const label = (t) => panel(p).locator("label", { hasText: new RegExp(`^${t}$`) });
      got = await drawn(p, async () => {
        if (!(await panel(p).getByRole("radio", { name: shape }).isChecked())) await label(shape).click();
        await label(look).click();
      });
      say(`${look} ${shape} draws`, got.w === 1080 && got.h === (shape === "Tall" ? 1350 : 1920) && got.most < 0.93, `${got.w}x${got.h}, most of one color ${got.most.toFixed(2)}, ${got.size} bytes`);
      keep(got, `${look}-${shape}`.toLowerCase());
    }
  await picture(panel(p), "phone-panel");

  // Keyboard: one stop for Tab, arrows to walk, Shift to take more.
  await panel(p).getByRole("button", { name: "Start over" }).click();
  say("Start over empties it", (await card(p).count()) === 0 && (await panel(p).locator('[role=option][aria-selected="true"]').count()) === 0);
  await panel(p).locator('[role=option][tabindex="0"]').focus();
  await p.keyboard.press("Home");
  await p.keyboard.press("Enter");
  await p.keyboard.press("Shift+ArrowDown");
  await p.keyboard.press("Shift+ArrowDown");
  say("Shift and the arrows take more lines", (await seen(panel(p).getByText(/^3 lines/))) && (await panel(p).locator('[role=option][tabindex="0"]').count()) === 1);
  await p.keyboard.press("Shift+ArrowUp");
  say("and let them go again", await seen(panel(p).getByText(/^2 lines/)));

  await p.waitForTimeout(700);
  const [file] = await Promise.all([p.waitForEvent("download"), panel(p).getByRole("button", { name: "Save" }).click()]);
  await file.saveAs(`${kept}-saved.png`);
  say("Save gives a picture", /^onus-lyrics-demo-song-night-bus-home\.png$/.test(file.suggestedFilename()) && statSync(`${kept}-saved.png`).size > 20_000, file.suggestedFilename());
  const small = await panel(p).locator("button, label:has(input[type=radio])").evaluateAll((els) => els.map((e) => [e.textContent || e.getAttribute("aria-label"), e.getBoundingClientRect()]).filter(([, r]) => r.width < 43.5 || r.height < 43.5).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
  say("controls are 44 px or more", small.length === 0, small.join(", "));
  await panel(p).getByRole("button", { name: "Close the lyric card" }).click();
  say("closing gives the focus back", await p.getByRole("button", { name: "Make a lyric card" }).evaluate((b) => b === document.activeElement));

  // The limits, on your own song.
  const own = await start(MINE, { size: [360, 374] });
  for (const t of ["Demo porch light hums all night", "Moths write their names on it", "I count the cars that are not yours"]) await line(own, t).click();
  await panel(own).getByRole("button", { name: "Line below" }).click();
  await panel(own).getByRole("button", { name: "Line below" }).click();
  say("a fifth line is refused, with why", await seen(panel(own).getByText(/^4 lines.*A card holds 4 lines\./)));
  await line(own, "(leave it on)").click();
  say("a line far away starts over", await seen(panel(own).getByText(/^1 line,/)));
  await panel(own).getByRole("button", { name: "Start over" }).click();
  await line(own, "The kettle knows my walk").click();
  await panel(own).getByRole("button", { name: "Line below" }).click();
  got = await drawn(own, () => panel(own).getByRole("button", { name: "Line below" }).click());
  keep(got, "longest");
  await panel(own).getByRole("button", { name: "Line above" }).click();
  say("more than 240 letters is refused, with why", await seen(panel(own).getByText(/^3 lines, 236 of 240 letters\. A card holds 240 letters\./)));
  await picture(own, "flip");

  for (const [label, opts] of [["phone", {}], ["flip", { size: [360, 374] }], ["narrow", { size: [320, 640] }], ["fold", { size: [768, 830] }], ["wide", { wide: true }]]) {
    const q = await start(THEIRS, opts);
    await drawn(q, () => line(q, "Take the long way").click());
    const over = await sideways(q);
    say(`nothing sticks out, ${label}`, over <= 0, `${over} px`);
    await picture(panel(q), `panel-${label}`);
  }

  const out2 = await start(THEIRS, { signedIn: false });
  await drawn(out2, () => line(out2, "Take the long way").click());
  say("signed out: shared lyrics make a card too", await seen(panel(out2).getByRole("button", { name: "Save" })));

  // The database gives no lyrics to someone who may not read them.
  const hidden = await open(THEIRS, { routes: [[`${SUPABASE}/rest/v1/song_lyrics*`, (r) => (r.request().method() === "GET" ? r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" }) : r.fallback())]] });
  await hidden.getByRole("button", { name: "Share flyer" }).waitFor();
  await hidden.waitForTimeout(800);
  say("lyrics that are not shared: no button", (await hidden.getByRole("button", { name: "Make a lyric card" }).count()) === 0);

  // An older install of the phone app can't save files.
  const old = await open(THEIRS);
  await old.addInitScript(() => Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36 ONUS-Android" }));
  await old.reload();
  await old.getByRole("button", { name: "Make a lyric card" }).click();
  const there = panel(old).getByRole("link", { name: "Open in the browser" });
  say("an older phone app sends you to the phone's browser", (await seen(there)) && (await there.getAttribute("href")) === `https://onus.social${THEIRS}#lyric-card`);

  const straight = await open(`${THEIRS}#lyric-card`);
  say("that address opens the maker", await seen(panel(straight).getByRole("listbox")));

  if (APP) {
    const x = await open("/explore");
    await x.getByRole("button", { name: "More for Demo song: Night Bus Home" }).first().click();
    await x.getByRole("dialog").getByText("Make a lyric card").click();
    say("the More sheet opens the maker", await seen(panel(x).getByRole("listbox")));
  }
};
