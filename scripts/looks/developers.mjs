// The public API's docs page, its try-it box, the keys, the Settings switch and the admin page, with demo data.
import { readFileSync } from "node:fs";
const spec = JSON.parse(readFileSync("src/publicApi/openapi.json", "utf8"));
const sample = (path) => spec.paths[path].get.responses["200"].content["application/json"].example;

export default async ({ open, say, picture, seen, sideways, APP, workerFetch }) => {
  const asked = [];
  workerFetch.push(async (url, init) => {
    if (!url.endsWith("/rpc/public_api")) return null;
    const b = JSON.parse(init.body);
    asked.push(b);
    if (b.p_key !== "onus_demo_key") return Response.json({ status: 401, body: { error: { code: "bad_key", message: "This key is not right.", docs: "https://onus.social/developers#errors" } } });
    return Response.json({ status: 200, body: sample("/songs"), limit: 1000, remaining: 987, reset: 1798416000 });
  });
  let p = await open("/developers", { wide: !APP });
  say("the docs open", await seen(p.getByRole("heading", { level: 1, name: "The ONUS API" })));
  await p.waitForTimeout(600);
  await picture(p, "top");
  const songs = p.locator("#list-songs");
  await songs.scrollIntoViewIfNeeded();
  await songs.getByLabel("q", { exact: true }).fill("night bus");
  await songs.getByLabel("ai_label", { exact: true }).selectOption("AI+Human");
  const code = songs.getByLabel("Find songs in cURL", { exact: true });
  say("the code follows what is typed, the plus sign written right", /songs\?q=night%20bus&ai_label=AI%2BHuman"/.test(await code.innerText()), await code.innerText());
  await songs.getByRole("button", { name: "Try it" }).click();
  say("no key: it says what to do", await seen(songs.getByRole("alert")));
  await songs.getByLabel("Your key").fill("onus_wrong");
  await songs.getByRole("button", { name: "Try it" }).click();
  say("a wrong key gets the error, as a caller would", await seen(songs.getByText("bad_key")));
  await songs.getByLabel("Your key").fill("onus_demo_key");
  await songs.getByRole("button", { name: "Try it" }).click();
  say("a good key gets a live answer and what is left", await seen(songs.getByText(/987 of 1000 calls left today/)));
  const last = asked.at(-1);
  say("the call reached the database with its filters", last?.p_route === "songs" && last?.p_params?.q === "night bus" && last?.p_params?.ai_label === "AI+Human", JSON.stringify(last?.p_params));
  say("the real key is never in the code to copy", !(await code.innerText()).includes("onus_demo_key"));
  await picture(p, "try-it");
  await p.getByRole("tab", { name: "Python" }).first().click();
  say("one language for the whole page", (await p.getByRole("tab", { name: "Python", selected: true }).count()) === 10, await p.getByRole("tab", { name: "Python", selected: true }).count());
  await p.evaluate(() => scrollTo(0, 0));
  await p.getByRole("searchbox", { name: "Search the docs" }).fill("how many calls");
  say("the search finds the limits", await seen(p.locator('a[href="#limits"]').filter({ hasText: "Calls a day" })));
  await picture(p, "search");
  await p.getByRole("searchbox", { name: "Search the docs" }).press("Enter");
  await p.waitForTimeout(500);
  say("Enter goes there", await p.locator("#limits").evaluate((e) => Math.abs(e.getBoundingClientRect().top) < 300));
  await picture(p, "limits");
  await p.goto(p.url().split("#")[0] + "#keys");
  await p.waitForTimeout(800);
  await picture(p.locator("#keys"), "keys");
  const file = await p.evaluate(() => fetch("/developers/openapi.json").then((r) => r.json()).then((d) => d.openapi));
  say("the OpenAPI file is there", file === "3.1.0", file);
  if (!APP) {
    p = await open("/settings", { wide: true });
    const card = p.getByRole("switch", { name: "Let other apps look up my songs" });
    // It is off and grey until the answer is in, so look for the settled state.
    say("Settings has the switch, on", await seen(p.getByRole("switch", { name: "Let other apps look up my songs", checked: true, disabled: false })));
    await card.scrollIntoViewIfNeeded();
    await picture(p, "settings");
    p = await open("/admin/api", { wide: true });
    await p.waitForTimeout(1200);
    await picture(p, "admin");
    say("the admin page draws", await seen(p.getByRole("heading", { level: 1 })), await p.getByRole("heading", { level: 1 }).first().innerText());
  }
  for (const size of [[320, 640], [390, 844], [768, 830], [844, 390]]) {
    p = await open("/developers", { size, signedIn: false });
    await seen(p.getByRole("heading", { level: 1 }));
    await p.waitForTimeout(400);
    say(`docs fit ${size.join("x")}`, (await sideways(p)) <= 0, await sideways(p));
    await picture(p, `docs-${size[0]}`);
    if (size[0] === 390) {
      await p.locator("#list-songs").scrollIntoViewIfNeeded();
      await p.evaluate(() => document.getElementById("list-songs").scrollIntoView());
      await p.waitForTimeout(300);
      await picture(p, "docs-390-call");
    }
    await p.context().close();
  }
};
