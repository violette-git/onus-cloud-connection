// The ONUS player on someone else's page: plays, seeks, counts once, keeps hostile words as words, and a station
// that goes quiet and comes back. Then the dialog that hands out its code, and the artist's switch.
import { uuid } from "../mock-data.mjs";
import { HOSTILE_SONG } from "../mock-embed.mjs";

/** Quiet 8 bit sound, 8 kHz: enough for the browser to play and seek. */
function wav(seconds) {
  const n = seconds * 8000;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(8000, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  return b;
}
const SOUND = wav(184);
const audio = (route) => {
  const range = route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
  const from = Number(range?.[1] ?? 0);
  const to = range?.[2] ? Number(range[2]) : SOUND.length - 1;
  return route.fulfill({
    status: range ? 206 : 200,
    headers: { "content-type": "audio/wav", "accept-ranges": "bytes", ...(range ? { "content-range": `bytes ${from}-${to}/${SOUND.length}` } : {}) },
    body: SOUND.subarray(from, to + 1),
  });
};
/** Made-up levels: 6 bytes a moment, 20 moments a second. */
const LEVELS = Buffer.from(Array.from({ length: 184 * 20 * 6 }, (_, i) => {
  const t = Math.floor(i / 6);
  const v = Math.round(7 + 7 * Math.sin(t / 9 + (i % 6)) * Math.sin(t / 160));
  return v | (v << 4);
}));

const frame = (id, src, w, h) => `<p>${id}</p><iframe id="${id}" src="${src}" width="${w}" height="${h}" style="border:0;max-width:640px" allow="autoplay; encrypted-media" title="${id}"></iframe>`;

export default async ({ open, say, picture, seen, sideways, APP, BASE, SUPABASE }) => {
  const song = `${BASE}/embed/song/${uuid(702)}`;
  const counts = [];
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" };
  // One station whose song may not play here for a few seconds, then a break, then one that may.
  const start = Date.now();
  let first = 0;
  const beats = (route) => {
    const q = route.request();
    if (q.method() !== "POST" || q.postDataJSON()?.p_channel !== "beats") return route.fallback();
    first ||= Date.now();
    const track = (n, title, key) => ({ id: uuid(2200 + n), song_id: uuid(700 + n), title, handle: "demo_creator", content_type: "audio/mpeg", duration_ms: 90000, first_upload: false, ...(key ? { audio_key: "radio/22222222222222222222222222222222.mp3" } : {}) });
    const away = track(4, "Demo song that stays on ONUS");
    const next = track(5, "Demo song that plays here", true);
    const items = [
      { id: 1, kind: "song", starts_ms: start - 60000, ends_ms: first + 9000, line: null, track: away, plays: false },
      { id: 2, kind: "host", starts_ms: first + 9000, ends_ms: first + 11000, line: "Demo line.", track: next, plays: true },
      { id: 3, kind: "song", starts_ms: first + 11000, ends_ms: first + 101000, line: null, track: next, plays: true },
    ];
    return route.fulfill({ status: 200, headers: cors, body: JSON.stringify({ server_now_ms: Date.now(), on_air: true, track_count: 2, host: { name: "Dez" }, channel: { id: "beats", name: "ONUS Beats", live: false }, items: items.filter((i) => i.ends_ms > Date.now()) }) });
  };
  const routes = [
    ["**/radio/audio/**", audio],
    ["**/radio/levels/**", (route) => route.fulfill({ status: 200, contentType: "application/octet-stream", body: LEVELS })],
    [`${SUPABASE}/rest/v1/rpc/embed_radio`, beats],
    [`${SUPABASE}/rest/v1/rpc/track_events`, (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      counts.push(...(route.request().postDataJSON()?.p_events ?? []));
      return route.fulfill({ status: 200, headers: cors, body: "1" });
    }],
  ];
  const outside = async (frames, opts = {}) => {
    const p = await open("/robots.txt", { signedIn: false, app: false, routes, ...opts });
    p.on("console", (m) => /content security policy/i.test(m.text()) && refused.push(m.text()));
    await p.setContent(`<!doctype html><meta name="viewport" content="width=device-width"><title>Demo blog</title><style>body{margin:16px;font:16px Georgia,serif;background:#fff;color:#222}p{margin:14px 0 4px;font-size:12px}iframe{display:block}</style><h1>Demo blog</h1>${frames}`);
    return p;
  };
  const refused = [];
  /** Everything a person needs is inside the frame. */
  const fits = (p, id) =>
    p.frameLocator(`#${id}`).locator("main").evaluate((m) => {
      const bad = [...m.querySelectorAll("#key, #go, .mark, .title, .line, .plate, .tags, .by, .note")].filter((x) => {
        const r = x.getBoundingClientRect();
        return r.width && r.height && (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5);
      });
      const boxes = [...m.querySelectorAll("#key, #go, .words, .line")].map((x) => [x.id || x.className, x.getBoundingClientRect()]).filter(([, r]) => r.width && r.height);
      const over = boxes.flatMap(([a, r], i) => boxes.slice(i + 1).filter(([, q]) => r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1).map(([b]) => `${a} on ${b}`));
      return [...bad.map((x) => `${x.id || x.className} outside`), ...over].join(", ");
    });

  /* ---------------- sizes, colors, one song playing ---------------- */
  const p = await outside(
    [
      frame("row", song, 260, 80),
      frame("rowpaper", `${song}?theme=paper`, 400, 80),
      frame("small", song, "100%", 152),
      frame("smallpaper", `${song}?theme=paper`, "100%", 152),
      frame("card", song, 640, 352),
      frame("cardpaper", `${song}?theme=paper`, 640, 352),
      frame("narrow", song, 300, 352),
      frame("narrowsmall", song, 300, 152),
      frame("own", `${BASE}/embed/song/${uuid(701)}`, "100%", 152),
      frame("ownrow", `${BASE}/embed/song/${uuid(701)}`, 260, 80),
      frame("hostile", `${BASE}/embed/song/${uuid(HOSTILE_SONG)}`, 640, 352),
      frame("missing", `${BASE}/embed/song/${uuid(12345)}`, 400, 152),
      frame("heavy", `${BASE}/embed/radio/heavy`, "100%", 152),
      frame("heavyrow", `${BASE}/embed/radio/heavy?theme=paper`, 320, 80),
      frame("heavycard", `${BASE}/embed/radio/heavy`, 640, 352),
      frame("drift", `${BASE}/embed/radio/drift`, "100%", 152),
    ].join(""),
    { wide: true },
  );
  const f = (id) => p.frameLocator(`#${id}`);
  say("a song's player shows its title and artist", (await seen(f("small").getByText("Demo song: Night Bus Home"))) && (await seen(f("small").getByText("@demo_creator"))));
  say("it carries the tool and the artist's AI label", (await seen(f("small").getByText("Suno v4.5+"))) && (await seen(f("small").locator(".tag[data-ai]"))));
  await p.waitForTimeout(800);
  for (const id of ["row", "rowpaper", "small", "smallpaper", "card", "cardpaper", "narrow", "narrowsmall", "own", "ownrow", "hostile", "missing", "heavy", "heavyrow", "heavycard", "drift"]) {
    const faults = await fits(p, id).catch((e) => e.message);
    say(`${id}: nothing cut off or on top of something`, faults === "", faults);
  }
  say("the site's own letters load", await f("small").locator("body").evaluate(async () => (await document.fonts.ready, document.fonts.check('800 18px Archivo'))));

  const time = async (id) => {
    const [m, s] = ((await f(id).locator("#time").textContent()) ?? "0:00").split(" / ")[0].split(":").map(Number);
    return m * 60 + s;
  };
  say("nothing plays by itself", (await time("small")) === 0);
  await f("small").getByRole("button", { name: /^Play Demo song/ }).click();
  say("play starts it", await seen(f("small").getByRole("button", { name: /^Pause Demo song/ })));
  await p.waitForTimeout(6500);
  const heard = await time("small");
  say("the time moves", heard >= 5, `${heard} s`);
  const mine = counts.filter((c) => c.props?.player === "embed");
  say("one play is counted after five seconds, with no page and no name", mine.length === 1 && mine[0].kind === "song_play" && mine[0].song_id === uuid(702) && !("ref" in mine[0]), JSON.stringify(counts));
  await f("small").locator("#bar").focus();
  await p.keyboard.press("PageUp");
  await p.keyboard.press("PageUp");
  await p.waitForTimeout(700);
  const after = await time("small");
  say("the bar seeks with the keyboard", after >= heard + 20, `${heard} to ${after} s`);
  const bar = await f("small").locator("#bar").boundingBox();
  await p.mouse.click(bar.x + bar.width * 0.75, bar.y + bar.height / 2);
  await p.waitForTimeout(500);
  const there = await time("small");
  say("and with a press", there > 125 && there < 155, `${there} s`);
  await picture(p.locator("#small"), "small-playing");
  await f("small").getByRole("button", { name: /^Pause/ }).click();
  say("pause stops it", await seen(f("small").getByRole("button", { name: /^Play/ })));
  await f("card").getByRole("button", { name: /^Play/ }).click();
  await p.waitForTimeout(1500);
  await picture(p.locator("#card"), "card-playing");
  await f("card").getByRole("button", { name: /^Pause/ }).click();

  say("a song without a yes has no player, only a way to ONUS", (await seen(f("own").getByRole("link", { name: "Play it on ONUS" }))) && !(await f("own").locator("#key").isVisible()));
  say("that way is the song's page, in its own tab", (await f("own").locator("#go").getAttribute("href")) === `https://onus.social/songs/${uuid(701)}` && (await f("own").locator("#go").getAttribute("target")) === "_blank");
  say("hostile words stay words", (await f("hostile").locator("#title").textContent()) === 'Demo <img src=x onerror="window.hacked=1"> & "quotes"' && (await f("hostile").locator("img").count()) === 0 && !(await f("hostile").locator("body").evaluate(() => window.hacked)));
  say("a missing song says so", await seen(f("missing").getByText("This song is not on ONUS.")));
  say("a station shows what is on", (await seen(f("heavy").getByText("ONUS Heavy"))) && (await seen(f("heavy").getByText("Demo song: Night Bus Home"))));
  say("a station has no seek bar", (await f("heavy").locator("input").count()) === 0);
  await f("heavy").getByRole("button", { name: "Tune in to ONUS Heavy" }).click();
  await p.waitForTimeout(2500);
  const live = await f("heavy").locator("#time").textContent();
  say("the station plays at the live second", (await f("heavy").getByRole("button", { name: "Pause ONUS Heavy" }).isVisible()) && !live?.startsWith("0:00"), live);
  await picture(p.locator("#heavy"), "station-playing");
  await f("heavy").getByRole("button", { name: "Pause ONUS Heavy" }).click();
  say("a song that may not play here keeps its name", (await seen(f("drift").getByText("Demo song: Porch Light"))) && (await seen(f("drift").getByRole("link", { name: "On now at onus.social/radio" }))));
  await picture(p.locator("body"), "outside-wide");

  /* ---------------- a station that goes quiet and comes back ---------------- */
  const b = await outside(frame("beats", `${BASE}/embed/radio/beats`, "100%", 152));
  const s = b.frameLocator("#beats");
  await seen(s.getByText("Demo song that stays on ONUS"));
  await s.locator("#key").click();
  say("quiet while the artist has not said yes", await seen(s.getByText(/On now at onus\.social\/radio/)));
  await picture(b.locator("#beats"), "station-quiet");
  const back = await s.getByText("Demo song that plays here").first().waitFor({ timeout: 20000 }).then(() => true, () => false);
  await b.waitForFunction(() => true);
  await s.locator("#note:empty").waitFor({ state: "attached", timeout: 15000 }).catch(() => undefined);
  await b.waitForTimeout(1500);
  const sounding = await s.locator("#time").textContent();
  say("the sound comes back by itself", back && (await s.locator("#key[data-on]").count()) === 1 && (await s.locator("#say").textContent())?.includes("Demo song that plays here"), sounding);
  say("radio is not counted", counts.length === 1, JSON.stringify(counts));

  const phone = await outside([frame("row", song, "100%", 80), frame("small", song, "100%", 152), frame("card", `${song}?theme=paper`, "100%", 352), frame("own", `${BASE}/embed/song/${uuid(701)}`, "100%", 80)].join(""));
  await phone.waitForTimeout(800);
  for (const id of ["row", "small", "card", "own"]) say(`phone ${id}: nothing cut off or on top of something`, (await fits(phone, id)) === "", await fits(phone, id));
  await picture(phone, "outside-phone");
  say("the players' own rules refuse nothing they need", refused.length === 0, refused.join(" "));

  /* ---------------- what the worker answers ---------------- */
  const page = await fetch(`${song}?theme=paper`);
  const policy = page.headers.get("content-security-policy") ?? "";
  say("any site may frame it, and it loads only what it needs", policy.includes("frame-ancestors *") && policy.includes("default-src 'none'") && !policy.includes("unsafe") && !page.headers.get("x-frame-options"), policy);
  say("search engines skip it", page.headers.get("x-robots-tag") === "noindex" && page.headers.get("referrer-policy") === "strict-origin");
  say("the page never holds the file's address", !/radio\/[0-9a-f]{32}/.test(await page.text()));
  const font = await fetch(`${BASE}/embed-assets/archivo.woff2`);
  say("the fonts are beside it", font.headers.get("content-type") === "font/woff2");
  const card = await fetch(`${BASE}/api/oembed?url=${encodeURIComponent(`https://onus.social/songs/${uuid(702)}`)}&format=json&maxwidth=400`);
  const oembed = await card.json();
  say("oEmbed answers with the same player", card.status === 200 && oembed.type === "rich" && oembed.width === 400 && oembed.html.includes(`/embed/song/${uuid(702)}`) && card.headers.get("access-control-allow-origin") === "*", JSON.stringify(oembed));
  say("oEmbed refuses other addresses", (await fetch(`${BASE}/api/oembed?url=${encodeURIComponent("https://example.com/x")}`)).status === 404);

  /* ---------------- the code dialog ---------------- */
  const LABEL = "Put this on a website";
  for (const [shot, size] of [["phone", [390, 844]], ["flip", [360, 374]], ["fold", [768, 835]], ["wide", [1280, 900]]]) {
    const d = await open(`/songs/${uuid(702)}`, { signedIn: false, size, wide: size[0] > 700, routes });
    await d.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
    await d.getByRole("button", { name: LABEL }).click();
    const box = d.getByRole("dialog", { name: LABEL });
    const code = box.getByLabel("Code for your page");
    say(`${shot}: the dialog gives the code`, (await seen(code)) && (await code.inputValue()).startsWith(`<iframe src="https://onus.social/embed/song/${uuid(702)}" width="100%" height="152"`), await code.inputValue());
    await d.waitForTimeout(900);
    const r = await box.boundingBox();
    say(`${shot}: the dialog fits`, r.y >= 0 && r.y + r.height <= size[1] + 1 && (await sideways(d)) <= 0, JSON.stringify(r));
    await picture(d, `code-${shot}`);
    if (shot === "phone" || shot === "wide") {
      await box.getByRole("button", { name: "Card" }).click();
      await box.getByRole("button", { name: "Light" }).click();
      const now = await code.inputValue();
      say(`${shot}: size and colors change the code`, now.includes('height="352"') && now.includes("?theme=paper"), now);
      await box.getByRole("button", { name: "Copy code" }).click();
      say(`${shot}: copy works`, await seen(box.getByRole("button", { name: "Copied" })));
      await d.waitForTimeout(700);
      await picture(d, `code-${shot}-card`);
    }
    await d.keyboard.press("Escape");
    say(`${shot}: Escape closes it`, await box.waitFor({ state: "hidden" }).then(() => true, () => false));
  }

  const visitor = await open(`/songs/${uuid(701)}`, { signedIn: false, routes });
  await seen(visitor.getByRole("heading", { name: /Porch Light/ }));
  await visitor.waitForTimeout(1000);
  say("no code for a song whose artist has not said yes", (await visitor.getByRole("button", { name: LABEL }).count()) === 0);

  /* ---------------- the artist's switch ---------------- */
  const me = await open(`/songs/${uuid(701)}`, { routes });
  await me.getByRole("button", { name: LABEL }).click();
  const dialog = me.getByRole("dialog", { name: LABEL });
  const toggle = dialog.getByRole("switch", { name: "Let my songs play on other websites" });
  say("the artist gets the switch, off, and what it gives in plain words", (await seen(toggle)) && (await toggle.getAttribute("aria-checked")) === "false" && (await seen(dialog.getByText("You give ONUS a free, non-exclusive permission"))) && (await dialog.getByLabel("Code for your page").count()) === 0);
  await picture(me, "switch-off");
  await toggle.click();
  say("switched on, the code is there", await seen(dialog.getByLabel("Code for your page")));
  await me.waitForTimeout(900);
  await picture(me, "switch-on");
  await toggle.click();
  say("switched off, it is gone", await dialog.getByLabel("Code for your page").waitFor({ state: "detached" }).then(() => true, () => false));

  const settings = await open("/settings", { routes });
  const own = settings.locator("#other-websites");
  say("Settings has the switch", (await seen(own.getByRole("switch"))) && (await own.getByRole("switch").getAttribute("aria-checked")) === "false" && (await sideways(settings)) <= 0);
  await picture(own, "settings");

  const radio = await open(APP ? "/radio/station?ch=heavy" : "/radio?ch=heavy", { signedIn: false, routes });
  await radio.getByRole("button", { name: LABEL }).click();
  const station = radio.getByRole("dialog", { name: LABEL }).getByLabel("Code for your page");
  say("the radio page gives the station that is on", (await seen(station)) && (await station.inputValue()).includes("/embed/radio/heavy"), await station.inputValue());
  // The page redraws every second: the box must keep the focus and the picked size.
  await radio.getByRole("button", { name: "Card" }).click();
  await radio.waitForTimeout(2200);
  say("and keeps what was picked while the clock runs", (await station.inputValue()).includes('height="352"') && (await radio.getByRole("button", { name: "Card" }).evaluate((x) => x === document.activeElement)));
  await picture(radio, "code-station");

  if (APP) {
    const listen = await open("/", { signedIn: false, routes });
    await listen.getByRole("button", { name: "More", exact: true }).first().click();
    await listen.getByRole("button", { name: /Put this station on a website/ }).click();
    say("the app's More sheet gives the station too", await seen(listen.getByRole("dialog", { name: LABEL }).getByLabel("Code for your page")));
    await picture(listen, "code-from-sheet");
  }
};
