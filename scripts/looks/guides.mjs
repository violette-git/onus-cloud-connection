// The member guides: Help, its search, and a guide, on the built site or app with demo data.
const PHONES = [[320, 640], [390, 844]];
const FOLDS = [[320, 640], [360, 374], [768, 830], [844, 390]];

export default async ({ open, say, picture, seen, sideways, APP, BASE }) => {
  let p = await open("/help", { wide: !APP, signedIn: false });
  const box = p.getByRole("searchbox", { name: "Search the guides" });
  say("Help opens on the search", await seen(box));
  await p.waitForTimeout(600);
  await picture(p, "help");
  if (!APP) await p.screenshot({ path: `out/site-guides-help-whole.png`, fullPage: true }).catch(() => undefined);
  await p.keyboard.press("/");
  say("the / key goes to the search", await box.evaluate((e) => e === document.activeElement));
  await box.fill("why cant i hear my sogn");
  const first = p.locator("main ol a").first();
  say("a question with a typo finds the guide", /won't play/i.test(await first.innerText()), await first.innerText());
  await picture(p, "search");
  await p.waitForFunction(() => new URLSearchParams(location.search).get("q") !== null);
  await box.press("Enter");
  say("Enter opens the first guide", (await seen(p.getByRole("heading", { level: 1, name: "My song won't play" }))) && p.url().includes("/help/song-wont-play"), p.url());
  await p.goBack();
  say("going back keeps the words", (await seen(first)) && (await box.inputValue()) === "why cant i hear my sogn");
  await box.fill("crew");
  say("words we use are searched too", await seen(p.locator("dt", { hasText: "Crew" })));
  await box.fill("zzzzzz");
  say("nothing found says what to do", await seen(p.getByText("No guide for that yet")));
  await picture(p, "nothing");

  for (const [slug, shot] of [["song-on-the-radio", "guide"], ["song-not-on-the-radio", "fixes"]]) {
    p = await open(`/help/${slug}`, { wide: !APP, signedIn: false });
    await seen(p.getByRole("heading", { level: 1 }));
    await p.waitForTimeout(400);
    await picture(p, shot);
  }
  p = await open("/help/song-not-on-the-radio#fix-the-file-is-off-for-review", { signedIn: false });
  await p.waitForTimeout(1200);
  const y = await p.locator("#fix-the-file-is-off-for-review").evaluate((e) => e.getBoundingClientRect().top);
  say("a link to one problem lands on it", y > 0 && y < 844, Math.round(y));
  p = await open("/help#requests", { signedIn: false });
  say("an older link to a part of Help leads to its guide", await seen(p.getByRole("heading", { level: 1, name: "Ask someone to make you a song" })), p.url());
  p = await open("/help#word-collaborator", { signedIn: false });
  await p.waitForTimeout(1200);
  const w = await p.locator("#word-collaborator").evaluate((e) => e.getBoundingClientRect().top);
  say("a link to a word lands on it", w > 0 && w < 844, Math.round(w));
  p = await open("/help/not-a-guide", { signedIn: false });
  say("an unknown guide says so", await seen(p.getByRole("link", { name: /home|explore/i })));
  if (!APP) {
    p = await open("/auth", { signedIn: false });
    await seen(p.getByRole("button", { name: "Forgot password?" }));
    await picture(p, "signin");
    say("sign in leads to its guide", await seen(p.getByRole("link", { name: "Can't get in?" })));
  }
  for (const size of APP ? FOLDS : PHONES)
    for (const [path, name] of [["/help", "help"], ["/help?q=get+on+the+radio", "found"], ["/help/song-on-the-radio", "guide"]]) {
      p = await open(path, { size, signedIn: false });
      await seen(p.getByRole("heading", { level: 1 }));
      await p.waitForTimeout(400);
      say(`${name} fits ${size.join("x")}`, (await sideways(p)) <= 0);
      await picture(p, `${name}-${size[0]}x${size[1]}`);
      await p.context().close();
    }
};
