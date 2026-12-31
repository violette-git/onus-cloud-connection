// The open challenge where people land: the flyer on Home, the line on the front page and on the app's Listen screen,
// and the way to it from the menus. It has to go away by itself when nothing is open.
import { ME } from "../mock-data.mjs";
const DAY = 86_400_000;
const at = (days) => new Date(Date.now() + days * DAY).toISOString();
const ONE = {
  id: "00000000-0000-4000-8000-000000009901", title: "The one nobody heard",
  brief: "Everybody has a song that deserved better. Enter the one you love that hardly anyone has played.\n\nOld or new, any style, any tool.",
  from_request_id: null, starts_at: at(-1.1), ends_at: at(17.4), status: "open", created_by: null, created_at: at(-1.1), closed_at: null, request: null, creator: { handle: "demo_host", display_name: "Demo Host" },
};
const json = (body) => (route) => route.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const SIZES = [[320, 640], [390, 844], [360, 374], [474, 524], [344, 882], [656, 728], [752, 835], [844, 390], [1280, 900], [1440, 900]];

export default async ({ open, say, picture, seen, sideways, APP }) => {
  const go = (path, { challenges = [ONE], entries = [], ...opts } = {}) =>
    open(path, { ...opts, routes: [["**/rest/v1/challenges?**", json(challenges)], ["**/rest/v1/challenge_entries?**", json(entries)]] });
  const flyer = (p) => p.getByTestId("open-challenge");
  const strip = (p) => p.getByTestId("challenge-strip");

  const spot = APP ? strip : flyer;
  let p = await go("/", { wide: !APP });
  say("the open challenge is on the first screen", (await seen(spot(p))) && (await spot(p).boundingBox()).y < 330, JSON.stringify(await spot(p).boundingBox()));
  say("with the days left", (await spot(p).innerText()).replace(/\s+/g, " ").toLowerCase().includes("17 days left"));
  if (!APP) say("and an honest count", await seen(flyer(p).getByText("No entries yet. Yours would be the first.")));
  await spot(p).getByRole("link").click();
  say("Enter opens the challenge", p.url().endsWith(`/challenges/${ONE.id}`));

  p = await go("/", { wide: !APP, entries: [{ id: "e1", challenge_id: ONE.id }] });
  say("someone who entered is told so", await seen(spot(p).getByText(/You're in/)));

  p = await go("/", { wide: !APP, challenges: [{ ...ONE, created_by: ME.id }] });
  say("whoever picks the winners is not asked to enter", await seen(spot(p).getByRole("link", { name: /See the entries|Judge/ })));
  const one = (row) => open(`/challenges/${ONE.id}`, { routes: [["**/rest/v1/challenges?**", (r) => json(r.request().headers()["accept"]?.includes("object") ? row : [row])(r)], ["**/rest/v1/challenge_entries?**", json([])]] });
  p = await one(ONE);
  say("the page says who picks the winners", await seen(p.getByText("Demo Host started this challenge and picks the winners.")));
  p = await one({ ...ONE, from_request_id: ONE.id, request: { id: ONE.id, title: "Demo request", requester_id: ONE.id } });
  say("and it is the one who asked, when it came from a request", await seen(p.getByText("The person who asked for the song picks the winners.")));

  p = await go("/", { wide: !APP, challenges: [{ ...ONE, ends_at: at(-0.1) }] });
  await p.waitForTimeout(1500);
  say("nothing shows once it has ended", (await spot(p).count()) === 0);
  p = await go("/", { wide: !APP, challenges: [{ ...ONE, starts_at: at(1) }] });
  await p.waitForTimeout(1500);
  say("nothing shows before it opens", (await spot(p).count()) === 0);

  if (APP) {
    p = await go("/explore");
    say("Explore has the way to challenges", await seen(p.getByRole("link", { name: /^Challenges/ })));
  } else {
    p = await go("/", { wide: true, signedIn: false });
    say("the front page has the line on top", (await seen(strip(p))) && (await strip(p).boundingBox()).y < 140);
    p = await go("/", { size: [390, 844] });
    await p.getByRole("button", { name: "Menu" }).click();
    say("Challenges is in the menu", await seen(p.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Challenges" })));
    await picture(p, "menu");
    for (const [signedIn, large] of [[true, false], [false, false], [true, true]]) {
      p = await go("/", { size: [1280, 900], wide: true, signedIn });
      if (large) await p.evaluate(() => (document.documentElement.dataset.text = "large"));
      await seen(p.getByRole(signedIn ? "button" : "link", { name: signedIn ? "Open account menu" : "Get started" }));
      await p.waitForTimeout(300);
      const spare = await p.evaluate(() => {
        const row = document.querySelector("header .container-onus");
        const right = Math.max(...[...row.querySelectorAll("a, button")].map((x) => x.getBoundingClientRect().right));
        return Math.round(row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight) - right);
      });
      const there = await p.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Challenges" }).isVisible();
      say(`the wide menu fits, signed ${signedIn ? "in" : "out"}${large ? ", larger text" : ""}`, there === !large && spare >= 0, `${spare}px past the edge is minus`);
      if (signedIn) await picture(p.getByRole("banner").first(), `wide-menu${large ? "-large" : ""}`);
    }
  }

  for (const size of SIZES) {
    for (const signedIn of APP ? [true] : [true, false]) {
      p = await go("/", { size, signedIn, wide: size[0] > 1000 });
      const it = signedIn && !APP ? flyer(p) : strip(p);
      await seen(it);
      await p.waitForTimeout(500);
      const over = await sideways(p);
      say(`no sideways scroll at ${size.join("x")}${signedIn ? "" : ", signed out"}`, over <= 0, `${over}px`);
      if (APP) {
        const low = await p.evaluate(() => Math.round(document.querySelector(".oa-tabs").getBoundingClientRect().top - document.querySelector(".oa-go").getBoundingClientRect().bottom));
        say(`the play button stays whole at ${size.join("x")}`, size[0] > 700 || low >= 0, `${low}px over the tabs`);
      }
      await picture(p, `at-${size.join("x")}${signedIn ? "" : "-out"}`);
    }
  }
  p = await go("/", { challenges: [{ ...ONE, title: "Write the song that plays when the diner closes and nobody wants to go home", ends_at: at(0.2) }] });
  await seen(spot(p));
  await p.waitForTimeout(400);
  say("a long name fits", (await sideways(p)) <= 0);
  await picture(p, "long-name");
};
