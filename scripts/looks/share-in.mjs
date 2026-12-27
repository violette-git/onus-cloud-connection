// A song shared from the Suno app to the installed website: the real service worker catches a real share (the same form
// Chrome sends), and the one box opens with the song. A link and an MP3 on every size of phone, signed out, twice in a
// row, and when nothing caught it. Also counts the presses for one shared song. Then what goes with files in the one
// box: a cover the artist changes, a file that waits for a look, and the two notes about it.
import { ME, STORAGE_KEY, fakeSession, mockRest, uuid } from "../mock-data.mjs";
import { SIZES, linkOf, onus, sid, song } from "./add-songs.mjs";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
const PHONES = SIZES.filter(([, o]) => !o.wide);

export default async ({ open, say, picture, sideways, APP, BASE, workerFetch, out }) => {
  if (APP) return say("the phone app has its own way in", true);
  const seen = (l) => l.first().waitFor({ state: "visible", timeout: 30_000 }).then(() => true, () => false);
  const suno = async (url) => (url.startsWith("https://suno.com/s/") ? new Response(null, { status: 307, headers: { location: `/song/${sid(700 + Number(/(\d+)$/.exec(url)?.[1] ?? 0))}` } }) : null);
  workerFetch.push(suno);
  const shot = (p, name) => p.screenshot({ path: `${out}/site-share-in-${name}.png`, fullPage: true }).catch((e) => say(`picture ${name}`, false, e.message));
  const main = (p) => p.locator("main").first();
  const rows = (p) => p.getByRole("list", { name: "Songs to add" }).locator(":scope > li");
  const add = (p) => p.locator('form button[type="submit"]');
  const label = (p, name) => p.getByRole("group", { name: /^AI label( for all| \(req)/ }).getByRole("radio", { name, exact: true });
  const ready = (p) => p.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (let n = 0; !navigator.serviceWorker.controller && n < 100; n++) await new Promise((go) => setTimeout(go, 100));
    return Boolean(navigator.serviceWorker.controller);
  });
  /** What Chrome does when someone picks ONUS in the phone's share sheet: it opens the address with this form. */
  const share = async (p, { title = "", text = "", url = "", file }) => {
    await Promise.all([
      p.waitForURL((u) => u.pathname !== "/songs/shared" && /\/(songs\/new|auth)/.test(u.pathname)),
      p.evaluate(({ title, text, url, file }) => {
        const f = document.createElement("form");
        Object.assign(f, { method: "post", action: "/songs/shared", enctype: "multipart/form-data" });
        for (const [k, v] of Object.entries({ title, text, url })) f.append(Object.assign(document.createElement("textarea"), { name: k, value: v }));
        const input = Object.assign(document.createElement("input"), { type: "file", name: "files" });
        if (file) {
          const dt = new DataTransfer();
          dt.items.add(new File([Uint8Array.from(atob(file.b64), (c) => c.charCodeAt(0))], file.name, { type: file.type }));
          input.files = dt.files;
        }
        f.append(input);
        document.body.append(f);
        f.submit();
      }, { title, text, url, file: file && { name: file.name, type: file.mimeType, b64: file.buffer.toString("base64") } }),
    ]);
  };

  /* ---------- one link, one press after another ---------- */
  for (const [size, opts] of PHONES) {
    const house = onus();
    let presses = 0;
    const press = async (l) => (await l.click(), presses++);
    const p = await open("/radio", { ...opts, routes: house.routes });
    if (!(await ready(p))) say(`${size}: the service worker is on`, false);
    await share(p, { title: "Demo Porch Lamp", text: "https://suno.com/s/DemoShort41" });
    say(`${size}: the box opens with the song in it, named`, (await seen(rows(p).filter({ hasText: "Demo Porch Lamp" }))) && (await seen(p.getByText("Ready, as a link"))) && (await rows(p).count()) === 1);
    say(`${size}: it fits`, (await sideways(p)) <= 0);
    say(`${size}: no label is picked for anyone, and nothing went up by itself`, (await p.locator('form input[type="radio"]:checked').count()) === 0 && house.log.songs.length === 0);
    await shot(p, `${size}-1-link`);
    if (size === "phone") say("the address is clean, so a reload asks nothing", new URL(p.url()).search === "");
    await press(label(p, "AI+Human"));
    await press(add(p));
    say(`${size}: it is up`, await seen(p.getByRole("heading", { name: "Your song is up" })));
    say(`${size}: with its title, full link and label`, house.log.songs.length === 1 && house.log.songs[0].title === "Demo Porch Lamp" && house.log.songs[0].suno_url === linkOf(741) && house.log.songs[0].ai_level === "ai_core", JSON.stringify(house.log.songs[0]));
    say(`${size}: the last screen offers another`, (await seen(p.getByRole("button", { name: "Add another" }))) && (await sideways(p)) <= 0);
    await shot(p, `${size}-2-up`);
    if (size === "phone") {
      console.log(`PRESSES for one shared song with its name in the share: ${presses} on ONUS (label, Add), after Share and ONUS in the Suno app: ${presses + 2} in all.`);
      say("one shared song takes two presses on ONUS", presses === 2, `${presses} on ONUS, ${presses + 2} with Share and ONUS in Suno`);
      // The next one: ONUS opens anew, and this time the share doesn't say the name.
      await share(p, { title: "Suno", text: `Check out this song ${linkOf(42)}` });
      await seen(rows(p));
      say("without a name it asks for one, and only that", (await p.locator("[data-ask]").count()) === 1 && (await p.locator("[data-ask]").inputValue()) === "");
      say("the song before is still in sight", await seen(p.getByRole("heading", { name: "Added just before" })));
      await p.waitForTimeout(300);
      say("the title box is ready for typing", await p.evaluate(() => document.activeElement?.hasAttribute("data-ask")));
      await shot(p, "phone-3-no-name");
      await p.keyboard.type("Demo Typed Lamp");
      await label(p, "AI").check();
      await add(p).click();
      await seen(p.getByRole("heading", { name: "Your song is up" }));
      say("the second is up, and the first is still listed", (await p.getByRole("link", { name: "Demo Porch Lamp" }).count()) === 1 && (await p.getByRole("link", { name: "Demo Typed Lamp" }).count()) === 1);
      await shot(p, "phone-4-second-up");

      // The box is open already (the phone app does this): it joins, and nothing is lost.
      const drop = (text, title = "") => p.evaluate(async ([t, h]) => {
        const c = await caches.open("onus-shared-v1");
        await c.put(`/__shared/${Date.now()}-demo/about`, new Response(JSON.stringify({ title: h, text: t, files: [] })));
        return !dispatchEvent(new Event("onus:shared", { cancelable: true }));
      }, [text, title]);
      say("an open last screen takes a share too", (await drop(linkOf(43), "Demo Third Lamp")) && (await seen(rows(p).filter({ hasText: "Demo Third Lamp" }))) && (await p.locator('form input[type="radio"]:checked').count()) === 0);
      await drop(linkOf(44));
      await p.waitForFunction(() => document.querySelectorAll("[data-add-list] > li").length === 2);
      say("and an open list only grows", (await rows(p).count()) === 2 && (await p.getByText("Demo Third Lamp").count()) > 0);
      await drop("https://suno.com/@demo.maker", "Demo Maker");
      say("a share with no song in it says what to do, and wipes nothing", (await seen(p.getByText("What you shared has no Suno song link in it."))) && (await rows(p).count()) === 2);
    }
  }

  /* ---------- one MP3 or WAV ---------- */
  for (const [size, opts] of PHONES) {
    const house = onus();
    const p = await open("/radio", { ...opts, routes: house.routes });
    await ready(p);
    await share(p, { title: "Demo Tin Roof.wav", file: song({ title: "Demo tin roof", n: 45, lyrics: "Demo words" }) });
    say(`${size}: a shared song file is read, with nothing to type`, (await seen(p.getByText("Ready", { exact: true }))) && (await rows(p).filter({ hasText: "Demo tin roof" }).count()) === 1 && (await p.locator("[data-ask]").count()) === 0 && (await sideways(p)) <= 0);
    await shot(p, `${size}-5-file`);
    if (size !== "phone") continue;
    await label(p, "AI").check();
    await add(p).click();
    say("the file goes up like a chosen one", (await seen(p.getByRole("heading", { name: "Your song is up" }))) && house.log.files.length === 1 && house.log.songs[0]?.suno_url === linkOf(45) && house.log.lyrics.length === 1, JSON.stringify(house.log.files));
    await share(p, { title: "Demo bare file", text: `https://suno.com/s/DemoShort46`, file: song({ title: "x", tagged: false, name: "audio.wav" }) });
    say("a file without details uses the link and name shared with it", (await seen(p.getByText("Ready", { exact: true }))) && (await rows(p).count()) === 1 && (await rows(p).innerText()).includes("Demo bare file"), await rows(p).allInnerTexts().then((t) => t.join(" / ")));
  }

  /* ---------- signed out, and when nothing caught the share ---------- */
  {
    const house = onus();
    const p = await open("/radio", { signedIn: false, routes: house.routes });
    await ready(p);
    await share(p, { title: "Demo Later", text: linkOf(47), file: song({ title: "Demo ferry", n: 48 }) });
    await p.waitForURL((u) => u.pathname === "/auth");
    const next = new URL(p.url()).searchParams.get("next");
    say("signed out it asks to sign in first", new URL(p.url()).pathname === "/auth" && next === "/songs/new?shared=1", p.url());
    await p.evaluate(([k, s]) => localStorage.setItem(k, s), [STORAGE_KEY, JSON.stringify(fakeSession())]);
    await p.goto(BASE + next);
    say("and the song is still there after", (await seen(rows(p).filter({ hasText: "Demo ferry" }))), await main(p).innerText());

    const res = await p.context().request.post(`${BASE}/songs/shared`, { multipart: { text: linkOf(1) }, maxRedirects: 0 });
    say("a share nothing caught goes to the box, not to an error", res.status() === 303 && res.headers().location === "/songs/new?shared=1&missed=1", `${res.status()} ${res.headers().location}`);
    const q = await open("/songs/shared", { routes: onus().routes });
    say("and the box says how to go on", (await seen(q.getByText("The song didn't come along this time."))) && new URL(q.url()).pathname === "/songs/new");
    await shot(q, "phone-6-missed");
  }

  /* ---------- the cover, a file that waits, and the notes ---------- */
  {
    let cover = "https://onus.social/api/picture/0123456789abcdef0123456789abcdef.jpg";
    const asked = [];
    const songs = ["**/rest/v1/songs*", (route) => {
      const q = route.request();
      const r = mockRest(q.method(), q.url(), q.headers().accept ?? "", fakeSession().user, q.postData());
      if (q.method() !== "GET" || !r.body) return route.fallback();
      const put = (s) => (s?.id === uuid(701) ? { ...s, cover_url: cover } : s);
      const body = JSON.parse(r.body);
      return route.fulfill({ status: r.status, headers: r.headers, body: JSON.stringify(Array.isArray(body) ? body.map(put) : put(body)) });
    }];
    const pic = song({ title: "x", n: 1 }).buffer;
    const png = pic.subarray(pic.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])));
    const pictures = [
      ["https://onus.social/api/picture/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: Buffer.from(png) })],
      ["**/api/picture?**", (route) => (asked.push(new URL(route.request().url()).search), (cover = cover.replace(/.\.jpg$/, "0.jpg")), route.fulfill({ status: 201, headers: CORS, body: JSON.stringify({ url: cover, kept: false }) }))],
      ["**/api/picture/remove**", (route) => (asked.push(new URL(route.request().url()).search), (cover = null), route.fulfill({ status: 200, headers: CORS, body: JSON.stringify({ removed: true }) }))],
    ];
    const held = ["**/rest/v1/radio_tracks*", (route) => {
      const q = route.request();
      if (q.method() !== "GET" || !q.url().includes("song_id=eq.")) return route.fallback();
      return route.fulfill({ status: 200, headers: CORS, body: JSON.stringify([{ id: uuid(7701), song_id: uuid(701), uploader_id: ME.id, status: "hidden", held_reason: "other_name", on_radio: true, explicit: false, duration_ms: 34000, content_type: "audio/mpeg", byte_size: 1000, car_r2_key: null, paid_download_confirmed_at: "2026-12-27T10:00:00Z", stream_license_at: "2026-12-27T10:00:00Z", created_at: "2026-12-27T10:00:00Z" }]) });
    }];
    for (const [size, opts] of [["phone", {}], ["small-phone", { size: [320, 640] }]]) {
      cover = "https://onus.social/api/picture/0123456789abcdef0123456789abcdef.jpg";
      asked.length = 0;
      const p = await open(`/songs/${uuid(701)}#edit`, { ...opts, routes: [songs, ...pictures, held] });
      const box = p.getByRole("dialog");
      await seen(box.getByRole("button", { name: "Change cover" }));
      await picture(box, `${size}-7-cover`);
      say(`${size}: the cover buttons fit`, (await sideways(p)) <= 0 && (await box.evaluate((d) => { const edge = d.getBoundingClientRect().right - 16; return [...d.querySelectorAll('section[aria-label="Cover"] button')].every((b) => b.getBoundingClientRect().right <= edge); })));
      await box.getByTestId("pick-cover").setInputFiles({ name: "demo.png", mimeType: "image/png", buffer: Buffer.from(png) });
      await seen(p.getByText("The new cover is up."));
      await box.getByRole("button", { name: "Take cover off" }).click();
      say(`${size}: the artist can change the cover and take it off`, (await seen(box.getByRole("button", { name: "Add a cover" }))) && asked.length === 2 && /kind=cover&replace=1&song=/.test(asked[0]) && /kind=cover&song=/.test(asked[1]) && !asked[1].includes("moderate"), asked.join(" "));
      await p.keyboard.press("Escape");
      say(`${size}: a file that waits says why, not that it was reported`, (await seen(p.getByText("The file waits for a quick check"))) && (await p.getByText("The file names another Suno account").count()) === 1 && (await p.getByText("Listeners reported this song").count()) === 0);
      await picture(p.locator("#song-file"), `${size}-8-waits`);
    }
    const note = (n, kind) => ({ id: uuid(n), user_id: ME.id, actor_id: null, actor: null, kind, song_id: uuid(701), post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: null, created_at: new Date(Date.now() - n * 1000).toISOString() });
    const notes = ["**/rest/v1/notifications*", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, headers: CORS, body: JSON.stringify([note(1, "file_cleared"), note(2, "file_kept_off")]) }) : route.fallback())];
    const p = await open("/notifications", { routes: [notes] });
    await seen(p.getByText("It's clear and can play now"));
    const text = (await main(p).innerText()).replace(/\s+/g, " ");
    say("both notes read right", /ONUS checked your song file\. It's clear and can play now: Demo song: Porch Light/.test(text) && /ONUS checked your song file and kept it off/.test(text) && !/did something new|Someone/.test(text), text.slice(0, 300));
    await picture(main(p), "phone-9-notes");
  }
  workerFetch.splice(workerFetch.indexOf(suno), 1);
};
