// Short Suno links in the boxes that take a song link: found, unknown, Suno out of reach, offline, submitting while the
// lookup runs, and any-link boxes. The site's own worker answers, with a made-up Suno behind it.
import { uuid } from "../mock-data.mjs";

const SONG = "0f0e0d0c-0b0a-4908-8706-050403020100";
const FULL = `https://suno.com/song/${SONG}`;
const GOOD = "https://suno.com/s/DemoPorchLight1";
const UNKNOWN = "https://suno.com/s/DemoNobodyKnows";
const COLLAB = `/collabs/${uuid(401)}`;
const JSON_HEADERS = { "access-control-allow-origin": "*", "content-type": "application/json" };

export default async ({ open, say, picture, seen, sideways, workerFetch }) => {
  // The made-up Suno: a signpost for each code, held back while `gate` is up.
  const asked = [];
  let gate = null;
  const hold = () => {
    let open;
    const p = new Promise((r) => (open = r));
    gate = p;
    return () => {
      gate = null;
      open();
    };
  };
  const suno = async (url, init) => {
    if (!url.startsWith("https://suno.com/")) return null;
    asked.push([url, init]);
    await gate;
    if (url.includes("DemoBroken")) return new Response("", { status: 500 });
    return new Response(null, { status: 307, headers: { location: url.includes("NobodyKnows") ? "/" : `/song/${url.includes("Second") ? SONG.replace("0f0e", "aaaa") : SONG}?sh=x` } });
  };
  workerFetch.push(suno);

  const box = (p, n = 0) => p.getByLabel(/^Suno (song )?link/).nth(n);
  /** Puts the text in at once, as a paste or a keyboard's clipboard button does. */
  const paste = async (p, text, n = 0) => {
    await box(p, n).click();
    await box(p, n).selectText();
    await p.keyboard.insertText(text);
  };
  const holds = (p, text, n = 0) => p.waitForFunction(([t, i]) => [...document.querySelectorAll('input[type="url"]')][i]?.value === t, [text, n]).then(() => true, () => false);
  /** The card around the box, so a picture shows the box, its line and the player. */
  const card = (p) => p.locator("form section").filter({ has: box(p) }).first();

  const sizes = [["phone", {}], ["small-phone", { size: [320, 640] }], ["flip", { size: [360, 374] }], ["fold", { size: [768, 830] }], ["wide", { wide: true }]];
  for (const [label, opts] of sizes) {
    const p = await open("/songs/new?tool=suno", opts);
    await box(p).waitFor();
    const go = hold();
    await paste(p, `Listen to Demo Porch Light on Suno ${GOOD}`);
    say(`${label}: says it is finding the song`, await seen(p.getByRole("status").filter({ hasText: "Finding the song" })));
    if (label === "phone") await picture(card(p), "phone-1-finding");
    go();
    say(`${label}: the full link takes its place`, await holds(p, FULL), await box(p).inputValue());
    say(`${label}: says found it, and the player shows`, (await seen(p.getByRole("status").filter({ hasText: "Found it." }))) && (await seen(p.getByText("Preview"))));
    await picture(card(p), `${label}-2-found`);
    say(`${label}: no sideways scroll`, (await sideways(p)) <= 0);
    await paste(p, UNKNOWN);
    say(`${label}: an unknown link says so`, await seen(p.getByText("Suno doesn't know that link. Copy it again from Share, then Copy link.")));
    say(`${label}: and stays as typed, marked`, (await box(p).inputValue()) === UNKNOWN && (await box(p).getAttribute("aria-invalid")) === "true");
    await picture(card(p), `${label}-3-unknown`);
    say(`${label}: still no sideways scroll`, (await sideways(p)) <= 0);
    if (label !== "phone") continue;
    await paste(p, "https://suno.com/s/DemoBroken001");
    say("Suno out of reach says what to do", await seen(p.getByText("Couldn't reach Suno just now. Try again, or paste the full song link.")));
    await picture(card(p), "phone-4-out-of-reach");
  }
  say("each link was asked about once, by a request that says it is ONUS and follows nothing", asked.filter(([u]) => u === GOOD).length <= sizes.length && asked.every(([u, i]) => /^https:\/\/suno\.com\/s\/[\w-]+$/.test(u) && i.redirect === "manual" && /ONUS/.test(i.headers["user-agent"])), `${asked.length} asked`);

  // Pressing the button while the lookup runs: it waits, then saves the full link.
  const songs = [];
  const catchSongs = ["**/rest/v1/songs*", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    songs.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 201, headers: JSON_HEADERS, body: JSON.stringify({ id: uuid(701) }) });
  }];
  let p = await open("/songs/new?tool=suno", { routes: [catchSongs] });
  await box(p).waitFor();
  await p.getByLabel(/^Title/).fill("Demo Porch Light");
  await p.locator('input[type="radio"][value="ai_core"]').check();
  let go = hold();
  await paste(p, "suno.com/s/DemoWhileSaving");
  await p.getByRole("button", { name: "Add song" }).click();
  await p.waitForTimeout(400);
  say("a press during the lookup waits", songs.length === 0 && (await p.getByRole("button", { name: "Add song" }).isDisabled()));
  go();
  await p.waitForURL(/\/songs\/0/).catch(() => undefined);
  say("then the song is saved with the full link", songs.length === 1 && songs[0].suno_url === FULL, JSON.stringify(songs[0]?.suno_url));

  // Typing something else while a lookup runs: the late answer is dropped.
  p = await open("/songs/new?tool=suno");
  await box(p).waitFor();
  go = hold();
  await paste(p, "https://suno.com/s/DemoTooLate01");
  await seen(p.getByText("Finding the song..."));
  await box(p).fill("a demo song");
  go();
  await p.waitForTimeout(500);
  say("a late answer never overwrites what was typed since", (await box(p).inputValue()) === "a demo song");
  await box(p).fill("");
  await p.getByRole("button", { name: "Add song" }).click();
  await seen(p.getByText("Paste the link to your song on Suno."));
  await paste(p, GOOD);
  await holds(p, FULL);
  say("a good link takes the old complaint away", (await p.getByText("Paste the link to your song on Suno.").count()) === 0);

  // Offline, then back.
  p = await open("/songs/new?tool=suno");
  await box(p).waitFor();
  await p.context().setOffline(true);
  await paste(p, "https://suno.com/s/DemoNoSignal1");
  say("offline says so", await seen(p.getByText("You're offline. ONUS checks this link when you're back.")));
  await picture(card(p), "phone-5-offline");
  await p.context().setOffline(false);
  say("and it is checked when the phone is back online", await holds(p, FULL));

  // Several boxes on one page.
  p = await open("/lineups/new");
  await box(p).waitFor();
  await paste(p, "https://suno.com/s/DemoFirstTake1", 0);
  await paste(p, "https://suno.com/s/DemoSecondTake1", 1);
  say("two boxes each get their own song", (await holds(p, FULL, 0)) && (await holds(p, FULL.replace("0f0e", "aaaa"), 1)));
  await picture(p.locator("form section").filter({ has: box(p) }).first(), "phone-6-lineup");

  // A box that takes any suno.com link: an unknown short link is a note, and is still sent.
  const replies = [];
  p = await open(COLLAB, { routes: [["**/rest/v1/collab_replies*", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    replies.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 201, headers: JSON_HEADERS, body: "" });
  }]] });
  await box(p).waitFor();
  await p.getByLabel(/^Your reply/).fill("Demo reply with a song.");
  await paste(p, UNKNOWN);
  say("an any-link box notes an unknown link without marking it wrong", (await seen(p.getByText("Suno doesn't know that link."))) && (await box(p).getAttribute("aria-invalid")) === null);
  await picture(p.locator("form").filter({ has: box(p) }), "phone-7-any-link");
  await p.getByRole("button", { name: "Post reply" }).click();
  await p.waitForTimeout(500);
  say("and still sends it", replies[0]?.suno_url === UNKNOWN, JSON.stringify(replies[0]?.suno_url));
  p = await open(COLLAB, { routes: [["**/rest/v1/collab_replies*", (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    replies.push(JSON.parse(route.request().postData()));
    return route.fulfill({ status: 201, headers: JSON_HEADERS, body: "" });
  }]] });
  await box(p).waitFor();
  await p.getByLabel(/^Your reply/).fill("Demo reply with a song.");
  await paste(p, GOOD);
  await holds(p, FULL, 0);
  await p.getByRole("button", { name: "Post reply" }).click();
  await p.waitForTimeout(500);
  say("a known one is sent as the full link", replies[1]?.suno_url === FULL, JSON.stringify(replies[1]?.suno_url));

  // Many files at once.
  p = await open("/songs/new", { routes: [
    ["**/rest/v1/standing_rights*", (route) => route.fulfill({ status: 200, headers: JSON_HEADERS, body: JSON.stringify([{ id: uuid(3300), user_id: uuid(1), plan: "pro", pro_group: "none", made_and_paid: true, stream_license: true, declared_at: new Date().toISOString(), revoked_at: null }]) })],
    ["**/rest/v1/rpc/song_file_allowance*", (route) => route.fulfill({ status: 200, headers: JSON_HEADERS, body: "20" })],
  ] });
  const files = p.locator('input[type="file"]').first();
  await files.waitFor({ state: "attached" });
  await files.setInputFiles({ name: "Demo brand new tune.wav", mimeType: "audio/wav", buffer: silence(40) });
  // This demo person has songs from another tool too, so an untagged file asks what it was made with.
  await p.getByRole("radio", { name: "Suno", exact: true }).check();
  await box(p).waitFor();
  await paste(p, "https://suno.com/s/DemoBulkSong1");
  say("the box in a list of files does it too", (await holds(p, FULL)) && (await seen(p.getByText("Found it."))));
  await picture(p.locator("li").filter({ has: box(p) }).first(), "phone-8-files");
  p = await open("/me/song-files");
  await p.waitForURL(/\/songs\/new$/).catch(() => undefined);
  say("the old page for files leads to the one box", /\/songs\/new$/.test(p.url()) && (await seen(p.getByRole("button", { name: "Choose files" }))));

  p = await open("/help", { signedIn: false });
  say("nothing says short links don't work", !/short (share )?links? (do|does|don't|can't)/i.test(await p.locator("main").first().innerText()));
  workerFetch.splice(workerFetch.indexOf(suno), 1);
};

/** A quiet wav of this many seconds. */
function silence(seconds) {
  const rate = 8000;
  const b = Buffer.alloc(44 + rate * seconds, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + rate * seconds, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(rate * seconds, 40);
  return b;
}
