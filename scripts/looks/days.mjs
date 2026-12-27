// "Your days": the count, the week, a mark celebrated once and its flyer, and ONUS Guess counting days played.
import { listeningDemo } from "../mock-listening.mjs";
import { ME, P2 } from "../mock-data.mjs";

/** Twenty quiet seconds. */
const CLIP = (() => {
  const n = 8000 * 20;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  return b;
})();

export default async ({ open, say, picture, seen, sideways, APP }) => {
  const HOME = APP ? "/you" : "/";
  const card = (p) => p.getByTestId("days-card");
  const total = (p) => p.getByTestId("days-total").textContent();
  const words = (p) => p.evaluate(() => document.body.innerText);
  try {
    listeningDemo.reset();
    let p = await open(HOME, { wide: !APP });
    say("ten days, and four to the next mark", (await seen(card(p).getByText("4 days to 14"))) && (await total(p)) === "10");
    say("a dot for each of the last seven days", (await card(p).locator("li").count()) === 7 && (await card(p).locator("li").last().innerText()).includes("Today"));
    say("an old mark is not celebrated", (await p.getByTestId("days-mark").count()) === 0);
    await picture(card(p), "card");
    await picture(p, "where-it-stands");

    listeningDemo.days = 14;
    await p.reload();
    const mark = p.getByTestId("days-mark");
    say("day 14 is celebrated", (await seen(mark)) && (await mark.textContent()) === "14 days. That's you.");
    await p.waitForTimeout(500);
    await picture(card(p), "mark");
    const file = p.waitForEvent("download", { timeout: 15000 }).then((d) => d.suggestedFilename(), (e) => e.message);
    await card(p).getByRole("button", { name: "Share 14 days" }).click();
    const name = await file;
    say("its flyer can be shared or saved", /\.png$/.test(name), name);
    await p.reload();
    await seen(card(p));
    await p.waitForTimeout(400);
    say("and only once", (await mark.count()) === 0 && (await seen(card(p).getByRole("button", { name: "Share 14 days" }))));

    listeningDemo.reset({ days: 13 });
    p = await open(HOME, { wide: !APP });
    await seen(card(p));
    listeningDemo.days = 14;
    await p.emulateMedia({ reducedMotion: "reduce" });
    await p.reload();
    await seen(p.getByTestId("days-mark"));
    say("with less motion nothing moves", await p.getByTestId("days-mark").evaluate((el) => getComputedStyle(el).animationName === "none"));

    listeningDemo.reset({ days: 0, guessDays: 0, today: false });
    p = await open(HOME, { wide: !APP });
    say("nobody starts with a telling off", (await seen(card(p).getByText("your first day lands here"))) && (await seen(card(p).getByText("3 days to 3"))));
    await picture(card(p), "zero");

    listeningDemo.reset({ today: false });
    p = await open(`/u/${ME.handle}`);
    say("it is on your own profile", await seen(card(p)));
    say("a quiet day takes nothing away", (await total(p)) === "10" && !/lost|missed|streak/i.test(await card(p).innerText()));
    await card(p).scrollIntoViewIfNeeded();
    await picture(card(p), "profile");
    p = await open(`/u/${P2.handle}`);
    await seen(p.getByRole("heading", { level: 1 }));
    await p.waitForTimeout(600);
    say("nobody sees it on yours", (await card(p).count()) === 0);
    p = await open(HOME, { signedIn: false });
    await p.waitForTimeout(1200);
    say("signed out there is no card", (await card(p).count()) === 0);

    // ONUS Guess: finish today's five, then the result.
    listeningDemo.reset();
    p = await open("/guess", { routes: [["**/game/clip/**", (route) => route.fulfill({ status: 200, contentType: "audio/wav", body: CLIP })]] });
    await p.getByRole("button", { name: "Play the clip" }).click();
    await p.waitForTimeout(1500);
    say("a clip keeps playing after the press", (await p.getByRole("button", { name: "Pause the clip" }).count()) === 1);
    const lock = p.getByRole("button", { name: "Lock in my guess" });
    for (let i = 0; i < 5; i++) {
      if (!(await lock.waitFor({ timeout: 4000 }).then(() => true, () => false))) break;
      await p.getByRole("button", { name: "Human", exact: true }).click();
      await lock.click();
      const on = p.getByRole("button", { name: /^(Next clip|See today's result)$/ });
      const last = /result/i.test(await on.innerText());
      await on.click();
      // The old button goes a moment later, so the last one is not waited for again.
      if (last) break;
      // The answered clip leaves the page before the next one can be pressed.
      await on.waitFor({ state: "detached", timeout: 5000 }).catch(() => undefined);
      await p.waitForTimeout(700);
    }
    const tile = p.locator("dl > div").filter({ hasText: "Days played" });
    say("the result counts days played", (await seen(tile)) && (await tile.innerText()).includes("6"));
    await picture(p.locator("section").filter({ has: tile }).last(), "guess-result");
    const pages = [await words(p)];
    for (const path of ["/play", "/explore", ...(APP ? ["/you"] : [])]) pages.push(await words(await open(path)));
    pages.push(await words(await open("/guess", { signedIn: false })));
    say("no page speaks of a streak", !pages.some((t) => /streak/i.test(t)));

    for (const size of [[320, 640], [390, 844], [360, 374], [768, 900], [844, 390], [616, 816]]) {
      p = await open(APP ? "/you" : `/u/${ME.handle}`, { size });
      await seen(card(p));
      const over = await sideways(p);
      say(`no sideways scroll at ${size.join("x")}`, over <= 0, `${over}px`);
      await card(p).scrollIntoViewIfNeeded();
      await picture(p, `at-${size.join("x")}`);
    }
  } finally {
    listeningDemo.reset();
  }
};
