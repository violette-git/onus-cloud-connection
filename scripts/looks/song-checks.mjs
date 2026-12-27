// The owners' Song checks page: what waits, letting one play with its name saved, keeping one off, on phone and computer.
import { ADMIN_RPCS } from "../mock-admin.mjs";

export default async ({ open, say, picture, sideways, APP }) => {
  if (APP) return say("the console is on the website", true);
  const demo = JSON.stringify(ADMIN_RPCS.admin_song_checks());
  const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
  for (const wide of [false, true]) {
    const size = wide ? "computer" : "phone";
    const list = JSON.parse(demo);
    const sent = [];
    const routes = [
      ["**/rest/v1/rpc/admin_song_checks", (route) => route.fulfill({ status: 200, headers: CORS, body: JSON.stringify(list) })],
      ["**/rest/v1/rpc/admin_song_check_decide", (route) => {
        if (route.request().method() === "OPTIONS") return route.fulfill({ status: 200, headers: CORS, body: "" });
        const a = route.request().postDataJSON();
        sent.push(a);
        list.waiting = list.waiting.filter((x) => x.id !== a.p_id);
        return route.fulfill({ status: 200, headers: CORS, body: "{}" });
      }],
    ];
    const page = await open("/admin/song-checks", { wide, routes });
    const row = (t) => page.locator("li", { hasText: t });
    await row("Paper Boats").waitFor();
    const text = await page.locator("#admin-main").innerText();
    const words = ["The file says it was made by Demo Somebody Else.", "That name belongs to @demo_tidewater.", "@demo_porchlight added the same Suno song first.", "this is only a note", "This one has no file. Its page stays up."];
    say(`${size}: all five kinds are explained`, words.every((w) => text.includes(w)), words.filter((w) => !text.includes(w)).join(" / "));
    say(`${size}: nothing runs off the side`, (await sideways(page)) <= 0);
    await picture(page, `list-${size}`);
    say(`${size}: a song without a file has no "Keep it off"`, (await row("Dry Season").getByRole("button", { name: "Keep it off" }).count()) === 0);
    await row("Paper Boats").getByRole("button", { name: "Let it play" }).click();
    const box = page.getByRole("dialog");
    await box.getByRole("checkbox").check();
    await picture(page, `let-it-play-${size}`);
    await box.getByRole("button", { name: "Let it play" }).click();
    await row("Paper Boats").waitFor({ state: "detached" });
    say(`${size}: letting it play sends the choice and the name`, sent[0]?.p_action === "clear" && sent[0]?.p_name_theirs === true, JSON.stringify(sent[0]));
    await row("Kitchen Radio").getByRole("button", { name: "Keep it off" }).click();
    await box.getByRole("button", { name: "Keep it off" }).click();
    await row("Kitchen Radio").waitFor({ state: "detached" });
    say(`${size}: keeping one off sends that`, sent[1]?.p_action === "keep_off" && sent[1]?.p_name_theirs === false, JSON.stringify(sent[1]));
  }
};
