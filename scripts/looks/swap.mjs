// Review swaps: where you stand, reviewing a song (the wait, a refusal, sending), your songs in line, signed out.
import { swapDemo } from "../mock-swap.mjs";

const WORKS = "The chorus lifts right when the drums come back in. Keep that.";
const CHANGE = "The second verse runs long. I would cut it in half and get back to the hook.";

export default async ({ open, say, picture, seen, sideways }) => {
  let asked = 0;
  const count = [["**/rest/v1/rpc/swap_next", (route) => { if (route.request().method() === "POST") asked++; return route.fallback(); }]];
  const go = (path = "/swap", opts = {}) => open(path, { routes: count, ...opts });
  const main = (p) => p.locator("main").first();
  const full = (p) => p.getByTestId("swap-boxes").getAttribute("data-full");
  const get = (p) => p.getByRole("button", { name: "Get a song" }).click();

  swapDemo.reset("owes");
  let p = await go("/swap", { wide: true });
  say("says what is owed", await seen(p.getByText("Give 2 more reviews and your next song can go in line.")));
  say("one of three boxes is full", (await full(p)) === "1");
  say("both reviews are there", (await p.getByTestId("swap-review").count()) === 2);
  say("opening the page asks for no song", asked === 0, `${asked} asked`);
  await picture(main(p), "wide");

  // Reviewing, start to end, on a phone.
  swapDemo.reset("owes");
  p = await go();
  await seen(p.getByTestId("swap-boxes"));
  await picture(p, "phone-top");
  await picture(main(p), "phone-all");
  await get(p);
  say("a press hands out one song", (await seen(p.getByTestId("swap-turn"))) && asked === 1, `${asked} asked`);
  say("the artist's question shows", await seen(p.getByText("Demo question: is the drop worth the wait?")));
  say("the song has its tags", await seen(p.getByTestId("swap-turn").locator(".made-tag")));
  await picture(p, "phone-turn");
  const send = p.getByRole("button", { name: "Send review" });
  await p.getByLabel("What works").fill("Nice");
  await p.getByLabel(/At this moment/).fill("soon");
  await send.click();
  say("a short review is refused in words", (await seen(p.getByText("Say what works in 40 characters or more."))) && (await seen(p.getByText("Write the time like 1:23, up to 60:00."))));
  await picture(p.getByTestId("swap-turn"), "phone-refused");
  await p.getByLabel("What works").fill(WORKS);
  await p.getByLabel("What to change").fill(CHANGE);
  await p.getByLabel(/At this moment/).fill("1:23");
  swapDemo.refuseOnce = "Listen a little longer first";
  await send.click();
  say("a refused send says why", await seen(p.getByText("Listen a little longer first.")));
  say("and keeps the text", (await p.getByLabel("What works").inputValue()) === WORKS && (await p.getByLabel("What to change").inputValue()) === CHANGE);
  await picture(p.getByTestId("swap-turn"), "phone-kept");
  swapDemo.refuseOnce = "This song is no longer in line. Take the next one";
  await send.click();
  const again = p.getByRole("button", { name: "Ask again" });
  say("a hold that ran out offers the song again", await seen(again));
  await again.click();
  await send.waitFor();
  say("with the words still there", (await p.getByLabel("What works").inputValue()) === WORKS);
  await send.click();
  say("sent", await seen(p.getByTestId("swap-sent")));
  say("the boxes filled up", (await full(p)) === "2", await full(p));
  say("nothing new is asked for by itself", asked === 2, `${asked} asked`);
  await picture(p, "phone-sent");
  await p.getByRole("button", { name: "Review another song" }).click();
  say("the next one comes on a press", await seen(p.getByRole("heading", { name: "Demo song: Porch Session Take Two" })));
  for (let i = 0; i < 2; i++) {
    const was = await p.locator("#swap-song-h").textContent();
    await p.getByRole("button", { name: "Skip this song" }).click();
    await p.waitForFunction((t) => document.getElementById("swap-song-h")?.textContent !== t, was);
  }
  say("skipping all of them says so", await seen(p.getByText("You skipped the rest")));

  // Listen first.
  swapDemo.reset("owes");
  swapDemo.fresh = true;
  p = await go();
  await get(p);
  const wait = p.getByRole("button", { name: /^Listen first/ });
  await seen(wait);
  const first = await wait.textContent();
  await p.waitForTimeout(2300);
  const later = await wait.textContent();
  say("Send waits and counts down", (await wait.isDisabled()) && first !== later, `${first} then ${later}`);
  await picture(p.getByTestId("swap-turn"), "phone-wait");

  // Your songs.
  swapDemo.reset("even");
  p = await go();
  say("nothing owed: all boxes full", (await seen(p.getByText("Your next song can go in line."))) && (await full(p)) === "3");
  await p.locator("main select").first().selectOption({ label: "Demo song: Treblo Tidewater" });
  await p.getByLabel(/One question for your reviewers/).fill("Is the pad too loud?");
  await p.getByRole("button", { name: "Put it in line" }).click();
  say("a song goes in line", await seen(p.getByTestId("swap-entry").filter({ hasText: "Treblo Tidewater" }).getByText("In line", { exact: true })));
  say("and three are owed", (await full(p)) === "0" && (await seen(p.getByRole("button", { name: "Give 3 reviews first" }))));
  const card = p.getByTestId("swap-entry").filter({ hasText: "Porch Light" });
  const thanks = card.getByRole("button", { name: /^Helpful/ }).nth(1);
  await thanks.click();
  await p.waitForTimeout(400);
  say("Helpful stays pressed", (await thanks.getAttribute("aria-pressed")) === "true");
  await picture(card, "phone-reviews");
  const small = await p.evaluate(() => [...document.querySelectorAll('[data-testid="swap-entry"] button, [data-testid="swap-boxes"] ~ div button, main select')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent.trim()));
  say("every control is 44 tall", small.length === 0, small.join(", "));
  await card.getByRole("button", { name: "Report" }).first().click();
  await p.getByLabel("What is the problem?").fill("Demo: not about the song");
  await p.getByRole("button", { name: "Send report" }).click();
  say("a reported review leaves, and the song waits for another", (await seen(card.getByText("2 of 3 in"))) && (await card.getByTestId("swap-review").count()) === 2);
  await card.getByRole("button", { name: "Take out of line" }).click();
  await seen(p.getByRole("dialog"));
  await picture(p, "phone-take-out");
  await p.getByRole("button", { name: "Take it out" }).click();
  say("a song can leave the line", await seen(card.getByText("Out of line")));

  // From a song's page.
  swapDemo.reset("new");
  p = await go();
  say("the first song goes in on trust", await seen(p.getByText("Your first song goes in on trust.")));
  await picture(p, "phone-new");
  const mine = (await p.locator("main select option").nth(1).getAttribute("value")) ?? "";
  p = await go(`/songs/${mine}`);
  const box = p.getByRole("link", { name: "Get three reviews" });
  await seen(box);
  await picture(p.locator("section").filter({ has: box }).last(), "song-page");
  await box.click();
  await seen(p.locator("main select"));
  say("a song's page brings that song along", (await p.locator("main select").first().inputValue()) === mine);

  // Nothing waiting, and enough for a day.
  swapDemo.reset("empty");
  p = await go();
  await get(p);
  say("an empty line says so and offers a way on", (await seen(p.getByText("Nothing waiting right now"))) && (await seen(p.getByRole("button", { name: "Copy the link" }))));
  await picture(p, "phone-empty");
  swapDemo.reset("rest");
  p = await go();
  await get(p);
  say("twelve in a day is enough", await seen(p.getByText("That's 12 reviews in a day")));

  p = await go("/swap", { signedIn: false });
  say("signed out: sign in and come back", (await p.getByRole("link", { name: "Sign in to start" }).getAttribute("href")) === "/auth?next=%2Fswap");
  await picture(p, "signed-out");

  p = await go("/notifications");
  say("the notifications read well and open the page", (await p.getByRole("link", { name: /reviewed your song/ }).getAttribute("href"))?.startsWith("/swap") && (await seen(p.getByText("found your review helpful"))));

  for (const size of [[320, 640], [390, 844], [360, 374], [768, 900], [844, 390]]) {
    swapDemo.reset("owes");
    p = await go("/swap", { size });
    await get(p);
    await seen(p.getByTestId("swap-turn"));
    const over = await sideways(p);
    say(`no sideways scroll at ${size.join("x")}`, over <= 0, `${over}px`);
    await picture(p, `at-${size.join("x")}`);
  }
  swapDemo.reset("owes");
};
