// "Seen" between two people and in a group, and the switch in Settings. Demo data only.
import { P2, uuid } from "../mock-data.mjs";
import { row } from "../talk-fingers.mjs";

const PREFS = (on) => [["**/rest/v1/social_prefs*", (r) => (r.request().method() === "GET" ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ songs_from: "friends", tags_from: "anyone", likes_in_feed: true, together_from: "friends", read_receipts: on }]) }) : r.fallback())]];

export default async ({ open, say, picture, seen, sideways }) => {
  const p = await open(`/inbox/${P2.handle}`);
  say("the news is said once", await seen(p.getByTestId("seen-news")));
  await picture(p, "phone-news");
  await p.getByTestId("seen-news").getByRole("button", { name: "Got it" }).click();
  say("the newest of mine says when it was seen", await seen(row(p, "that is so much better").getByText(/^Seen /)));
  say("and only that one", (await p.getByTestId("seen").count()) === 1);
  await p.locator("#message-body").fill("Demo words: one more idea");
  await p.getByRole("button", { name: "Send", exact: true }).click();
  say("a new one says Sent, and the last seen one keeps its time", (await seen(row(p, "one more idea").getByText("Sent", { exact: true }))) && (await seen(row(p, "that is so much better").getByText(/^Seen /))));
  await picture(p, "phone-private");
  const off = await open(`/inbox/${P2.handle}`, { routes: PREFS(false) });
  say("switched off: nothing shows, and no news", (await seen(row(off, "that is so much better"))) && (await off.getByTestId("seen").count()) === 0 && (await off.getByTestId("seen-news").count()) === 0);

  const g = await open(`/inbox/g/${uuid(9101)}`);
  // Two notices, one at a time (the other is hidden meanwhile), in whichever order they load: press the one that shows.
  await seen(g.getByTestId("seen-news"));
  await g.waitForTimeout(1500);
  const notice = g.locator('button:text-is("Got it"):visible');
  for (let n = 0; n < 3 && (await notice.count()); n++) {
    await notice.first().click();
    await g.waitForTimeout(700);
  }
  say("both notices go away", (await notice.count()) === 0);
  const by = g.getByTestId("seen");
  say("a group says who saw it", (await seen(by)) && /^Seen by /.test(await by.innerText()), await by.innerText());
  await picture(g, "phone-group");
  const f = await open(`/inbox/${P2.handle}`, { size: [360, 380] });
  say("a flip phone's outside screen: nothing sticks out", (await seen(f.getByTestId("seen-news"))) && (await sideways(f)) <= 0);
  await picture(f, "flip-cover");

  const s = await open("/settings#read-receipts");
  const sw = s.getByRole("switch", { name: /Show "Seen"/ }).or(s.getByRole("checkbox", { name: /Show "Seen"/ }));
  say("Settings has the switch, on", (await seen(sw)) && ((await sw.getAttribute("aria-checked")) ?? String(await sw.isChecked())) === "true");
  await sw.scrollIntoViewIfNeeded();
  await picture(s, "phone-settings");
  await sw.click();
  say("it saves at once", await seen(s.getByText("Saved.", { exact: true })));
};
