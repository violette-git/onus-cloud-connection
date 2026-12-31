// ONUS tokens: my page with the rate card, the total on a profile, Home, the app's You tab, the admin page, and nothing at all while the switch is off.
const json = (body) => (route) => route.fulfill({ status: 200, headers: { "content-type": "application/json", "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
const OFF = ["tokens_of", "my_tokens", "token_rules", "tokens_for_request"].map((f) => [`**/rest/v1/rpc/${f}*`, json(null)]);
const SIZES = [[320, 640], [390, 844], [360, 374], [474, 524], [344, 882], [656, 728], [752, 835], [844, 390], [1280, 900], [1440, 900]];

export default async ({ open, say, picture, seen, sideways, APP }) => {
  let p = await open("/tokens", { wide: !APP });
  say("my total stands there", (await seen(p.getByTestId("tokens-total"))) && /^\d+$/.test((await p.getByTestId("tokens-total").innerText()).trim()));
  say("the whole rate card", (await p.locator(".tk-row").count()) === 36, await p.locator(".tk-row").count());
  say("done things say so", (await seen(p.getByText("Got it"))) && (await seen(p.getByText("Done for today"))) && (await seen(p.getByText("2 of 5 today"))));
  say("three things to do next", (await p.locator("#next-h + ul li").count()) === 3);
  say("what I earned, added up by day", await seen(p.getByTestId("tokens-lines").getByText("× 3")));
  say("nothing new on a first visit", (await p.getByTestId("tokens-new").count()) === 0);
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("onus:tokens:seen:")) localStorage.setItem(k, "60"); });
  await p.reload();
  say("and what is new since last time", await seen(p.getByTestId("tokens-new")));

  for (const size of SIZES) {
    p = await open("/tokens", { size, wide: size[0] > 1000 });
    await seen(p.getByTestId("tokens-total"));
    await p.waitForTimeout(1400);
    say(`fits ${size.join(" x ")}`, (await sideways(p)) <= 0, await sideways(p));
    if ([320, 390, 360, 752, 1440].includes(size[0])) await picture(p, `page-${size[0]}`);
    if (size[0] === 390 || size[0] === 1440) await p.screenshot({ path: `${process.env.OUT ?? "/tmp"}/tokens-full-${APP ? "app" : "site"}-${size[0]}.png`, fullPage: true });
  }

  p = await open("/u/demo_you", { wide: !APP });
  say("the total is on my profile", await seen(p.getByTestId("profile-tokens")));
  await picture(p, "profile");
  p = await open("/u/demo_creator", { signedIn: false });
  say("and strangers see one on someone's profile", await seen(p.getByTestId("profile-tokens")));

  p = await open(APP ? "/you" : "/", { wide: !APP });
  say(APP ? "the You tab has my total" : "Home has my total", await seen(p.getByTestId("my-tokens")));
  await p.getByTestId("my-tokens").scrollIntoViewIfNeeded();
  await picture(p, APP ? "you" : "home");
  p = await open("/tokens", { signedIn: false, wide: !APP });
  say("a visitor sees the list and the way in", (await seen(p.getByRole("link", { name: "Make an account" }))) && (await p.locator(".tk-row").count()) === 36);
  await p.waitForTimeout(1200);
  await picture(p, "visitor");
  if (!APP) {
    await p.goto(p.url().replace("/tokens", "/help/onus-tokens"));
    say("the guide", await seen(p.getByRole("heading", { name: "Earn ONUS tokens" })));
    p = await open("/admin/users/00000000-0000-4000-8000-000000000001", { wide: true });
    if (await seen(p.locator("#ud-tokens"))) await picture(p.locator("section").filter({ has: p.locator("#ud-tokens") }).last(), "admin");
    say("admin has the lines", await seen(p.getByRole("button", { name: "Take back" })));
  }

  // The switch off: no trace of it
  for (const path of ["/", "/u/demo_you", ...(APP ? ["/you"] : [])]) {
    p = await open(path, { wide: !APP, routes: OFF });
    await p.waitForTimeout(1800);
    say(`switched off, nothing on ${path}`, (await p.getByText(/ONUS tokens?/).count()) === 0);
  }
};
