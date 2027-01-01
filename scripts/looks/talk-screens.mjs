// The menu on folds, a flip phone's outside screen, a phone on its side, and on a computer without a finger. Demo data only.
import { P2 } from "../mock-data.mjs";
import { hold, menu, row, whole } from "../talk-fingers.mjs";

export default async ({ open, say, picture, seen, sideways }) => {
  // ------------------------------------------------ folds, a flip phone's outside screen, a phone on its side
  for (const [name, size] of [["fold-open", [884, 1104]], ["fold-closed", [344, 882]], ["flip-cover", [360, 380]], ["sideways", [844, 390]]]) {
    const f = await open(`/inbox/${P2.handle}`, { size });
    const m = row(f, "that is so much better");
    await seen(m);
    // The news about "Seen" is read and pressed away once; until then it covers most of a flip phone's outside screen.
    await f.getByTestId("seen-news").getByRole("button", { name: "Got it" }).click();
    await m.scrollIntoViewIfNeeded();
    await hold(f, m);
    say(`${name}: letting go presses nothing`, (await f.getByText("Delete this message?").count()) === 0 && (await f.getByTestId("talk-bar").count()) === 0);
    say(`${name}: the menu is whole on the screen`, (await seen(menu(f))) && (await whole(f, menu(f))) && (await sideways(f)) <= 0, JSON.stringify(await menu(f).boundingBox()));
    await picture(f, name);
  }

  // ------------------------------------------------ a computer: mouse, then keyboard only
  const d = await open(`/inbox/${P2.handle}`, { wide: true });
  const dm = row(d, "ok I moved it");
  const dots = dm.getByRole("button", { name: /^Reply, emoji and more/ });
  say("computer: no hint about holding", (await seen(dm)) && (await d.getByText("Hold a message for emoji").count()) === 0);
  await dm.hover();
  await dots.click();
  await d.waitForTimeout(260);
  say("computer: the three dots open the same menu", await whole(d, menu(d)));
  await picture(d, "computer");
  await d.keyboard.press("Escape");
  say("computer: Escape closes it and goes back to the dots", (await menu(d).count()) === 0 && (await dots.evaluate((b) => b === document.activeElement)));
  await d.keyboard.press("Enter");
  await d.keyboard.press("ArrowRight");
  await d.keyboard.press("Enter");
  say("keyboard: Enter, an arrow and Enter add an emoji", await seen(dm.getByRole("button", { name: /^thumbs up, 1/ })));
  await d.keyboard.press("Escape");
  const out = await open("/chat/general", { signedIn: false, wide: true });
  say("signed out: emoji show, nothing opens", (await seen(row(out, "who is working on a chorus").getByRole("button", { name: /^thumbs up, 2/ }))) && (await out.getByRole("button", { name: /^Reply, emoji and more/ }).count()) === 0);
};
