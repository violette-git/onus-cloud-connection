// The same in a group, a chat room and at a party. Demo data only.
import { uuid } from "../mock-data.mjs";
import { hold, menu, row, swipe, whole } from "../talk-fingers.mjs";

export default async ({ open, say, picture, seen }) => {
  // ------------------------------------------------ a group, a room and a party
  const g = await open(`/inbox/g/${uuid(9101)}`);
  await seen(row(g, "bridge though"));
  await hold(g, row(g, "adding it to the drive playlist"));
  say("group: others can be reported, not edited", (await seen(menu(g).getByRole("button", { name: "Report" }))) && (await menu(g).getByRole("button", { name: "Edit" }).count()) === 0);
  await picture(g, "phone-group-hold");
  await menu(g).getByRole("button", { name: "Report" }).click();
  say("group: the report window opens", await seen(g.getByText("What is the problem?")));
  await g.getByRole("button", { name: "Cancel" }).click();
  await swipe(g, row(g, "adding it to the drive playlist"));
  await g.locator("#message-body").fill("Demo words: same here");
  await g.getByRole("button", { name: "Send", exact: true }).click();
  say("group: the answer lands", await seen(row(g, "same here").getByText("adding it to the drive")));

  const c = await open("/chat/general");
  await seen(row(c, "who is working on a chorus"));
  await picture(c, "phone-room");
  await hold(c, row(c, "me, a slow one"));
  await menu(c).getByRole("button", { name: "Edit" }).click();
  await c.locator("#chat-body").fill("Demo reply: me, a really slow one.");
  await c.getByRole("button", { name: "Save" }).click();
  say("room: edit works", await seen(row(c, "really slow one").getByText("(edited)")));
  await hold(c, row(c, "who is working on a chorus"));
  await menu(c).getByRole("button", { name: "fire" }).click();
  say("room: an emoji on a message from Discord", await seen(row(c, "who is working on a chorus").getByRole("button", { name: /^fire, 1/ })));

  const t = await open(`/parties/${uuid(6601)}`);
  const line = row(t, "the voice comes in so softly");
  await seen(line);
  await line.scrollIntoViewIfNeeded();
  await swipe(t, line);
  await t.getByPlaceholder("Say something").fill("Demo words: chills");
  await t.getByRole("button", { name: "Send", exact: true }).click();
  say("party: answer works", await seen(row(t, "chills").getByText("the voice comes in")));
  await hold(t, line);
  say("party: the menu opens", (await seen(menu(t).getByRole("button", { name: "Report" }))) && (await whole(t, menu(t))));
  await picture(t, "phone-party-hold");
};
