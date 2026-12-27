// Profile picture and banner: choosing a photo, fitting it, saving, removing, refusals, on every size of screen.
import { cleanJpeg } from "../../src/pictures/jpeg.ts";
import { fullMe, ME, P2, profiles } from "../mock-data.mjs";

const TALL = "scripts/fixtures/photo-tall-turned.jpg"; // stored on its side with a made-up place inside, as phones do
const WIDE = "scripts/fixtures/photo-wide.jpg";
const LOGO = "scripts/fixtures/logo-see-through.png";
const CORS = { "access-control-allow-origin": "*", "content-type": "application/json" };

export default async ({ open, say, picture, seen, sideways, APP, out }) => {
  const them = profiles.find((p) => p.id === P2.id);
  const sent = [];
  const files = new Map();
  let refuse = null;
  let n = 0;
  const field = (kind) => (kind === "avatar" ? "avatar_url" : "banner_url");
  const routes = [
    ["**/api/picture**", async (route) => {
      const q = route.request();
      const url = new URL(q.url());
      const file = url.pathname.match(/\/api\/picture\/([0-9a-f]{32})\.jpg$/);
      if (file) return files.has(file[1]) ? route.fulfill({ status: 200, contentType: "image/jpeg", body: files.get(file[1]) }) : route.fulfill({ status: 404, body: "" });
      const kind = url.searchParams.get("kind");
      const body = q.postDataBuffer();
      sent.push({ path: url.pathname, kind, user: url.searchParams.get("user"), body, auth: q.headers().authorization ?? "" });
      if (refuse) {
        const error = refuse;
        refuse = null;
        return route.fulfill({ status: 409, headers: CORS, body: JSON.stringify({ error }) });
      }
      const who = url.searchParams.get("user") === P2.id ? them : fullMe;
      if (url.pathname.endsWith("/remove")) {
        who[field(kind)] = null;
        return route.fulfill({ status: 200, headers: CORS, body: '{"removed":true}' });
      }
      const key = (++n).toString(16).padStart(32, "0");
      files.set(key, Buffer.from(cleanJpeg(body)?.bytes ?? []));
      who[field(kind)] = `https://onus.social/api/picture/${key}.jpg`;
      return route.fulfill({ status: 201, headers: CORS, body: JSON.stringify({ url: who[field(kind)] }) });
    }],
  ];
  const reset = () => {
    for (const p of [fullMe, them]) p.avatar_url = p.banner_url = null;
    sent.length = 0;
  };
  const go = (path, opts = {}) => open(path, { routes, ...opts });
  const mine = `/u/${ME.handle}`;
  const box = (p) => p.getByRole("dialog");
  const stage = (p) => p.getByTestId("crop-stage");
  /** Presses the button as a person does, and answers the phone's own photo picker. */
  const choose = async (p, button, photo) => {
    const [picker] = await Promise.all([p.waitForEvent("filechooser"), button.click()]);
    await picker.setFiles(photo);
  };
  const ready = async (p) => {
    await stage(p).waitFor();
    await p.waitForTimeout(450); // the dialog has settled
  };
  const save = async (p) => {
    await box(p).getByRole("button", { name: "Save", exact: true }).click();
    await box(p).waitFor({ state: "detached" });
  };
  /** Colors of a sent picture at spots given as parts of its width and height. */
  const colors = (p, body, spots) =>
    p.evaluate(async ([b64, at]) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${b64}`;
      await img.decode();
      const c = Object.assign(document.createElement("canvas"), { width: img.naturalWidth, height: img.naturalHeight });
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0);
      return { size: [c.width, c.height], at: at.map(([u, v]) => [...x.getImageData(Math.round(u * (c.width - 1)), Math.round(v * (c.height - 1)), 1, 1).data].slice(0, 3)) };
    }, [body.toString("base64"), spots]);

  // First picture and banner, on a phone.
  reset();
  let p = await go(mine);
  const addPic = p.getByRole("button", { name: "Add your picture" });
  say("your own page offers to add a picture and a banner", (await seen(addPic)) && (await seen(p.getByRole("button", { name: "Add a banner" }))));
  await picture(p, "phone-1-before");
  await choose(p, addPic, TALL);
  await ready(p);
  await picture(p, "phone-2-fit-picture");
  await save(p);
  let got = sent.at(-1);
  let look = await colors(p, got.body, [[0.5, 0.02], [0.5, 0.98], [0.02, 0.5]]);
  say("a picture is 512 by 512", String(look.size) === "512,512", look.size.join("x"));
  say("a photo stored on its side comes out upright", look.at[0][2] > look.at[0][1] && look.at[1][0] < 90, JSON.stringify(look.at));
  say("no place or camera name is sent", !got.body.includes("DemoCam") && !got.body.includes("Exif"), `${Math.round(got.body.length / 1024)} KB`);
  say("sent with the sign-in", got.auth.startsWith("Bearer "));
  say("screen readers hear it is up, and nothing covers the page", (await p.getByRole("status").filter({ hasText: "Your new picture is up." }).count()) === 1);
  const src = (l) => l.locator("img").first().getAttribute("src");
  const button = p.getByRole("button", { name: "Change your picture" });
  say("the page shows it at once", (await seen(button)) && (await src(button)) === fullMe.avatar_url);

  await choose(p, p.getByRole("button", { name: "Add a banner" }), WIDE);
  await ready(p);
  await picture(p, "phone-3-fit-banner");
  await save(p);
  got = sent.at(-1);
  look = await colors(p, got.body, [[0.5, 0.5]]);
  say("a banner is 1800 by 600", got.kind === "banner" && String(look.size) === "1800,600", `${look.size.join("x")}, ${Math.round(got.body.length / 1024)} KB`);
  await seen(p.getByRole("button", { name: "Change banner" }));
  await p.waitForTimeout(400);
  await picture(p, "phone-4-after");

  // Moving and zooming, by finger, bar and keys.
  await p.getByRole("button", { name: "Change your picture" }).click();
  await seen(box(p).getByText("Remove picture"));
  await p.waitForTimeout(350);
  await picture(p, "phone-5-change-or-remove");
  await choose(p, box(p).getByRole("button", { name: "Choose a photo" }), TALL);
  await ready(p);
  const spot = () => stage(p).locator("img").evaluate((i) => ({ w: parseFloat(i.style.width), x: parseFloat(i.style.left), y: parseFloat(i.style.top) }));
  const b = await stage(p).boundingBox();
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, ...pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x: b.x + x * b.width, y: b.y + y * b.height, id })) });
  const s0 = await spot();
  await touch("touchStart", [0.5, 0.5]);
  for (let i = 1; i <= 5; i++) await touch("touchMove", [0.5, 0.5 - i * 0.04]);
  await touch("touchEnd");
  const s1 = await spot();
  say("one finger moves the photo with it", s1.y < s0.y - 10 && s1.w === s0.w, JSON.stringify([s0, s1]));
  await touch("touchStart", [0.4, 0.5]);
  await touch("touchStart", [0.4, 0.5], [0.6, 0.5]);
  for (let i = 1; i <= 5; i++) await touch("touchMove", [0.4 - i * 0.04, 0.5], [0.6 + i * 0.04, 0.5]);
  await touch("touchEnd");
  const s2 = await spot();
  say("two fingers zoom", s2.w > s1.w * 2, JSON.stringify(s2));
  await stage(p).focus();
  await p.keyboard.press("ArrowRight");
  const s3 = await spot();
  await p.keyboard.press("-");
  const s4 = await spot();
  say("the keys move and zoom", s3.x < s2.x && s4.w < s3.w);
  for (let i = 0; i < 60; i++) await p.keyboard.press(i % 2 ? "ArrowLeft" : "ArrowUp");
  const s5 = await spot();
  say("the frame never shows a gap", s5.x <= 0.01 && s5.y <= 0.01 && s5.x + s5.w >= 99.99);
  await box(p).getByRole("slider", { name: "Zoom" }).fill("0");
  say("the bar zooms all the way out", Math.abs((await spot()).w - 100) < 0.1);

  // Refusals keep the photo, and other files are turned away in words.
  refuse = "You can change your pictures 20 times a day. Try again tomorrow.";
  await box(p).getByRole("button", { name: "Save", exact: true }).click();
  say("a refusal shows the reason and keeps the photo", (await seen(box(p).getByText("20 times a day"))) && (await stage(p).isVisible()));
  await picture(p, "phone-6-refused");
  await p.getByTestId("pick-avatar").setInputFiles({ name: "IMG_1.HEIC", mimeType: "image/heic", buffer: Buffer.from("not something this browser reads") });
  say("a photo this browser can't open says what to do", await seen(box(p).getByText(/can't open HEIC photos/)));
  await p.getByTestId("pick-avatar").setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
  say("a file that isn't a photo says so", await seen(box(p).getByText("That file isn't a photo.")));
  await p.getByTestId("pick-avatar").setInputFiles(LOGO);
  await seen(box(p).getByText(/may look blurry/));
  await p.waitForTimeout(200);
  await picture(p, "phone-7-small-logo");
  await save(p);
  look = await colors(p, sent.at(-1).body, [[0.01, 0.01]]);
  say("see-through parts turn ONUS dark, and a small photo is warned about", look.at[0].every((v) => v < 40), String(look.at[0]));
  await p.getByRole("button", { name: "Change your picture" }).click();
  await box(p).getByRole("button", { name: "Remove picture" }).click();
  say("a picture can be removed", (await seen(p.getByRole("button", { name: "Add your picture" }))) && sent.at(-1).path === "/api/picture/remove" && fullMe.avatar_url === null);

  // Settings.
  p = await go("/settings");
  await seen(p.getByRole("heading", { name: "Look and links" }));
  say("Settings has no link boxes", (await p.getByLabel(/image link/i).count()) === 0);
  const bio = p.getByLabel(/^Bio/);
  await bio.fill("Half-written words");
  await choose(p, p.getByRole("button", { name: "Add a picture" }), TALL);
  await ready(p);
  await save(p);
  await seen(p.getByRole("button", { name: "Change picture" }));
  say("saving a picture keeps what you were typing", (await bio.inputValue()) === "Half-written words");
  await p.waitForTimeout(300);
  await picture(p.locator("form section").first(), "settings-profile");
  await picture(p.locator("form section").nth(1), "settings-look");
  const asked = [];
  p.on("request", (q) => { if (q.method() === "PATCH" && q.url().includes("/profiles")) asked.push(q.postData()); });
  await p.getByRole("button", { name: "Save changes" }).click();
  await p.waitForTimeout(600);
  say("Save changes leaves the pictures alone", asked.length === 1 && !/avatar_url|banner_url/.test(asked[0]), asked[0]);

  // Every size of screen: nothing cut off, nothing sideways.
  const sizes = [["small phone", 320, 640], ["flip cover", 360, 374], ["fold open", 768, 900], ["phone on its side", 844, 390], ["computer", 1280, 900]];
  if (APP) sizes.push(["fold half open", 768, 900, "?fold=half-horizontal"], ["fold like a book", 900, 768, "?fold=half-vertical"], ["flip half open", 412, 960, "?fold=half-horizontal"]);
  for (const [name, w, h, extra = ""] of sizes) {
    const file = name.replace(/ /g, "-");
    fullMe.avatar_url = null;
    p = await go(mine + extra, { size: [w, h], wide: w >= 1280 });
    await seen(p.getByRole("button", { name: "Add your picture" }));
    say(`${name}: no sideways scroll`, (await sideways(p)) <= 0);
    if (!extra) await picture(p, `at-${file}-page`);
    for (const [kind, id, photo] of [["avatar", "pick-avatar", TALL], ["banner", "pick-banner", WIDE]]) {
      await p.getByTestId(id).setInputFiles(photo);
      await ready(p);
      await picture(p, `at-${file}-${kind}`);
      const cut = await box(p).evaluate((d) => {
        const r = d.getBoundingClientRect();
        const s = d.querySelector('[data-testid="crop-stage"]').getBoundingClientRect();
        const btn = [...d.querySelectorAll("button")].find((x) => x.textContent.trim() === "Save").getBoundingClientRect();
        return { inside: r.top >= -0.5 && r.left >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, scrolls: d.scrollHeight - d.clientHeight, wide: d.scrollWidth - d.clientWidth, stage: [Math.round(s.width), Math.round(s.height)], save: Math.round(btn.bottom - r.bottom), tall: Math.round(btn.height) };
      });
      say(`${name}: the ${kind} screen fits with Save in reach`, cut.inside && cut.scrolls <= 1 && cut.wide <= 0 && cut.save <= 0 && cut.tall >= 43 && cut.stage[1] >= 60, JSON.stringify(cut));
      await p.keyboard.press("Escape");
      await box(p).waitFor({ state: "detached" });
    }
  }

  // Someone else's page: nothing to change, and a report that names the picture.
  them.avatar_url = fullMe.avatar_url = null;
  p = await go(mine, { size: [390, 844] });
  await seen(p.getByRole("button", { name: "Add your picture" }));
  await p.getByTestId("pick-avatar").setInputFiles(TALL);
  await ready(p);
  await save(p);
  them.avatar_url = fullMe.avatar_url;
  them.banner_url = fullMe.banner_url;
  let report = null;
  p = await go(`/u/${P2.handle}`);
  await p.route("**/rest/v1/reports*", (route) => { report = JSON.parse(route.request().postData() ?? "null"); return route.fulfill({ status: 201, headers: CORS, body: "" }); });
  const flag = p.getByRole("button", { name: "Report", exact: true });
  await seen(flag);
  say("other people's pages have no buttons to change them", (await p.getByRole("button", { name: /Change|Add a banner|Add your picture/ }).count()) === 0);
  await flag.click();
  await box(p).getByRole("button", { name: "Their picture" }).click();
  await p.waitForTimeout(300);
  await picture(p, "phone-8-report");
  await box(p).getByRole("button", { name: "Send report" }).click();
  say("a bad picture can be reported in two presses", (await seen(p.getByText("Thanks for the report"))) && report?.reason === "Their picture" && report?.target_type === "profile", JSON.stringify(report));

  // A moderator takes it off.
  if (!APP) {
    const item = { kind: "profile", target_id: P2.id, report_count: 2, reasons: ["Their picture"], first_at: new Date().toISOString(), last_at: new Date().toISOString(), preview: P2.display_name, author_id: P2.id, author_handle: P2.handle, hidden: false, status: "open", target_type: "profile" };
    p = await go("/admin/moderation", { wide: true });
    await p.route("**/rest/v1/rpc/admin_mod_queue", (route) => route.fulfill({ status: 200, headers: CORS, body: JSON.stringify(them.avatar_url ? [item] : []) }));
    await p.reload();
    const off = p.getByRole("button", { name: "Remove picture" });
    say("a moderator sees the reported picture", await seen(off));
    await picture(p, "moderation");
    await off.click();
    await box(p).locator("textarea").fill("Demo note");
    await box(p).getByRole("button", { name: "Remove it" }).click();
    await box(p).waitFor({ state: "detached" });
    say("and can remove it with a note", sent.at(-1).user === P2.id && sent.at(-1).kind === "avatar" && String(sent.at(-1).body) === "Demo note" && them.avatar_url === null);
  }

  p = await go("/privacy", { signedIn: false });
  const line = p.getByText(/The profile picture and banner you add/);
  say("the privacy page says what is kept", await seen(line));
  await picture(p.locator("section").filter({ has: line }).last(), "privacy");
  reset();
  void out;
};
