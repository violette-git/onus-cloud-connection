// Video clips on the artist's own song page: the maker, its looks and shapes, a real clip made and read back,
// what happens when the screen is left, and who does not see it.
import { statSync, writeFileSync } from "node:fs";
import { measure } from "../../src/lib/levels/measure.mjs";
import { tables, uuid } from "../mock-data.mjs";

const RATE = 22050;
const SECONDS = 151;
/** Made-up sound: a kick every half second, a slow bass line and a hat in between. */
function tone() {
  const pcm = new Float32Array(RATE * SECONDS);
  const notes = [55, 55, 65.4, 49];
  for (let i = 0; i < pcm.length; i++) {
    const t = i / RATE;
    const beat = t % 0.5;
    const off = (t + 0.25) % 0.5;
    pcm[i] =
      0.5 * Math.sin(2 * Math.PI * (45 + 90 * Math.exp(-beat * 30)) * beat) * Math.exp(-beat * 9) +
      0.2 * Math.sin(2 * Math.PI * notes[Math.floor(t / 2) % 4] * t) +
      0.1 * Math.sin(2 * Math.PI * 440 * (1 + (Math.floor(t * 2) % 5) / 5) * t) * Math.exp(-beat * 4) +
      0.12 * (((i * 7919) % 1000) / 500 - 1) * Math.exp(-off * 40);
  }
  return pcm;
}
function wav(pcm) {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + pcm.length * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(RATE, 24);
  b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32000), 44 + i * 2);
  return b;
}

export default async ({ open, say, picture, seen, sideways, APP, out }) => {
  const pcm = tone();
  const song = wav(pcm);
  const levels = Buffer.from(measure(pcm));
  const kept = `${out}/${APP ? "app" : "site"}-clips`;
  const MINE = `/songs/${uuid(701)}`;
  const THEIRS = `/songs/${uuid(702)}`;
  // The demo file's permission has a fixed end date; here it is simply given.
  const file = tables.radio_tracks.find((r) => r.song_id === uuid(701));
  if (file) file.stream_license_at = new Date().toISOString();

  const audio = async (route) => {
    const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
    const from = m ? Number(m[1]) : 0;
    const to = m && m[2] ? Math.min(Number(m[2]), song.length - 1) : song.length - 1;
    await route.fulfill({
      status: m ? 206 : 200,
      headers: { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": String(to - from + 1), ...(m ? { "content-range": `bytes ${from}-${to}/${song.length}` } : {}) },
      body: song.subarray(from, to + 1),
    });
  };
  const routes = [
    ["**/radio/audio/**", audio],
    ["**/radio/levels/**", (r) => r.fulfill({ status: 200, contentType: "application/octet-stream", body: levels })],
  ];
  const maker = async (opts = {}) => {
    const p = await open(MINE, { routes, ...opts });
    await p.getByRole("button", { name: "Make a clip", exact: true }).click();
    await p.getByRole("heading", { name: "Make a video clip" }).waitFor();
    await p.getByRole("button", { name: "Make the clip" }).waitFor();
    await p.waitForFunction(() => !document.querySelector("#clip button.h-14")?.disabled);
    await p.waitForTimeout(600);
    return p;
  };
  /** Share of the picture that is not the night background, and how many different colors it has. */
  const ink = (p) =>
    p.locator("#clip canvas[role=img]").evaluate((c) => {
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 90) n++;
      return { w: c.width, h: c.height, share: n / (d.length / 4) };
    });

  const p = await maker();
  say("the start opens on the part picked for ONUS Guess", await seen(p.getByText("Starts at 1:02, ends at 1:17")));
  await picture(p.locator("#clip"), "phone-maker");
  for (const shape of ["Tall", "Square"])
    for (const look of ["Signal", "Print", "Tape"]) {
      await p.locator("#clip label", { hasText: shape }).first().click();
      await p.locator("#clip label", { hasText: look }).first().click();
      await p.waitForTimeout(500);
      const i = await ink(p);
      say(`${shape} ${look} draws`, i.share > 0.04 && i.w === 1080 && i.h === (shape === "Tall" ? 1920 : 1080), JSON.stringify(i));
      const url = await p.locator("#clip canvas[role=img]").evaluate((c) => c.toDataURL("image/png"));
      writeFileSync(`${kept}-${`${shape}-${look}`.toLowerCase()}.png`, Buffer.from(url.split(",")[1], "base64"));
    }

  await p.getByRole("button", { name: "Start 1 second later" }).click();
  say("one second later", await seen(p.getByText("Starts at 1:03, ends at 1:18")));
  await p.getByRole("button", { name: "Start 1 second earlier" }).click();
  await p.locator("#clip-start").fill("151");
  say("the clip never runs past the end of the song", await seen(p.getByText("Starts at 2:16, ends at 2:31")));
  await p.locator("#clip-start").fill("60");

  const before = await p.locator("#clip canvas[role=img]").evaluate((c) => c.toDataURL("image/jpeg", 0.3).length);
  await p.getByRole("button", { name: "Play this part" }).click();
  await p.waitForTimeout(2500);
  const moving = await p.locator("#clip canvas[role=img]").evaluate((c) => c.toDataURL("image/jpeg", 0.3).length);
  say("the picture moves while the part plays", before !== moving && (await p.locator("#clip").getByRole("button", { name: "Stop", exact: true }).count()) > 0);
  await p.locator("#clip").getByRole("button", { name: "Stop", exact: true }).first().click();
  say("stops", await seen(p.getByRole("button", { name: "Play this part" })));

  // A real clip, in real time.
  await p.locator("#clip label", { hasText: "Tall" }).first().click();
  await p.locator("#clip label", { hasText: "Signal" }).first().click();
  await p.waitForTimeout(500);
  await p.getByRole("button", { name: "Make the clip" }).click();
  await p.getByRole("progressbar", { name: "Making the clip" }).waitFor();
  await p.waitForTimeout(6000);
  await picture(p, "phone-making");
  await p.getByRole("heading", { name: "Your clip is ready" }).waitFor({ timeout: 40000 });
  const got = await p.locator("#clip video").evaluate(async (v) => {
    if (v.readyState < 1) await new Promise((r) => v.addEventListener("loadedmetadata", r, { once: true }));
    // A WebM from the recorder says how long it is only after a look at its end.
    if (!Number.isFinite(v.duration)) {
      v.currentTime = 1e6;
      await new Promise((r) => v.addEventListener("durationchange", () => Number.isFinite(v.duration) && r()));
    }
    const c = document.createElement("canvas");
    c.width = 270;
    c.height = 480;
    const x = c.getContext("2d", { willReadFrequently: true });
    const at = async (t) => {
      v.currentTime = t;
      await new Promise((r) => v.addEventListener("seeked", r, { once: true }));
      await new Promise((r) => setTimeout(r, 150));
      x.drawImage(v, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.max(d[i], d[i + 1], d[i + 2]) > 90) n++;
      return n / (c.width * c.height);
    };
    const [early, middle, end] = [await at(1), await at(7), await at(14.4)];
    // Plays a second of it and listens.
    const ctx = new AudioContext();
    const ear = ctx.createAnalyser();
    ctx.createMediaElementSource(v).connect(ear);
    ear.connect(ctx.destination);
    v.currentTime = 5;
    await v.play();
    let loud = 0;
    const heard = new Float32Array(ear.fftSize);
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 60));
      ear.getFloatTimeDomainData(heard);
      for (const s of heard) loud = Math.max(loud, Math.abs(s));
    }
    v.pause();
    const file = await (await fetch(v.src)).blob();
    return { type: file.type, size: file.size, seconds: v.duration, w: v.videoWidth, h: v.videoHeight, early, middle, end, loud };
  });
  say("the clip is a real video", got.size > 200_000 && got.seconds >= 14 && got.seconds <= 16 && got.w === 1080 && got.h === 1920, JSON.stringify(got));
  say("the video is not black", got.early > 0.04 && got.middle > 0.04 && got.end > 0.02);
  say("the video has the song in it", got.loud > 0.1, String(got.loud));
  await picture(p.locator("#clip"), "phone-ready");
  const [saved] = await Promise.all([p.waitForEvent("download"), p.locator("#clip").getByRole("button", { name: "Save" }).click()]);
  const name = saved.suggestedFilename();
  await saved.saveAs(`${kept}-${name}`);
  say("Save gives the file", /^onus-clip-demo-song-porch-light\.(mp4|webm)$/.test(name) && statSync(`${kept}-${name}`).size === got.size, name);
  await p.getByRole("button", { name: "Make another" }).click();

  // Leaving the page stops it, says why, and offers it again.
  await p.getByRole("button", { name: "Make the clip" }).click();
  await p.waitForTimeout(2500);
  await p.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.visibilityState;
  });
  say("leaving the screen stops the clip and says so", (await seen(p.getByText(/The clip stopped because ONUS left the screen/))) && (await seen(p.getByRole("button", { name: "Make the clip" }))));

  // Every control is big enough for a thumb.
  const small = await p.locator("#clip button, #clip label:has(input[type=radio])").evaluateAll((els) => els.map((e) => [e.textContent || e.getAttribute("aria-label"), e.getBoundingClientRect()]).filter(([, r]) => r.width < 43.5 || r.height < 43.5).map(([t, r]) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
  say("controls are 44 px or more", small.length === 0, small.join(", "));

  for (const [label, opts] of [["phone", {}], ["flip", { size: [360, 374] }], ["fold", { size: [768, 830] }], ["wide", { wide: true }]]) {
    const q = await maker(opts);
    const over = await sideways(q);
    say(`nothing sticks out, ${label}`, over <= 0, `${over} px`);
    if (label !== "phone") await picture(q, `maker-${label}`);
    if (label === "wide") await picture(q.locator("#clip"), "maker-wide-panel");
  }

  // Not measured yet: still works, and says when the dots will follow.
  const n = await maker({ routes: [routes[0], ["**/radio/levels/**", (r) => r.fulfill({ status: 404 })]] });
  say("works before the song is measured", (await seen(n.getByText(/within an hour of adding the file/))) && (await ink(n)).share > 0.04);

  // A browser that cannot record says what to do.
  const old = await open(MINE, { routes });
  await old.addInitScript(() => delete window.MediaRecorder);
  await old.reload();
  await old.getByRole("button", { name: "Make a clip", exact: true }).click();
  say("a browser without a recorder is told where to go", await seen(old.getByText(/This browser cannot record video/)));

  // Inside the phone app's own window the maker is on the website, in the phone's browser.
  const inApp = await open(MINE, { routes });
  await inApp.addInitScript(() => Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36 ONUS-Android" }));
  await inApp.reload();
  await inApp.getByRole("button", { name: "Make a clip", exact: true }).click();
  const there = inApp.getByRole("link", { name: "Open the clip maker" });
  say("the phone app opens it in the phone's browser", (await seen(there)) && (await there.getAttribute("href")) === `https://onus.social/songs/${uuid(701)}#clip`);
  await picture(inApp.locator("#clip"), "in-the-phone-app");

  if (APP) {
    // An app that can hand files to the phone. The phone's side is written down here instead of doing anything.
    const UA = "Mozilla/5.0 (Linux; Android 15; wv) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36 ONUS-Android";
    const phone = async (page, can) => {
      await page.addInitScript(([ua, can]) => {
        Object.defineProperty(navigator, "userAgent", { get: () => ua });
        if (!can) return;
        window.__phone = { bytes: 0, calls: [] };
        window.androidBridge = { postMessage() {} };
        window.Capacitor = {
          PluginHeaders: [{ name: "OnusShare", methods: ["begin", "append", "shareFile", "saveFile", "drop"].map((name) => ({ name, rtype: "promise" })) }],
          nativePromise: async (plugin, method, options) => {
            if (plugin !== "OnusShare") throw new Error("not here");
            if (method === "append") window.__phone.bytes += atob(options.data).length;
            else window.__phone.calls.push([method, options]);
            return method === "begin" ? { id: "one" } : method === "shareFile" ? { result: "shared" } : method === "saveFile" ? { place: "pictures" } : undefined;
          },
        };
      }, [UA, can]);
      await page.reload();
      return page;
    };
    const can = await phone(await open(MINE, { routes }), true);
    await can.getByRole("button", { name: "Share flyer" }).click();
    await can.waitForFunction(() => window.__phone.calls.some(([m]) => m === "shareFile"), undefined, { timeout: 20000 }).catch(() => undefined);
    const heard = await can.evaluate(() => window.__phone);
    say("Share flyer hands the whole picture to the phone's share sheet", heard.bytes > 20000 && heard.calls[0]?.[1].mime === "image/png" && /^onus-flyer-.*\.png$/.test(heard.calls[0]?.[1].name) && heard.calls[1]?.[0] === "shareFile" && /onus\.social\/songs\//.test(heard.calls[1][1].text), JSON.stringify(heard));
    await can.getByRole("button", { name: "Make a clip", exact: true }).click();
    say("the clip maker opens inside an app that can save files", await seen(can.getByRole("button", { name: "Make the clip" })));
    const cannot = await phone(await open(MINE, { routes }), false);
    await cannot.getByRole("button", { name: "Share flyer" }).click();
    say("an older app says where to go for the flyer", await seen(cannot.getByText(/This version of the app can't save files/)));

    const x = await open("/explore", { routes });
    await x.getByRole("button", { name: "More for Demo song: Porch Light" }).first().click();
    await x.getByRole("dialog").getByText("Make a video clip").click();
    say("the More sheet opens the maker on your own song", await seen(x.getByRole("heading", { name: "Make a video clip" })));
  }

  const other = await open(THEIRS, { routes });
  await other.getByRole("button", { name: "Share flyer" }).waitFor();
  await other.waitForTimeout(800);
  say("not on someone else's song", (await other.getByRole("button", { name: "Make a clip", exact: true }).count()) === 0);
  const out2 = await open(`${MINE}#clip`, { routes, signedIn: false });
  say("signed out: asks to sign in and comes back", (await seen(out2.getByText(/Sign in to make a video clip of it/))) && (await out2.getByRole("button", { name: "Make a clip", exact: true }).count()) === 0);
};
