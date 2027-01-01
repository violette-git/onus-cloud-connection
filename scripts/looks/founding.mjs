// The founding artist badge on a profile, its flyer, and "93 badges left" where someone is about to add a first song.
import { swapDemo } from "../mock-swap.mjs";

const JSON_OK = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
const only = (glob, status, body) => [glob, (route) => (route.request().method() === "OPTIONS" ? route.fallback() : route.fulfill({ status, headers: JSON_OK, body }))];

export default async ({ open, say, picture, seen, sideways, APP, out }) => {
  swapDemo.reset("owes");
  const stamp = (p) => p.getByTestId("founding-stamp");
  for (const size of [[320, 700], [390, 844], [360, 374], [768, 900], [1280, 900]]) {
    const p = await open("/u/demo_you", { size, wide: size[0] > 1000 });
    const there = await seen(stamp(p));
    await stamp(p).scrollIntoViewIfNeeded();
    const b = await stamp(p).boundingBox();
    say(`one line and inside the screen at ${size.join("x")}`, there && b.height < 48 && b.x >= 0 && b.x + b.width <= size[0] && (await sideways(p)) <= 0, JSON.stringify(b));
    await picture(p, `profile-${size[0]}`);
  }
  let p = await open("/u/demo_you");
  await seen(stamp(p));
  const words = await p.getByRole("list", { name: "Badges" }).innerText();
  say("after the challenge win, with its number", /winner[\s\S]*founding artist[\s\S]*No\. 7/i.test(words), words);
  await picture(p.getByRole("list", { name: "Badges" }), "badges");
  const saved = p.waitForEvent("download", { timeout: 12000 }).catch(() => null);
  await p.getByRole("button", { name: "Share my badge" }).click();
  const file = await saved;
  say("its artist can make a flyer of it", Boolean(file), file?.suggestedFilename() ?? "no file");
  if (file) await file.saveAs(`${out}/${APP ? "app" : "site"}-founding-flyer.png`);

  p = await open("/u/demo_listener", { size: [320, 700] });
  say("No. 100 fits too, and only its artist can share it", (await seen(p.getByText("No. 100"))) && (await p.getByRole("button", { name: "Share my badge" }).count()) === 0 && (await sideways(p)) <= 0);
  await stamp(p).scrollIntoViewIfNeeded();
  await picture(p, "profile-no-100");

  const left = (page) => page.getByTestId("founding-left");
  const noSongs = only(/\/rest\/v1\/songs\?.*owner_id=eq/, 200, "[]");
  p = await open("/songs/new", { routes: [noSongs] });
  say("shown to someone with no songs", await seen(left(p)));
  say("with the number and what to do", /93 founding artist badges left\. Add your first song to get yours\./.test(await left(p).innerText()));
  await left(p).scrollIntoViewIfNeeded();
  await picture(p, "songs-new");
  p = await open("/songs/new");
  await seen(p.getByRole("button", { name: "Choose files" }));
  await p.waitForTimeout(800);
  say("not shown to someone with songs", (await left(p).count()) === 0);

  if (APP) return;
  p = await open("/", { signedIn: false });
  say("on the front page for visitors", await seen(left(p)));
  await left(p).scrollIntoViewIfNeeded();
  await picture(p, "landing-phone");
  p = await open("/", { signedIn: false, wide: true });
  await seen(left(p));
  await picture(p, "landing-wide");
  swapDemo.foundingLeft = 0;
  p = await open("/", { signedIn: false });
  await seen(p.getByRole("heading", { level: 1 }));
  await p.waitForTimeout(800);
  say("gone once all 100 are given", (await left(p).count()) === 0);
  p = await open("/", { signedIn: false, routes: [only("**/rest/v1/rpc/founding_left", 500, '{"message":"demo"}')] });
  await seen(p.getByRole("heading", { level: 1 }));
  await p.waitForTimeout(800);
  say("quiet when it can't be read", (await left(p).count()) === 0);
  swapDemo.reset("owes");
};
