// The one box inside the phone app: the way in, the Add button clear of the small player and the tabs, leaving while
// songs go up, Back, and songs shared from the phone's Share menu (the phone's side is written down here).
import { fakeSession, mockRest } from "../mock-data.mjs";
import { onus, song } from "./add-songs.mjs";

const UA = "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36 ONUS-Android";
const LINK = (n) => `https://suno.com/song/0f0e0d0c-0b0a-4908-8706-${String(n).padStart(12, "0")}`;

export default async ({ APP, open, say, picture, seen, sideways }) => {
  if (!APP) return say("only in the phone app", true);
  const box = (p) => p.getByTestId("add-files");
  const rows = (p) => p.getByRole("list", { name: "Songs to add" }).locator(":scope > li");
  const add = (p) => p.locator('form button[type="submit"]');
  // A quiet minute, so a song really plays and the small player is there.
  const sound = song({ title: "Demo quiet", tagged: false, seconds: 60 }).buffer;
  const audio = ["**/radio/audio/**", (route) => {
    const from = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? "")?.[1] ?? 0);
    return route.fulfill({ status: 206, contentType: "audio/wav", headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${sound.length - 1}/${sound.length}` }, body: sound.subarray(from) });
  }];
  // The demo files have no address of their own.
  const files = ["**/rest/v1/radio_tracks*", (route) => {
    const q = route.request();
    if (q.method() !== "GET" || !new URL(q.url()).searchParams.get("select")?.includes("car_r2_key")) return route.fallback();
    const r = mockRest("GET", q.url(), q.headers().accept ?? "", fakeSession().user, null);
    const fill = (x) => x && { ...x, r2_key: x.r2_key ?? `radio/${"1".repeat(32)}.mp3` };
    const body = JSON.parse(r.body);
    return route.fulfill({ status: r.status, headers: r.headers, body: JSON.stringify(Array.isArray(body) ? body.map(fill) : fill(body)) });
  }];
  const three = [1, 2, 3].map((n) => song({ title: `Demo app song ${n}`, n }));

  /* the way in, with a song playing, at every shape */
  for (const [name, size] of [["phone", [390, 844]], ["fold-closed", [323, 792]], ["flip-outside", [360, 374]], ["flip-wide", [474, 524]], ["fold-open", [656, 728]], ["on-its-side", [832, 384]]]) {
    const p = await open("/explore?tab=trending", { size, routes: [...onus().routes, files, audio] });
    await p.locator('.oa-row button[aria-label^="Play "]').first().click();
    const mini = await seen(p.locator(".oa-mini"));
    await p.locator(".oa-tabs a", { hasText: "You" }).click();
    const ways = p.locator("main .oa-lead", { hasText: /add (a )?songs?/i });
    await seen(ways);
    if (name === "phone") say("one way in on You, not two", (await ways.count()) === 1, await ways.allInnerTexts().then((x) => x.join(" / ")));
    await ways.first().click();
    await seen(p.getByRole("button", { name: "Choose files" }));
    await box(p).setInputFiles(three);
    await p.waitForFunction(() => /add 3 songs/i.test(document.querySelector('form button[type="submit"]')?.textContent ?? ""));
    const clear = await p.evaluate(async () => {
      const still = () => new Promise((go) => setTimeout(go, 900)); // the page glides
      const b = document.querySelector('form button[type="submit"]');
      const free = () => { const r = b.getBoundingClientRect(); const foot = document.querySelector(".oa-foot").getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && r.bottom <= foot.top + 1 && r.top >= 0; };
      window.scrollTo(0, document.documentElement.scrollHeight);
      await still();
      b.scrollIntoView({ block: "nearest" });
      await still();
      const scrolled = free();
      window.scrollTo(0, 0);
      await still();
      b.focus();
      await still();
      return { scrolled, focused: free() };
    });
    say(`${name}: the Add button is clear of the small player and the tabs`, mini && clear.scrolled && clear.focused, JSON.stringify({ mini, ...clear }));
    say(`${name}: nothing slides sideways`, (await sideways(p)) <= 0);
    await picture(p, name);
    if (name !== "phone") continue;
    await p.getByRole("button", { name: "Back", exact: true }).click();
    say("Back leads to where the person came from", /\/you$/.test(new URL(p.url()).pathname));
    await p.locator(".oa-tabs a", { hasText: "Listen" }).click();
    await p.getByRole("button", { name: /^Add or make/ }).first().click();
    const sheet = p.getByRole("dialog");
    say("one way in on the plus menu", (await sheet.getByText(/add songs?|song files/i).count()) === 1);
    await picture(p, "plus-menu");
  }

  /* leaving while songs go up */
  {
    const house = onus();
    const slow = house.routes.map(([glob, fn]) => (glob.includes("/radio/song-file") ? [glob, async (r) => (await new Promise((ok) => setTimeout(ok, 1500)), fn(r))] : [glob, fn]));
    const p = await open("/songs/new", { routes: slow });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await box(p).setInputFiles(three);
    await p.waitForFunction(() => /add 3 songs/i.test(document.querySelector('form button[type="submit"]')?.textContent ?? ""));
    await p.getByRole("group", { name: /^AI label for all/ }).getByRole("radio", { name: "Human+AI", exact: true }).check();
    await add(p).click();
    await seen(p.getByText(/of 3 done/));
    await p.locator(".oa-tabs a", { hasText: "Explore" }).click();
    for (let i = 0; i < 40 && house.log.confirms < 3; i++) await p.waitForTimeout(1000);
    say("songs that are going up still arrive after moving to another tab", house.log.songs.length === 3 && house.log.files.length === 3 && house.log.confirms === 3, JSON.stringify([house.log.songs.length, house.log.files.length, house.log.confirms]));
    await p.locator(".oa-tabs a", { hasText: "You" }).click();
    await p.locator("main .oa-lead", { hasText: "Add songs" }).click();
    say("and the box is ready again", await seen(p.getByRole("button", { name: "Choose files" })));
  }

  /* shared from the phone's Share menu */
  const phone = async (page, shares, can = true) => {
    await page.addInitScript(([ua, shares, can]) => {
      Object.defineProperty(navigator, "userAgent", { get: () => ua });
      const w = (window.__phone = { waiting: shares, done: [], heard: null });
      window.androidBridge = { postMessage() {} };
      window.Capacitor = {
        PluginHeaders: can ? [{ name: "OnusShareIn", methods: [...["take", "done"].map((name) => ({ name, rtype: "promise" })), ...["addListener", "removeListener"].map((name) => ({ name, rtype: "callback" }))] }] : [],
        convertFileSrc: (path) => path,
        nativeCallback: async (plugin, method, options, fn) => ((w.heard = method === "addListener" ? fn : null), "1"),
        nativePromise: async (plugin, method, options) => {
          if (plugin !== "OnusShareIn") throw new Error("not here");
          if (method === "take") return w.waiting[0] ?? { id: null };
          w.done.push(options.id);
          w.waiting = w.waiting.filter((x) => x.id !== options.id);
        },
      };
    }, [UA, shares, can]);
    await page.reload();
    return page;
  };
  const wav = song({ title: "Demo shared file", n: 41 });
  const withFile = (house) => [...house.routes, ["**/__phone/song", (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: wav.buffer })], ["**/__phone/gone", (r) => r.fulfill({ status: 404, body: "" })]];
  {
    const house = onus();
    const p = await phone(await open("/songs/new?shared=1", { routes: withFile(house) }), [{ id: "1", text: `Listen to Demo shared one on Suno ${LINK(40)}`, title: "Demo shared one", lost: 0, files: [] }]);
    say("a shared song is in the box with its name", (await seen(rows(p).first())) && /Demo shared one/.test(await rows(p).first().locator("input").first().inputValue().catch(() => rows(p).first().innerText())));
    say("the address is clean again, the phone let go of it, and nothing was added", !p.url().includes("shared") && (await p.evaluate(() => window.__phone.done.join())) === "1" && house.log.songs.length === 0, p.url());
    await picture(p, "shared-link");
    await p.evaluate((x) => { window.__phone.waiting = [x]; window.__phone.heard({}); }, { id: "2", text: "", title: "", lost: 0, files: [{ path: "/__phone/song", name: "whatever.wav", mime: "audio/wav", size: wav.buffer.length }, { path: "/__phone/gone", name: "gone.wav", mime: "audio/wav", size: 5 }] });
    await p.waitForFunction(() => document.querySelectorAll("[data-add-list] > li").length === 2).catch(() => undefined);
    const now = (await rows(p).allInnerTexts()).join(" / ");
    say("a file shared while the box is open joins the list", (await rows(p).count()) === 2 && /Demo shared file/.test(now), `${now} ${await p.evaluate(() => fetch("/__phone/song").then(async (r) => `${r.status} ${(await r.blob()).size}`, String))} of ${wav.buffer.length}`);
    say("one that didn't come over is said", await seen(p.getByText("Your phone didn't hand the file over. Choose it here instead.")));
    await p.locator(".oa-tabs a", { hasText: "Explore" }).click();
    await p.locator("[data-add-list]").waitFor({ state: "detached" });
    await p.evaluate((x) => { window.__phone.waiting = [x]; window.__phone.heard({}); }, { id: "3", text: LINK(42), title: "Demo shared later", lost: 0, files: [] });
    say("a share on another page goes to the box", (await seen(p.getByText("Demo shared later").or(p.locator("input[value='Demo shared later']")))) && new URL(p.url()).pathname === "/songs/new", p.url());
  }
  {
    const p = await phone(await open("/songs/new", { routes: onus().routes }), []);
    say("the box says that Share works, in an app that has it", await seen(p.getByText("In the Suno app you can also press Share on a song and pick ONUS.")));
    const old = await phone(await open("/songs/new", { routes: onus().routes }), [], false);
    await seen(old.getByRole("button", { name: "Choose files" }));
    say("an older app doesn't, and its box works", (await old.getByText(/pick ONUS/).count()) === 0);
    await box(old).setInputFiles(three);
    say("with the same files", await old.waitForFunction(() => /add 3 songs/i.test(document.querySelector('form button[type="submit"]')?.textContent ?? "")).then(() => true, () => false));
    await old.goto(new URL("/help", old.url()).href);
    say("and Help tells it to paste the link", (await seen(old.getByText(/choose Copy link, and paste it in the box/))) && (await old.getByText(/pick ONUS/).count()) === 0);
    const out = await phone(await open("/songs/new?shared=1", { signedIn: false, routes: onus().routes }), [{ id: "9", text: LINK(43), title: "Demo waits", lost: 0, files: [] }]);
    await out.waitForURL(/\/auth/).catch(() => undefined);
    say("signed out: sign in first, back to the box after, and the song still waits on the phone", new URL(out.url()).searchParams.get("next") === "/songs/new?shared=1" && (await out.evaluate(() => window.__phone.waiting.length)) === 1, out.url());
  }
};
