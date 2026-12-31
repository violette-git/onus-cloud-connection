// Albums, the press kit, two versions and an artist's numbers, on the built site or app with demo data.
import { ME, P2, uuid } from "../mock-data.mjs";
import { toolsDemo } from "../mock-tools.mjs";

const RATE = 8000;
/** Forty quiet seconds, so a version can play. */
const wav = (() => {
  const n = RATE * 40;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  return b;
})();
const audio = ["**/radio/audio/**", (route) => {
  const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
  const from = m ? Number(m[1]) : 0;
  const to = m && m[2] ? Math.min(Number(m[2]), wav.length - 1) : wav.length - 1;
  return route.fulfill({ status: m ? 206 : 200, headers: { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": String(to - from + 1), ...(m ? { "content-range": `bytes ${from}-${to}/${wav.length}` } : {}) }, body: wav.subarray(from, to + 1) });
}];
const SIZES = [[320, 640], [360, 374], [768, 830], [844, 390]];

export default async ({ open, say, picture, seen, sideways, APP }) => {
  toolsDemo.reset();
  const album = `/playlists/${uuid(1111)}`;
  let p = await open(`/u/${ME.handle}`, { wide: !APP });
  say("the profile has an album shelf", await seen(p.getByRole("link", { name: /Demo album: porch nights/ })));
  say("and ways to the numbers and the press kit", (await seen(p.getByRole("link", { name: "Your numbers" }))) && (await seen(p.getByRole("link", { name: "Press kit" }))));
  await p.getByRole("heading", { name: "Albums" }).scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  await picture(p, "shelf");
  p = await open(`/u/${P2.handle}`);
  await seen(p.getByRole("heading", { level: 1 }));
  await p.waitForTimeout(600);
  say("someone without albums shows no empty shelf", (await p.getByRole("heading", { name: "Albums" }).count()) === 0);
  p = await open(album, { wide: !APP });
  say("an album is called an album", (await seen(p.getByText("Album", { exact: true }))) && (await seen(p.getByText("Demo liner notes", { exact: false }))) && (await seen(p.getByRole("button", { name: "Delete album" }))));
  await picture(p, "album");
  await p.getByRole("button", { name: "Edit", exact: true }).click();
  say("it has a release day and a cover to pick", (await seen(p.getByLabel(/Release day/))) && (await seen(p.getByLabel("Cover"))));
  await picture(p, "album-edit");
  await p.keyboard.press("Escape");
  await p.getByRole("button", { name: "Add your songs" }).first().click();
  say("only your own songs can go on it", await seen(p.getByRole("dialog").getByText("An album holds your own songs", { exact: false })));

  p = await open(`/u/${ME.handle}/press`, { wide: !APP });
  say("the press kit says who, what and how to reach them", (await seen(p.getByText("Demo line: slow funk"))) && (await p.getByRole("link", { name: "demo@example.com" }).getAttribute("href")) === "mailto:demo@example.com" && (await seen(p.getByText("No. 7 of 100"))));
  await picture(p, "press-kit");
  await p.getByRole("button", { name: "Edit" }).click();
  await p.getByLabel(/You in one line/).fill("Demo line: changed.");
  await picture(p, "press-kit-edit");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  say("changes show", await seen(p.getByText("Demo line: changed.")));
  toolsDemo.reset();
  p = await open(`/u/nobody_here/press`, { signedIn: false });
  say("no kit says so", await seen(p.getByText("No press kit here")));
  p = await open(`/u/${P2.handle}/press`, { signedIn: false });
  say("anyone can read one that is up, and only its artist edits it", (await seen(p.getByText("Start here"))) && (await p.getByRole("button", { name: "Edit" }).count()) === 0);

  p = await open("/versions", { wide: !APP });
  say("the list names the artist, never the songs", (await seen(p.getByText(/Two versions by/))) && !/Night Bus Home/.test(await p.locator("main").innerText()));
  await picture(p, "versions");
  p = await open(`/versions/${uuid(6101)}`, { routes: [audio] });
  await seen(p.getByRole("heading", { name: "Which one is better?" }));
  say("no names or covers before a pick", !/Demo song/.test(await p.locator("main").innerText()));
  await picture(p, "version-before");
  const pick = p.getByRole("group", { name: "Your pick" }).getByRole("button", { name: "Version 1" });
  say("a pick waits until both were heard", await pick.isDisabled());
  await p.getByRole("button", { name: "Play Version 1" }).click();
  await p.waitForTimeout(18500);
  await p.getByRole("button", { name: "Play Version 2" }).click();
  // The second file is only looked at once it is asked for, so give it a moment to arrive.
  const place = await p.waitForFunction(() => { const a = document.querySelectorAll("main audio")[1]; return a.currentTime > 13 && a.currentTime < 24 && a.currentTime; }, null, { timeout: 8000 }).then((h) => h.jsonValue(), () => 0);
  say("the other version goes on at the same place", place > 13 && (await p.locator("main audio").nth(0).evaluate((a) => a.paused)), `${place}`);
  await p.waitForTimeout(18500);
  await pick.click();
  await p.getByRole("button", { name: "The voice" }).click();
  await picture(p, "version-pick");
  await p.getByRole("button", { name: "Send my pick" }).click();
  say("then the names and the share show", (await seen(p.getByRole("heading", { name: "Here is what you picked" }))) && (await seen(p.getByText(/%$/).first())) && /Demo song/.test(await p.locator("main").innerText()));
  await p.waitForTimeout(400);
  await picture(p, "version-after");
  p = await open(`/versions/${uuid(6102)}`, { wide: !APP });
  say("the artist sees every pick and why", (await seen(p.getByText("17 picks", { exact: false }))) && (await seen(p.getByText("The voice"))));
  await picture(p, "version-mine");

  p = await open("/stats", { wide: !APP });
  say("a bar for each day", (await seen(p.getByTestId("bars"))) && (await p.getByTestId("bars").locator("li").count()) === 30);
  const text = await p.locator("main").innerText();
  say("small numbers are only a few", /a few plays/.test(text) && !/(^|\s)-1(?=\s|$)/m.test(text), text.match(/.{0,30}-1.{0,30}/)?.[0] ?? "");
  await picture(p, "stats");
  await p.getByRole("button", { name: "90 days" }).click();
  await p.waitForFunction(() => document.querySelectorAll('[data-testid="bars"] li').length === 13).catch(() => undefined);
  say("ninety days are weeks", (await p.getByTestId("bars").locator("li").count()) === 13);
  toolsDemo.noSongs = true;
  p = await open("/stats");
  say("no songs yet: where to start", await seen(p.getByText("Add a song first")));
  toolsDemo.reset();
  for (const path of [album, `/u/${ME.handle}/press`, "/versions", `/versions/${uuid(6101)}`, "/stats"])
    for (const size of SIZES) {
      p = await open(path, { size });
      await p.waitForTimeout(500);
      const over = await sideways(p);
      if (over > 0 || size[0] === 360) say(`${path.replace(/[0-9a-f-]{36}/, "x")} fits ${size.join("x")}`, over <= 0, `${over}px`);
      if (APP && size[0] === 768) await picture(p, `fold-${path.split("/")[1]}`);
    }
};
