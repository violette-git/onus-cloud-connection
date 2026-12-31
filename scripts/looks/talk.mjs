// Hold a message, swipe it, change it, take it away: between two people, on a phone. Demo data only.
import { P2 } from "../mock-data.mjs";
import { hold, menu, row, swipe, whole } from "../talk-fingers.mjs";

export default async ({ open, say, picture, seen, sideways }) => {
  // ------------------------------------------------ two people, a phone
  const p = await open(`/inbox/${P2.handle}`);
  const mine = row(p, "drums all at once");
  // One note at a time: the news about "Seen" first, then this one.
  await p.getByTestId("seen-news").getByRole("button", { name: "Got it" }).click();
  say("the hint shows on a touch screen", await seen(p.getByText("Hold a message for emoji")));
  await picture(p, "phone-1-talk");
  await hold(p, mine);
  say("holding opens the menu", (await seen(menu(p).getByRole("button", { name: "Edit" }))) && (await menu(p).getByRole("button", { name: "Delete" }).count()) === 1);
  say("the menu is whole on the screen", await whole(p, menu(p)));
  await picture(p, "phone-2-hold");
  await menu(p).getByRole("button", { name: "More emoji" }).click();
  await p.waitForTimeout(260);
  await picture(p, "phone-3-emoji");
  await menu(p).getByRole("button", { name: "rocket" }).click();
  say("an emoji lands on the message", await seen(mine.getByRole("button", { name: /^rocket, 1/ })));
  say("the hint is gone for good once used", (await p.getByText("Hold a message for emoji").count()) === 0);
  await hold(p, mine);
  await menu(p).getByRole("button", { name: "Edit" }).click();
  const box = p.locator("#message-body");
  say("edit puts the words in the box", (await box.inputValue()) === "Demo words: yes, and then the drums all at once" && (await seen(p.getByText("Editing your message"))));
  await box.fill("Demo words: yes, then the drums");
  await picture(p, "phone-4-edit");
  await p.getByRole("button", { name: "Save" }).click();
  say("the change shows", (await seen(row(p, "yes, then the drums").getByText("Edited"))) && (await box.inputValue()) === "");
  const theirs = row(p, "ok I moved it");
  await swipe(p, theirs, 90, 4, () => picture(p, "phone-5-swipe"));
  say("a swipe to the right answers that message", (await seen(p.getByText("Reply to Demo Creator"))) && (await box.evaluate((b) => b === document.activeElement)));
  await box.fill("Demo words: perfect");
  await p.getByRole("button", { name: "Send", exact: true }).click();
  say("the answer carries what it answers", await seen(row(p, "Demo words: perfect").getByText("ok I moved it")));
  await swipe(p, theirs, 30, 2);
  say("a short swipe does nothing", (await p.getByTestId("talk-bar").count()) === 0);
  const list = p.locator("[aria-live=polite].overflow-y-auto").first();
  const from = await list.evaluate((e) => e.scrollTop);
  await swipe(p, row(p, "that is so much better"), 10, 160);
  say("moving up or down still scrolls, and opens nothing", (await list.evaluate((e) => e.scrollTop)) < from && (await menu(p).count()) === 0 && (await p.getByTestId("talk-bar").count()) === 0);
  await list.evaluate((e) => (e.scrollTop = e.scrollHeight));
  await hold(p, row(p, "that is so much better"));
  await menu(p).getByRole("button", { name: "Delete" }).click();
  say("delete asks first", await seen(p.getByText("Delete this message?")));
  await p.getByRole("button", { name: "Delete", exact: true }).click();
  say("a note stays where it was", (await seen(p.getByText("You deleted a message", { exact: true }))) && (await row(p, "that is so much better").count()) === 0);
  await list.evaluate((e) => (e.scrollTop = e.scrollHeight));
  await p.waitForTimeout(300);
  await picture(p, "phone-6-after");
  await hold(p, row(p, "Demo song: Night Bus Home"));
  say("holding a song card opens the menu, not the song", (await seen(menu(p))) && p.url().endsWith(P2.handle));
  await p.locator(".msg-dim").click({ position: { x: 4, y: 4 } });
  say("nothing sticks out sideways", (await sideways(p)) <= 0);
};
