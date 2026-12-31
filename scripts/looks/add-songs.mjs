// The one box for adding songs (/songs/new): tagged files, a ZIP, pasted links, what needs the person, the rights
// questions, the name question, files paused, and the list to finish afterwards, on every size of screen. Also counts
// the presses for ten tagged files. Then files from other tools: the one question, what it fills in from last time, a
// song that differs, and links to other sites. The files are tiny made-up WAVs with the tags Suno writes.
import { deflateSync } from "node:zlib";
import { cleanJpeg } from "../../src/pictures/jpeg.ts";
import { ME, uuid } from "../mock-data.mjs";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
export const TITLES = ["Cloakroom ticket", "Salt lamp", "Porch light", "Paper route", "Tin roof", "Second kettle", "Ferry timetable", "Loose change", "Allotment", "A long goodbye to the last bus out of town"].map((t) => `Demo ${t.toLowerCase()}`);
const INKS = [[255, 90, 168], [124, 200, 255], [215, 255, 63], [255, 138, 61], [201, 167, 255]];
export const sid = (n) => `0f0e0d0c-0b0a-4908-8706-${String(n).padStart(12, "0")}`;
export const linkOf = (n) => `https://suno.com/song/${sid(n)}`;

/* ---------- made-up files ---------- */
const le = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
const be = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const frame = (name, ...body) => { const b = Buffer.concat(body.map((x) => Buffer.from(x))); return Buffer.concat([Buffer.from(name), be(b.length), Buffer.alloc(2), b]); };
function png([r, g, b], n) {
  const side = 48;
  const rows = Buffer.concat(Array.from({ length: side }, (_, y) => Buffer.from([0, ...Array.from({ length: side }, (_, x) => ((x + y * (n % 3)) % 16 < 7 ? [r, g, b] : [21, 20, 15])).flat()])));
  const crcOf = (buf) => { let c = ~0; for (const x of buf) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const part = (name, body) => { const x = Buffer.concat([Buffer.from(name), body]); return Buffer.concat([be(body.length), x, be(crcOf(x))]); };
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), part("IHDR", Buffer.concat([be(side), be(side), Buffer.from([8, 2, 0, 0, 0])])), part("IDAT", deflateSync(rows)), part("IEND", Buffer.alloc(0))]);
}
export function song({ title, n, artist = "demo.maker", lyrics, seconds = 34, name, tagged = true }) {
  const rate = 8000;
  const frames = Buffer.concat([
    frame("TIT2", [3], title), frame("WOAS", n ? linkOf(n) : "https://example.com"), frame("TPE1", [3], artist),
    ...(lyrics ? [frame("USLT", [3], "eng", [0], lyrics)] : []),
    frame("APIC", [0], "image/png", [0, 3], "Cover", [0], png(INKS[(n ?? 0) % 5], n ?? 0)),
  ]);
  const size = frames.length;
  const id3 = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127]), frames]);
  const chunk = (id, body) => Buffer.concat([Buffer.from(id), le(body.length), body, Buffer.alloc(body.length % 2)]);
  const fmt = Buffer.from([1, 0, 1, 0, ...le(rate), ...le(rate), 1, 0, 8, 0]);
  const body = Buffer.concat([Buffer.from("WAVE"), chunk("fmt ", fmt), chunk("data", Buffer.alloc(rate * seconds, 128)), ...(tagged ? [chunk("id3 ", id3)] : [])]);
  return { name: name ?? `${title}.wav`, mimeType: "audio/wav", buffer: Buffer.concat([Buffer.from("RIFF"), le(body.length), body]) };
}
function zipOf(files) {
  const parts = [], list = [];
  let at = 0;
  for (const f of files) {
    const n = Buffer.from(f.name);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(n.length, 26);
    parts.push(h, n, f.buffer);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt32LE(f.buffer.length, 20);
    c.writeUInt32LE(f.buffer.length, 24);
    c.writeUInt16LE(n.length, 28);
    c.writeUInt32LE(at, 42);
    list.push(c, n);
    at += 30 + n.length + f.buffer.length;
  }
  const dir = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(dir.length, 12);
  end.writeUInt32LE(at, 16);
  return { name: "Demo songs.zip", mimeType: "application/zip", buffer: Buffer.concat([...parts, dir, end]) };
}
const ten = () => TITLES.map((title, i) => song({ title, n: i + 1 }));

/** A made-up ONUS behind the page: remembers what was sent and answers as the real one would. */
export function onus({ standing = true, left = 20, names = ["demo.maker"], songs = [], held = {}, flag = true, noConfirm = false, past = true, fresh = false, confirmName = "ok", lyricsFail = false } = {}) {
  const log = { songs: [], files: [], covers: [], lyrics: [], genres: [], standing: [], names: [], confirms: 0, rights: [] };
  const mine = [
    ...(fresh ? [] : [{ id: uuid(701), title: "Demo song: Porch Light", suno_song_id: sid(501), genres: ["Soul"], made_with: "suno", ai_level: "ai_core" }]),
    ...(past ? [{ id: uuid(706), title: "Demo song: Treblo Tidewater", suno_song_id: null, genres: ["Ambient"], made_with: "treblo", ai_level: "ai_core" }] : []),
    ...songs,
  ].map((s, i) => ({ cover_url: null, cover_checked_at: null, owner_id: ME.id, created_at: new Date(Date.now() - (i + 1) * 3600_000).toISOString(), ...s }));
  const tracks = [{ song_id: uuid(701), status: "active" }];
  const rights = { id: uuid(3300), user_id: ME.id, plan: "pro", pro_group: "none", made_and_paid: true, stream_license: true, declared_at: "2026-12-21T12:00:00Z", revoked_at: null };
  let on = standing;
  let n = 0;
  const say = (route, body, status = 200) => route.fulfill({ status, headers: CORS, body: JSON.stringify(body) });
  const one = (glob, fn) => [glob, (route) => (route.request().method() === "OPTIONS" ? route.fallback() : fn(route, route.request()))];
  const routes = [
    one("**/rest/v1/songs*", (route, q) => {
      const url = new URL(q.url());
      if (q.method() === "POST") {
        const s = JSON.parse(q.postData());
        const id = uuid(8000 + ++n);
        log.songs.push(s);
        mine.unshift({ cover_url: null, cover_checked_at: null, created_at: new Date().toISOString(), ...s, id, suno_song_id: s.suno_url?.slice(-36) ?? null });
        return say(route, { id }, 201);
      }
      if (q.method() === "PATCH") {
        const id = url.searchParams.get("id")?.slice(3);
        const c = JSON.parse(q.postData());
        if (c.genres) log.genres.push([id, c.genres]);
        Object.assign(mine.find((s) => s.id === id) ?? {}, c);
        return route.fulfill({ status: 204, headers: CORS, body: "" });
      }
      if (url.searchParams.get("owner_id") === `eq.${ME.id}` && url.searchParams.get("select")?.includes("genres") && !url.searchParams.get("select").includes("owner:")) return say(route, mine);
      return route.fallback();
    }),
    one("**/rest/v1/radio_tracks*", (route, q) => (new URL(q.url()).searchParams.get("select") === "song_id,status" ? say(route, tracks) : route.fallback())),
    one("**/rest/v1/song_lyrics*", (route, q) => {
      if (q.method() !== "POST") return route.fallback();
      if (lyricsFail) return say(route, { message: "demo" }, 500);
      log.lyrics.push(JSON.parse(q.postData()));
      return say(route, [], 201);
    }),
    one("**/rest/v1/standing_rights*", (route) => say(route, on ? [rights] : [])),
    one("**/rest/v1/feature_flags*", (route) => say(route, [{ key: "song_files", enabled: flag }])),
    one("**/rest/v1/rpc/radio_is_admin*", (route) => say(route, false)),
    one("**/rest/v1/rpc/song_file_allowance*", (route) => say(route, left)),
    one("**/rest/v1/rpc/my_suno_names*", (route) => (names ? say(route, names) : say(route, { code: "PGRST202", message: "Could not find the function" }, 404))),
    one("**/rest/v1/rpc/confirm_suno_name*", (route, q) => (log.names.push(JSON.parse(q.postData()).p_name), say(route, confirmName))),
    one("**/rest/v1/rpc/set_standing_rights*", (route, q) => (log.standing.push(JSON.parse(q.postData())), (on = true), say(route, rights))),
    one("**/rest/v1/rpc/song_file_confirm*", (route, q) => (noConfirm ? say(route, { message: "demo" }, 500) : (log.confirms++, log.rights.push(JSON.parse(q.postData())), say(route, {})))),
    one("**/radio/song-file?**", (route, q) => {
      const p = new URL(q.url()).searchParams;
      const s = mine.find((x) => x.id === p.get("song"));
      if (left <= 0) return say(route, { error: "You can add up to 20 song files a day." }, 409);
      left--;
      log.files.push({ song: s?.title, radio: p.get("radio"), explicit: p.get("explicit"), bytes: Number(p.get("split")), total: q.postDataBuffer()?.length ?? 0 });
      tracks.push({ song_id: p.get("song"), status: "active" });
      return say(route, { duration_ms: 34000, car_copy: true, track: { id: uuid(9000 + log.files.length) }, held: held[s?.title] ?? null }, 201);
    }),
    one("**/api/picture?**", (route, q) => {
      const p = new URL(q.url()).searchParams;
      log.covers.push({ kind: p.get("kind"), song: p.get("song"), jpeg: cleanJpeg(q.postDataBuffer()) });
      return say(route, { url: `https://onus.social/api/picture/${"a".repeat(32)}.jpg` }, 201);
    }),
  ];
  return { routes, log, mine };
}

export const SIZES = [["phone", {}], ["small-phone", { size: [320, 640] }], ["flip", { size: [360, 374] }], ["fold", { size: [768, 830] }], ["wide", { wide: true }]];
const SCREEN = { fullPage: true };

export default async ({ open, say, picture, seen: soon, sideways, workerFetch, out, APP }) => {
  // Making the smaller copies takes a while on a busy machine.
  const seen = (l) => l.first().waitFor({ state: "visible", timeout: 45_000 }).then(() => true, () => false);

  const suno = async (url) => (url.startsWith("https://suno.com/s/") ? new Response(null, { status: 307, headers: { location: url.includes("Nobody") ? "/" : `/song/${sid(700 + Number(/(\d+)$/.exec(url)?.[1] ?? 0))}` } }) : null);
  workerFetch.push(suno);
  const shot = (p, name) => p.screenshot({ path: `${out}/site-add-songs-${name}.png`, ...SCREEN }).catch((e) => say(`picture ${name}`, false, e.message));
  const main = (p) => p.locator("main").first();
  const files = (p) => p.getByTestId("add-files");
  const rows = (p) => p.getByRole("list", { name: "Songs to add" }).locator(":scope > li");
  const row = (p, text) => rows(p).filter({ hasText: text });
  const add = (p) => p.locator('form button[type="submit"]');
  const label = (p, name) => p.getByRole("group", { name: /^AI label( for all| \(req)/ }).getByRole("radio", { name, exact: true });
  const made = (p) => p.locator("[data-made-with]");
  const read = (p, n) => p.waitForFunction((k) => document.querySelectorAll("[data-add-list] > li").length === k && !/being read/.test(document.body.innerText), Math.min(n, 12)).then(() => true, () => false);
  const paste = (p, text, where = "textarea") =>
    p.evaluate(([t, w]) => {
      const dt = new DataTransfer();
      dt.setData("text/plain", t);
      const el = w ? document.querySelector(w) : document.body;
      el.focus?.();
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    }, [text, where]);

  /* ---------- ten tagged files, rights already answered ---------- */
  for (const [size, opts] of SIZES) {
    const house = onus();
    let presses = 0;
    const press = async (l) => (await l.click(), presses++);
    const p = await open(size === "phone" || size === "wide" ? `/u/${ME.handle}` : "/songs/new", { ...opts, routes: house.routes });
    if (size === "phone" || (APP && size === "wide")) await press(p.getByRole("link", { name: "Add songs", exact: true }).first());
    if (size === "wide" && !APP) {
      const head = p.locator("header").getByRole("link", { name: "Add songs" });
      say("wide: Add songs is in the header", await seen(head));
      say("wide: and the header still fits", (await sideways(p)) <= 0 && (await p.evaluate(() => { const r = document.querySelector("header .container-onus").getBoundingClientRect(); const last = [...document.querySelectorAll("header .container-onus a, header .container-onus button")].filter((x) => x.offsetWidth).map((x) => x.getBoundingClientRect()); return last.every((x) => x.right <= r.right + 1 && x.height <= 50) && Math.max(...last.map((x) => x.right)) <= innerWidth; })));
      await picture(p.locator("header").first(), "wide-0-header");
      await p.evaluate(() => (document.documentElement.dataset.text = "large"));
      await p.waitForTimeout(200);
      say("wide: the header fits with Larger text too", (await sideways(p)) <= 0 && (await p.evaluate(() => [...document.querySelectorAll("header .container-onus a, header .container-onus button")].filter((x) => x.offsetWidth).every((x) => x.getBoundingClientRect().right <= innerWidth - 20))) && (await head.boundingBox())?.width >= 44);
      await picture(p.locator("header").first(), "wide-0-header-large");
      await p.evaluate(() => delete document.documentElement.dataset.text);
      await press(head);
    }
    const choose = p.getByRole("button", { name: "Choose files" });
    await seen(choose);
    await p.waitForFunction(() => ![...document.querySelectorAll("button")].find((b) => /Choose files/.test(b.textContent))?.disabled);
    await shot(p, `${size}-1-empty`);
    say(`${size}: the empty box fits`, (await sideways(p)) <= 0);
    const [picker] = await Promise.all([p.waitForEvent("filechooser"), press(choose)]);
    await picker.setFiles(ten());
    presses += 2; // select all, then Open
    say(`${size}: ten files are read`, await read(p, 10));
    say(`${size}: nothing needs typing`, (await p.locator("[data-ask]").count()) === 0 && /10 ready/.test(await main(p).innerText()));
    say(`${size}: no label is picked for anyone`, (await p.locator('form input[type="radio"]:checked').count()) === 0);
    say(`${size}: the button says how many`, (await add(p).innerText()).toLowerCase() === "add 10 songs");
    say(`${size}: ten files fit`, (await sideways(p)) <= 0);
    await shot(p, `${size}-2-ten-files`);
    if (size === "phone") {
      await add(p).click();
      say("without a label it asks, and goes to the question", (await seen(p.getByText("Pick the AI label that fits these songs."))) && (await p.waitForFunction(() => document.activeElement?.getAttribute("type") === "radio", undefined, { timeout: 3000 }).then(() => true, () => false)) && house.log.songs.length === 0);
      say("buttons and rows are thumb sized", await p.evaluate(() => [...document.querySelectorAll("main form label:has(input), main form button, [data-add-list] button")].filter((x) => x.offsetHeight).every((x) => x.offsetHeight >= 44 || x.getAttribute("role") === "switch")));
    }
    await press(label(p, "Human+AI"));
    await press(add(p));
    say(`${size}: all ten are up`, await seen(p.getByRole("heading", { name: "10 songs are up" })));
    say(`${size}: the done screen fits`, (await sideways(p)) <= 0);
    await p.waitForTimeout(300);
    await shot(p, `${size}-3-done`);
    if (size !== "phone") continue;
    console.log(`PRESSES for ten tagged files with rights already answered: ${presses} on ONUS, and 40 in Suno to download them (4 each): ${presses + 40} in all. It was about 180.`);
    say("ten songs take six presses on ONUS (46 with the downloads)", presses === 6, `${presses} on ONUS, ${presses + 40} with 40 in Suno`);
    const { log } = house;
    say("each song has its title, link and label", TITLES.every((t, i) => log.songs.some((s) => s.title === t && s.suno_url === linkOf(i + 1) && s.ai_level === "ai_production" && s.made_with === "suno")), JSON.stringify(log.songs[0]));
    say("each file went with its smaller copy, on the radio, and was confirmed", log.files.length === 10 && log.files.every((f) => f.radio === "1" && f.explicit === "0" && f.total > f.bytes) && log.confirms === 10, JSON.stringify(log.files[0]));
    say("each cover went up square, 360 by 360", log.covers.length === 10 && log.covers.every((c) => c.kind === "cover" && c.jpeg?.width === 360 && c.jpeg?.height === 360) && new Set(log.covers.map((c) => c.song)).size === 10);
    say("focus is on the good news", await p.evaluate(() => document.activeElement?.tagName === "H1"));

    // Finish these: genres right there.
    const chips = p.getByRole("group", { name: /^Genres for/ });
    const first = await chips.getAttribute("aria-label");
    await chips.getByRole("button", { name: "Folk", exact: true }).click();
    await p.getByRole("button", { name: "Next song" }).click();
    await p.waitForTimeout(200);
    say("a genre is saved at once and the next song opens", log.genres.length === 1 && log.genres[0][1][0] === "Folk" && (await chips.getAttribute("aria-label")) !== first, JSON.stringify(log.genres));
    await chips.getByRole("button", { name: "Soul", exact: true }).click();
    await p.locator("section").filter({ has: p.getByRole("heading", { name: "Finish these" }) }).screenshot({ path: `${out}/site-add-songs-phone-4-finish.png` });
    await p.getByRole("button", { name: "Same for the other 8" }).click();
    await p.waitForTimeout(400);
    say("one press gives the rest the same genre", log.genres.length === 10 && log.genres.slice(2).every(([, g]) => g[0] === "Soul"));
    await p.getByRole("button", { name: "Add more songs" }).click();
    say("then the box is empty again, and nothing is left to finish", (await seen(p.getByRole("button", { name: "Choose files" }))) && (await p.getByText("no genre yet").count()) === 0);
    await files(p).setInputFiles(ten().slice(0, 2));
    await read(p, 2);
    say("a file that is already on ONUS says so", (await p.getByText("Already on ONUS, with its file.").count()) === 2 && (await add(p).isDisabled()));
  }

  /* ---------- a mixed pile ---------- */
  const lyrics = "[Verse]\nDemo line about a porch\n[Chorus]\nDemo line about a lamp";
  const pile = () => [
    song({ title: "Demo cloakroom ticket", n: 1, lyrics }),
    song({ title: "Demo no tags inside", tagged: false }),
    song({ title: "Demo cloakroom ticket", n: 1, name: "Demo cloakroom ticket (1).wav", seconds: 35 }),
    song({ title: "Demo song: Porch Light", n: 501 }),
    song({ title: "Demo song: Treblo Tidewater", tagged: false }),
    song({ title: "Demo doorbell", n: 12, seconds: 9 }),
    song({ title: "Demo somebody else", n: 13, artist: "another.demo" }),
    song({ title: "Demo salt lamp", n: 2 }),
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("demo") },
  ];
  for (const [size, opts] of SIZES) {
    const house = onus();
    const p = await open("/songs/new", { ...opts, routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(pile());
    await read(p, 8);
    await made(p).getByRole("radio", { name: "Suno", exact: true }).check();
    await p.waitForTimeout(200);
    const text = await rows(p).allInnerTexts();
    say(`${size}: what needs the person is on top`, text.slice(0, 4).every((t) => /Suno link|another tool|seconds|That isn't the Suno name/i.test(t)) && /Ready/.test(text[4]), text.map((t) => t.split("\n")[1]).join(" / "));
    say(`${size}: the mixed pile fits`, (await sideways(p)) <= 0);
    await shot(p, `${size}-5-mixed`);
    if (size !== "phone") continue;
    say("the same song twice keeps one and says so", /The same song as "Demo cloakroom ticket" above/.test(text.join()));
    say("a file that isn't a song is mentioned", await seen(p.getByText("1 file wasn't a song and stayed out.")));
    const needy = row(p, "Demo no tags inside");
    await needy.getByLabel("Suno link").click();
    await p.keyboard.type(linkOf(30));
    say("it stays put while its link is typed, then says ready", /Demo no tags inside/.test(await rows(p).first().innerText()) && (await seen(needy.getByText("Ready", { exact: true }))));
    await row(p, "Demo doorbell").getByRole("button", { name: "Add it without the file" }).click();
    await row(p, "Demo somebody else").getByRole("button", { name: "Add it anyway" }).click();
    await row(p, "Demo salt lamp").getByRole("button").first().click();
    const own = row(p, "Demo salt lamp");
    await own.getByRole("checkbox", { name: "Play it on ONUS Radio" }).uncheck();
    await own.getByRole("checkbox", { name: "Explicit lyrics" }).check();
    await own.getByRole("radio", { name: "Human", exact: true }).check();
    await own.screenshot({ path: `${out}/site-add-songs-phone-6-details.png` });
    await label(p, "AI").check();
    say("the lyrics switch counts the files and is on", await p.getByRole("switch", { name: "Add the lyrics found in 1 file" }).getAttribute("aria-checked") === "true");
    await add(p).click();
    await seen(p.getByRole("heading", { name: "5 songs are up" }));
    const { log } = house;
    const by = (t) => log.songs.find((s) => s.title === t);
    say("each went up as chosen", by("Demo salt lamp")?.ai_level === "no_ai" && by("Demo cloakroom ticket")?.ai_level === "ai_generated" && by("Demo no tags inside")?.suno_url === linkOf(30) && log.files.length === 4 && log.files.find((f) => f.song === "Demo salt lamp")?.radio === "0" && log.files.find((f) => f.song === "Demo salt lamp")?.explicit === "1", JSON.stringify(log.files));
    say("the lyrics went up, and nothing was said about the hosts", log.lyrics.length === 1 && log.lyrics[0].lyrics === lyrics && !JSON.stringify(log).includes("hosts_may"), JSON.stringify(log.lyrics));
    say("what is left says why", await seen(p.getByText("still in your list")));
    await shot(p, "phone-7-mixed-done");
  }

  /* ---------- rights, the first time ---------- */
  for (const [size, opts] of SIZES) {
    const house = onus({ standing: false });
    const p = await open("/songs/new", { ...opts, routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(ten().slice(0, 3));
    await read(p, 3);
    await seen(p.getByRole("group", { name: "Which Suno plan did you download these files on?" }));
    say(`${size}: nothing is ticked or picked`, (await p.locator("form input:checked").count()) === 0);
    await shot(p, `${size}-8-rights`);
    say(`${size}: the rights questions fit`, (await sideways(p)) <= 0);
    if (size !== "phone") continue;
    await add(p).click();
    say("every missing answer is named", (await p.locator('form [role="alert"]').count()) === 5 && house.log.songs.length === 0, await p.locator('form [role="alert"]').allInnerTexts().then((x) => x.join(" / ")));
    await p.getByRole("radio", { name: "Free", exact: true }).check();
    say("a free plan is told the songs can go up as links", (await seen(p.getByText("The songs still go on your page as links"))) && (await p.locator('form input[type="checkbox"]').count()) === 0);
    await shot(p, "phone-9-free-plan");
    await p.getByRole("radio", { name: "Pro", exact: true }).check();
    await label(p, "AI+Human").check();
    await p.getByRole("checkbox", { name: /^I made these songs/ }).check();
    await p.getByRole("checkbox", { name: /^I own these recordings/ }).check();
    await p.getByRole("radio", { name: "None", exact: true }).check();
    await p.getByRole("checkbox", { name: "Use these answers for every file I add from now on" }).check();
    await add(p).click();
    await seen(p.getByRole("heading", { name: "3 songs are up" }));
    say("the answers are kept for next time only when ticked", house.log.standing.length === 1 && house.log.standing[0].p_plan === "pro" && house.log.standing[0].p_made_and_paid === true && house.log.confirms === 3, JSON.stringify(house.log.standing));
    await p.getByRole("button", { name: "Add more songs" }).click();
    await files(p).setInputFiles([song({ title: "Demo next time", n: 40 })]);
    await read(p, 1);
    say("next time it is one line", (await seen(p.getByText("Rights: covered by your answers"))) && (await p.getByText("Which Suno plan").count()) === 0);
  }

  /* ---------- links ---------- */
  const list = `1. Demo salt lamp ${linkOf(60)}\nhttps://suno.com/s/DemoShort61\nsuno.com/s/DemoShort62, https://suno.com/s/DemoNobody99\n${linkOf(501)}`;
  for (const [size, opts] of SIZES) {
    const house = onus();
    const p = await open("/songs/new", { ...opts, routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await p.waitForFunction(() => !document.querySelector("textarea")?.disabled);
    await paste(p, list);
    say(`${size}: every link gets a row`, await p.waitForFunction(() => document.querySelectorAll("[data-add-list] > li").length === 5 && /Suno doesn't know that link/.test(document.body.innerText) && /Already on your page/.test(document.body.innerText)).then(() => true, () => false));
    await shot(p, `${size}-10-links`);
    say(`${size}: the links fit`, (await sideways(p)) <= 0);
    if (size !== "phone") continue;
    say("a name in the pasted line is kept", (await p.getByText("Demo salt lamp").count()) > 0);
    say("the first missing title is ready for typing", await p.evaluate(() => document.activeElement?.hasAttribute("data-ask")));
    say("no rights questions for links", (await p.getByText("Which Suno plan").count()) === 0 && (await p.getByText("Rights:").count()) === 0);
    await p.keyboard.type("Demo typed one");
    await p.keyboard.press("Enter");
    await p.keyboard.type("Demo typed two");
    say("Enter goes to the next title", (await p.locator("[data-ask]").nth(1).inputValue()) === "Demo typed two");
    await p.waitForTimeout(700); // it is kept a moment after the last letter
    await p.reload();
    say("a reload keeps the links and the titles", (await p.waitForFunction(() => document.querySelectorAll("[data-add-list] > li").length >= 4).then(() => true, () => false)) && (await p.getByText("Demo typed two").count()) > 0);
    await label(p, "AI").check();
    await add(p).click();
    await seen(p.getByRole("heading", { name: "3 songs are up" }));
    say("links become songs without a file", house.log.songs.length === 3 && house.log.files.length === 0 && house.log.songs.some((s) => s.title === "Demo typed one" && s.suno_url === linkOf(761)), JSON.stringify(house.log.songs.map((s) => [s.title, s.suno_url])));
  }
  {
    const p = await open("/songs/new", { routes: onus().routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await p.waitForFunction(() => !document.querySelector("textarea")?.disabled);
    await p.locator("textarea").fill("no link in here");
    await p.keyboard.press("Enter");
    say("text with no link says what to do", await seen(p.getByText("There's no song link in that.")));
    await paste(p, linkOf(77), null);
    say("a paste anywhere on the page works", (await p.waitForFunction(() => document.querySelectorAll("[data-add-list] > li").length === 1).then(() => true, () => false)));
  }

  /* ---------- a ZIP, a drop, and a big pile ---------- */
  {
    const house = onus();
    const p = await open("/songs/new", { wide: true, routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles([zipOf([...ten().slice(0, 4), { name: "cover.jpg", buffer: Buffer.from("demo") }])]);
    say("a ZIP opens into its songs", (await read(p, 4)) && /4 ready/.test(await main(p).innerText()));
    await p.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const dt = new DataTransfer();
      dt.items.add(new File([bytes], "Demo tin roof.wav", { type: "audio/wav" }));
      for (const type of ["dragover", "drop"]) document.body.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, ten()[4].buffer.toString("base64"));
    say("a file dropped anywhere joins the list", await read(p, 5));
    const many = Array.from({ length: 150 }, (_, i) => song({ title: `Demo pile ${i + 1}`, n: 1000 + i, seconds: 31 }));
    const t = Date.now();
    await files(p).setInputFiles(many);
    await p.waitForFunction(() => /155 ready/.test(document.body.innerText), null, { timeout: 60_000 }).catch(() => undefined);
    say("a hundred and fifty more are read and shown a few at a time", (await rows(p).count()) === 12 && /155 songs/i.test(await main(p).innerText()), `${Date.now() - t} ms`);
    say("the daily limit is said before anything goes", await seen(p.getByText(/20 files can go today\. The other 135 wait here for tomorrow\./)));
  }

  /* ---------- whose files are these ---------- */
  {
    let house = onus({ names: [] });
    let p = await open("/songs/new", { routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(ten().slice(0, 3));
    await read(p, 3);
    say("it asks once whose name that is", await seen(p.getByText("These files say they were made by demo.maker on Suno. Is that you?")));
    await shot(p, "phone-11-name");
    await label(p, "AI").check();
    await add(p).click();
    say("adding first goes back to the question", (await soon(p.getByText("Answer this first"))) && house.log.songs.length === 0);
    await p.getByRole("button", { name: "Yes, that's me" }).click();
    await p.getByText("Is that you?").waitFor({ state: "detached" });
    say("yes is saved, and they are ready", house.log.names[0] === "demo.maker" && /3 ready/.test(await main(p).innerText()));
    p = await open("/songs/new", { routes: onus({ names: [] }).routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(ten().slice(0, 2));
    await read(p, 2);
    await p.getByRole("button", { name: "No", exact: true }).click();
    say("no keeps them in the list, marked, and out of the sending", (await p.getByRole("button", { name: "Add it anyway" }).count()) === 2 && (await add(p).isDisabled()));
    await shot(p, "phone-12-not-me");
    p = await open("/songs/new", { routes: onus({ names: null }).routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(ten().slice(0, 2));
    await read(p, 2);
    say("nothing is asked while names aren't switched on", (await p.getByText("Is that you?").count()) === 0 && /2 ready/.test(await main(p).innerText()));
  }

  /* ---------- waiting, held, not confirmed ---------- */
  {
    let house = onus({ left: 2, held: { "Demo salt lamp": "other_name" } });
    let p = await open("/songs/new", { routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(ten().slice(0, 4));
    await read(p, 4);
    await label(p, "AI").check();
    await add(p).click();
    await seen(p.getByRole("heading", { name: "4 songs are up" }));
    say("all four songs are up, two files wait and one is looked at first", house.log.songs.length === 4 && house.log.files.length === 2 && (await p.getByText("Its file waits for tomorrow").count()) === 2 && (await p.getByText("ONUS takes a look before it plays").count()) === 1);
    await shot(p, "phone-13-waits");
    await p.getByRole("button", { name: "Add more songs" }).click();
    say("the waiting files stay in the list for tomorrow", (await p.getByText("Its file waits for tomorrow.").count()) === 2);
    house = onus({ noConfirm: true });
    p = await open("/songs/new", { routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(ten().slice(0, 1));
    await read(p, 1);
    await label(p, "AI").check();
    await add(p).click();
    await seen(p.getByRole("heading", { name: "Your song is up" }));
    say("an answer that didn't save is said, and the radio isn't promised", (await seen(p.getByText("your rights answers didn't save"))) && (await p.getByText("in line for the radio").count()) === 0);
  }

  /* ---------- files paused, and songs left without a genre ---------- */
  {
    const house = onus({ flag: false, songs: [{ id: uuid(710), title: "Demo song with no genre", suno_song_id: sid(710), genres: [], made_with: "suno", ai_level: "ai_core" }] });
    const p = await open("/songs/new", { routes: house.routes });
    say("songs with no genre are offered at the top", await seen(p.getByText('"Demo song with no genre" has no genre yet')));
    say("files paused says so", await seen(p.getByText("Song files are paused for now.")));
    await shot(p, "phone-14-paused");
    await files(p).setInputFiles(ten().slice(0, 2));
    await read(p, 2);
    say("and asks nothing about rights", (await p.getByText("Which Suno plan").count()) === 0 && (await p.getByText("Rights:").count()) === 0);
    await label(p, "AI").check();
    await add(p).click();
    await seen(p.getByRole("heading", { name: "2 songs are up" }));
    say("the songs still go up, as links", house.log.songs.length === 2 && house.log.files.length === 0 && house.log.covers.length === 2);
  }

  /* ---------- files from other tools ---------- */
  const tube = "https://www.youtube.com/watch?v=abcdefghijk";
  const bare = (title) => song({ title, tagged: false });
  const thumbs = (p) => p.evaluate(() => [...document.querySelectorAll("[data-made-with] label:has(input[type=radio]), [data-made-with] button, [data-add-list] button, [data-add-list] select, main form label:has(input), main form button")].filter((x) => x.offsetHeight && x.getAttribute("role") !== "switch" && x.offsetHeight < 44 && innerWidth < 860).map((x) => x.textContent));
  for (const [size, opts] of [...SIZES, ["small-fold", { size: [653, 720] }]]) {
    const house = onus({ past: false, fresh: true });
    const p = await open("/songs/new", { ...opts, routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles(["Demo first kettle", "Demo tall ladder", "Demo by hand"].map(bare));
    await read(p, 3);
    say(`${size}: one question for all of them, and nothing is picked`, (await seen(p.getByRole("group", { name: "What did you make these with?" }))) && (await made(p).locator("input:checked").count()) === 0 && (await made(p).getByRole("radio").count()) === 6);
    say(`${size}: the question fits`, (await sideways(p)) <= 0);
    await shot(p, `${size}-16-other-question`);
    if (size === "phone") {
      await add(p).click();
      say("adding first goes to the question, and nothing goes up", (await seen(p.getByText("Pick what you made them with."))) && (await p.evaluate(() => Boolean(document.activeElement?.closest("[data-made-with]")))) && house.log.songs.length === 0);
    }
    await made(p).getByRole("radio", { name: "Another tool" }).check();
    say(`${size}: nothing to fill in from yet`, (await seen(p.getByRole("heading", { name: "For all of these" }))) && (await p.getByText("Filled in from your last song").count()) === 0);
    await made(p).getByRole("button", { name: "Folk", exact: true }).click();
    await made(p).getByLabel(/^Credits/).fill("Demo words by me");
    const ladder = row(p, "Demo tall ladder");
    await ladder.getByRole("button").first().click();
    await ladder.getByLabel("Made with").selectOption({ label: "Eleven Music" });
    say(`${size}: one song can differ, and says it stays off the radio`, await seen(ladder.getByText("Won't play on ONUS Radio.")));
    say(`${size}: its own details fit`, (await sideways(p)) <= 0);
    await shot(p, `${size}-17-other-one-song`);
    await ladder.getByRole("button").first().click();
    const hand = row(p, "Demo by hand");
    await hand.getByRole("button").first().click();
    await hand.getByLabel("Made with").selectOption({ label: "Made by people" });
    await hand.getByLabel(/^Song link/).fill(tube);
    await hand.getByRole("button").first().click();
    say(`${size}: no rights box is ticked and no plan is picked`, (await p.locator("form input:checked").count()) === 0 && (await p.getByText("Which Suno plan").count()) === 0 && (await p.getByText("Use these answers for every file").count()) === 0);
    if (size === "phone") {
      await add(p).click();
      say("every missing answer is named", (await p.locator('form [role="alert"]').count()) === 6 && house.log.songs.length === 0, await p.locator('form [role="alert"]').allInnerTexts().then((x) => x.join(" / ")));
      await p.getByRole("radio", { name: "Free or another plan" }).check();
      say("a plan that can't be shared leaves that file behind and says so", (await seen(p.getByText("without their files"))) && (await p.getByRole("checkbox", { name: /^I made these songs with Eleven Music/ }).count()) === 0);
    }
    await p.getByRole("radio", { name: "Creator", exact: true }).check();
    await p.getByRole("checkbox", { name: /^I made these songs with Eleven Music/ }).check();
    await p.getByRole("checkbox", { name: /^I made these songs, and/ }).check();
    await p.getByRole("checkbox", { name: /^I own these recordings/ }).check();
    await p.getByRole("radio", { name: "None", exact: true }).check();
    await label(p, "AI+Human").check();
    const small = await thumbs(p);
    say(`${size}: everything to press is thumb sized`, small.length === 0, small.join(" / "));
    say(`${size}: the answers fit`, (await sideways(p)) <= 0);
    await shot(p, `${size}-18-other-filled`);
    await add(p).click();
    say(`${size}: all three are up, and nothing says Suno`, (await seen(p.getByRole("heading", { name: "3 songs are up" }))) && !/suno/i.test(await main(p).innerText()));
    await p.waitForTimeout(300);
    await shot(p, `${size}-19-other-done`);
    if (size !== "phone") continue;
    const { log } = house;
    const by = (t) => log.songs.find((s) => s.title === t) ?? {};
    const [kettle, tall, own] = ["Demo first kettle", "Demo tall ladder", "Demo by hand"].map(by);
    say("each has its tool, plan and label", kettle.made_with === "other" && kettle.ai_level === "ai_core" && tall.made_with === "eleven_music" && tall.made_plan === "creator" && tall.ai_level === "ai_core" && own.made_with === "other" && own.ai_level === "no_ai" && own.source_url === tube, JSON.stringify(log.songs));
    say("the shared details went with all three", log.songs.length === 3 && log.songs.every((s) => s.genres?.[0] === "Folk" && s.credits === "Demo words by me" && !s.suno_url));
    say("the files went up with their own answers, and Eleven Music stays off the radio", log.files.length === 3 && log.files.every((f) => f.radio === (f.song === "Demo tall ladder" ? "0" : "1")) && log.rights.length === 3 && log.rights.every((r) => r.p_license === true && r.p_pro === "none") && log.rights.filter((r) => r.p_plan === "creator").length === 1 && log.rights.filter((r) => r.p_plan === null).length === 2, JSON.stringify([log.files, log.rights]));
    say("a song that has its genre isn't asked for one", (await p.getByRole("heading", { name: /^Finish/ }).count()) === 0);
  }
  /* Somebody who did this before: the tool and the details are there, one file finds its song, and a link finds its file. */
  for (const [size, opts] of SIZES) {
    const house = onus({
      past: false,
      songs: [
        { id: uuid(711), title: "Demo song from before", suno_song_id: null, genres: ["Folk", "Soul"], style: "demo strings, slow", credits: "Demo words by me", made_with: "other", ai_level: "ai_core", source_url: null },
        { id: uuid(712), title: "Demo tin shed", suno_song_id: null, genres: ["Rock"], made_with: "other", ai_level: "ai_core", source_url: null },
      ],
    });
    const p = await open("/songs/new", { ...opts, routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await files(p).setInputFiles([bare("Demo tin shed"), bare("Demo new lamp")]);
    await read(p, 2);
    say(`${size}: the last tool is picked and its details are filled in, and it says so`, (await made(p).getByRole("radio", { name: "Another tool" }).isChecked()) && (await seen(p.getByText("Filled in from your last song."))) && /Folk, Soul[\s\S]*demo strings, slow[\s\S]*Demo words by me/.test(await made(p).locator("[data-filled]").innerText()) && (await made(p).getByLabel(/^Credits/).count()) === 0);
    say(`${size}: but no label, rights or plan`, (await p.locator("form input:checked").count()) === 0);
    say(`${size}: a file finds its song by the title`, await seen(p.getByText('Goes with "Demo tin shed" on your page.')));
    say(`${size}: the filled in list fits`, (await sideways(p)) <= 0);
    await shot(p, `${size}-20-other-again`);
    if (size !== "phone") continue;
    await paste(p, tube);
    say("one link goes with the one file that has none", (await seen(p.getByText('The link went with "Demo new lamp".'))) && (await rows(p).count()) === 2);
    await made(p).getByRole("button", { name: "Change" }).click();
    say("Change opens what was filled in", (await made(p).getByRole("button", { name: "Soul", exact: true }).getAttribute("aria-pressed")) === "true" && (await made(p).getByLabel(/^Credits/).inputValue()) === "Demo words by me");
    await made(p).getByRole("button", { name: "Clear" }).click();
    say("Clear empties what was filled in", (await made(p).getByRole("button", { pressed: true }).count()) === 0 && (await made(p).getByLabel(/^Credits/).inputValue()) === "" && (await p.getByText("Filled in from your last song").count()) === 0);
    await made(p).getByRole("button", { name: "Jazz", exact: true }).click();
    await made(p).getByRole("radio", { name: "Treblo" }).check();
    say("another tool never changes what was typed", (await made(p).getByRole("button", { name: "Jazz", exact: true }).getAttribute("aria-pressed")) === "true");
    say("a link that doesn't fit the tool is said on the song", await seen(row(p, "Demo new lamp").getByText("A song made with Treblo takes a link like").first()));
    await made(p).getByRole("radio", { name: "Another tool" }).check();
    await label(p, "Human+AI").check();
    await p.getByRole("checkbox", { name: /^I made these songs, and/ }).check();
    await p.getByRole("checkbox", { name: /^I own these recordings/ }).check();
    await p.getByRole("radio", { name: "None", exact: true }).check();
    await add(p).click();
    await seen(p.getByRole("heading", { name: "2 songs are up" }));
    say("one new song and two files went up", house.log.songs.length === 1 && house.log.songs[0].source_url === tube && house.log.songs[0].genres[0] === "Jazz" && house.log.files.length === 2 && house.log.files.some((f) => f.song === "Demo tin shed"), JSON.stringify([house.log.songs, house.log.files]));
  }
  {
    const house = onus({ past: false });
    const p = await open("/songs/new", { routes: house.routes });
    await seen(p.getByRole("button", { name: "Choose files" }));
    await p.waitForFunction(() => !document.querySelector("textarea")?.disabled);
    await paste(p, `Demo far away - https://www.udio.com/songs/demo\nhttps://treblo.com/song/demo`);
    say("links to other tools' sites become songs, and the site says the tool", (await p.waitForFunction(() => document.querySelectorAll("[data-add-list] > li").length === 2).then(() => true, () => false)) && (await made(p).getByRole("radio").count()) === 0 && (await p.getByText("Rights:").count()) === 0);
    await p.locator("[data-ask]").first().fill("Demo near by");
    await label(p, "AI").check();
    await shot(p, "phone-21-other-links");
    await add(p).click();
    await seen(p.getByRole("heading", { name: "2 songs are up" }));
    say("they go up as links", house.log.files.length === 0 && ["udio", "treblo"].every((t) => house.log.songs.some((s) => s.made_with === t && s.source_url?.includes(t))) && !/suno/i.test(await main(p).innerText()), JSON.stringify(house.log.songs));
  }

  /* ---------- the same answers on the song page and the radio page, and lyrics that don't save ---------- */
  {
    const noFile = ["**/rest/v1/radio_tracks*", (route) => (route.request().method() === "GET" ? route.fulfill({ status: 200, headers: CORS, body: "[]" }) : route.fallback())];
    let p = await open(`/songs/${uuid(701)}`, { routes: [...onus().routes, noFile] });
    const card = p.locator("#song-file");
    await seen(card.getByText("Rights: covered by your answers"));
    say("the song page doesn't ask again", (await card.getByText("Rights: covered by your answers").count()) === 1 && (await card.getByText("Which paid Suno plan").count()) === 0);
    await picture(card, "phone-15-song-page");
    p = await open("/songs/new?tool=treblo", { routes: onus({ lyricsFail: true }).routes });
    await p.getByLabel(/^Title/).fill("Demo kept words");
    await p.getByLabel("Lyrics", { exact: true }).fill("Demo words that must not be lost");
    await p.locator('input[type="radio"][value="ai_core"]').check();
    await p.getByRole("button", { name: "Add song" }).click();
    say("lyrics that didn't save are said and kept", (await seen(p.getByText("its lyrics didn't save"))) && (await p.evaluate(() => Object.entries(localStorage).some(([k, v]) => /lyrics:/.test(k) && v.includes("must not be lost")))));
  }
  workerFetch.splice(workerFetch.indexOf(suno), 1);
};
