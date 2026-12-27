// First plays, artist hours, song battles and the release planner, on the built site or app with demo data.
import { hoursDemo } from "../mock-hours.mjs";

const SIZES = [[320, 640], [360, 374], [768, 830], [844, 390]];
export default async ({ open, say, picture, seen, sideways, APP }) => {
  hoursDemo.reset();
  let p = await open(APP ? "/radio/station" : "/radio", { wide: !APP });
  const booked = p.getByTestId("specials");
  say("the radio page says what is booked", (await seen(booked.getByText("An hour with Demo Creator"))) && (await seen(booked.getByText("On now"))) && (await booked.locator("li").count()) === 3);
  await booked.scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await picture(booked, "booked");
  const bell = booked.getByRole("button", { name: /^Remind me/ }).first();
  await bell.click();
  await p.waitForTimeout(600);
  say("a press asks for a reminder", (await bell.getAttribute("aria-pressed")) === "true");

  p = await open("/radio-hours", { wide: !APP });
  await seen(p.getByText("Which song?"));
  await picture(p, "first-play");
  await p.getByRole("button", { name: "Book the first play" }).click();
  say("it says what is missing", await seen(p.getByText("Pick a song.")));
  await p.getByRole("radio").first().click();
  await p.getByRole("group", { name: "Hour" }).getByRole("button").first().click();
  await p.getByRole("button", { name: "Book the first play" }).click();
  say("a first play is booked", await seen(p.getByText("You have a first play booked", { exact: false })));
  await p.getByRole("button", { name: "Cancel", exact: true }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Cancel it" }).click();
  say("and can be cancelled", await seen(p.getByText("Nothing booked yet.")));
  await p.getByRole("button", { name: "An hour of your picks" }).click();
  const add = p.getByRole("button", { name: /^Add Demo/ });
  await seen(add.first());
  for (let i = 0; i < 6; i++) await add.first().click();
  say("the hour fills up", (await seen(p.getByText(/^6 songs, 20 minutes/))) && (await seen(p.getByText("Fill at least half an hour", { exact: false }))));
  await p.getByRole("button", { name: /down$/ }).first().click();
  await picture(p, "takeover");
  hoursDemo.empty = true;
  p = await open("/radio-hours");
  say("no new song: where to start", await seen(p.getByRole("link", { name: "Add a song", exact: true }).first()));
  hoursDemo.reset();

  p = await open("/battles", { wide: !APP });
  await seen(p.getByRole("heading", { name: "Vote now" }));
  await picture(p, "battles");
  const open_ = p.getByRole("region", { name: "Vote now" });
  await open_.getByRole("button", { name: /^Vote for/ }).first().click();
  say("a vote shows the shares", (await seen(open_.getByText("Your vote"))) && (await open_.getByTestId("share").count()) === 2 && (await open_.getByRole("button", { name: /^Vote for/ }).count()) === 0);
  say("a finished one has a winner or says there are too few votes", (await seen(p.getByLabel("Winner"))) && (await seen(p.getByText("Not enough votes for a winner."))));
  await p.getByLabel("Your song").selectOption({ index: 1 });
  await p.getByRole("button", { name: "Send it into battle" }).click();
  say("a song waits for its opponent", await seen(p.getByText("is waiting", { exact: false })));
  await picture(p, "battles-after");
  hoursDemo.reset();

  p = await open("/releases", { wide: !APP });
  const plan = p.getByTestId("plan");
  say("a plan lists its steps by day", (await seen(plan)) && (await plan.getByRole("checkbox").count()) === 6 && /5 steps left/.test(await plan.innerText()) && /Today/.test(await plan.innerText()));
  await picture(p, "plan");
  await p.getByRole("button", { name: "New plan" }).click();
  await p.getByRole("button", { name: "Make the plan" }).click();
  say("a plan needs a name", await seen(p.getByText("Give it a name", { exact: false })));
  for (const path of ["/radio-hours", "/battles", "/releases"])
    for (const size of SIZES) {
      p = await open(path, { size });
      // Filled in, not just opened: the pictures are of the finished page.
      await seen(p.locator("main h1"));
      const full = await p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 }).then(() => true, () => false);
      if (!full) say(`${path} fills in at ${size.join("x")}`, false);
      await p.waitForTimeout(300);
      const over = await sideways(p);
      if (over > 0 || size[0] === 360) say(`${path} fits ${size.join("x")}`, over <= 0, `${over}px`);
      if (APP && size[0] === 768) await picture(p, `fold-${path.slice(1)}`);
    }
};
