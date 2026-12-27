// Mood radio, smooth blends and the year, on the built site or app with demo data.
import { feelsFor, moodDemo } from "../mock-mood.mjs";
import { tables } from "../mock-data.mjs";

// A minute with a click every half second. 8 bit, 8 kHz.
const S = 60;
const wav = (() => {
  const n = 8000 * S;
  const b = Buffer.alloc(44 + n);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round((i % 4000 < 300 ? 90 : 12) * Math.sin(i / 4));
  return b;
})();
const audio = ["**/radio/audio/**", (route) => {
  const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
  const from = m ? Number(m[1]) : 0;
  const to = m && m[2] ? Math.min(Number(m[2]), wav.length - 1) : wav.length - 1;
  return route.fulfill({ status: m ? 206 : 200, headers: { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": String(to - from + 1), ...(m ? { "content-range": `bytes ${from}-${to}/${wav.length}` } : {}) }, body: wav.subarray(from, to + 1) });
}];
const SIZES = [[320, 640], [360, 374], [768, 830], [844, 390]];

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  const songs = tables.songs.filter((s) => !s.hidden_at).slice(0, 24);
  const feels = feelsFor(songs.map((s) => s.id), S);
  const file = (id, i) => ({ song_id: id, r2_key: `radio/${String(i).padStart(32, "0")}.mp3`, car_r2_key: null, content_type: "audio/mpeg", explicit: false, duration_ms: S * 1000, paid_download_confirmed_at: "2026-01-01T00:00:00Z", radio_grace_until: null, stream_license_at: "2026-01-01T00:00:00Z", stream_license_grace_until: null });
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range", "content-type": "application/json" };
  const routes = [
    ["**/radio/levels/**", (r) => (r.request().url().endsWith("/feel") ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(feels) }) : r.fulfill({ status: 404 }))],
    audio,
    [`${SUPABASE}/rest/v1/radio_tracks?*song_id=in*`, (r) => {
      const ids = new URL(r.request().url()).searchParams.get("song_id").replace(/^in\.\(|\)$/g, "").split(",").map((x) => x.replace(/"/g, ""));
      return r.fulfill({ status: 200, headers: cors, body: JSON.stringify(ids.map(file)) });
    }],
  ];
  // Keeps every player the page makes, to listen in on both songs of a blend.
  const spy = (p) => p.evaluate(() => {
    const Real = window.Audio;
    window.__made = [];
    window.Audio = function (...a) { const x = new Real(...a); window.__made.push(x); return x; };
  });
  const pick = async (p) => {
    const key = p.getByRole("button", { name: /^Surprise me|^Drive/ }).first();
    await p.waitForFunction(() => [...document.querySelectorAll("main button")].some((b) => !b.disabled && /Drive/.test(b.textContent)));
    await key.click();
  };
  // Whatever <audio> of the page is playing now.
  const main = () => [...document.querySelectorAll("audio")].find((a) => a.src.includes("/radio/audio/") && !a.paused);

  let p = await open("/mood", { wide: !APP, routes });
  await seen(p.getByText("Wake me up"));
  await picture(p, "moods");
  await spy(p);
  await pick(p);
  say("a mood starts to play", await p.waitForFunction(main, null, { timeout: 15000 }).then(() => true, () => false));
  await picture(p, "playing");
  const first = await p.evaluate(`(${main})().src`);
  await p.evaluate(`(${main})().currentTime = 44`);
  const both = await p.waitForFunction((was) => {
    const a = [...document.querySelectorAll("audio")].find((x) => x.src.includes("/radio/audio/") && x.src !== was && !x.paused && x.volume > 0.25 && x.volume < 0.97);
    const t = window.__made.find((x) => x.src === was && !x.paused);
    if (!a || !t) return false;
    const d = (((t.currentTime - a.currentTime) % 0.5) + 0.5) % 0.5;
    return { at: t.currentTime, off: Math.min(d, 0.5 - d), a: a.volume, t: t.volume };
  }, first, { timeout: 20000, polling: 50 }).then((h) => h.jsonValue(), () => null);
  say("the next song comes in while the first still sounds", both !== null && both.at > 50 && both.at < 60 && both.a > 0 && both.t > 0, JSON.stringify(both));
  say("on the same beat", both !== null && both.off < 0.06, both?.off.toFixed(3));
  await p.waitForTimeout(9000);
  const after = await p.evaluate(`(() => { const a = (${main})(); return { v: a.volume, others: window.__made.filter((x) => !x.paused).length }; })()`);
  say("then it is alone, at full loudness", after.v > 0.99 && after.others === 0, JSON.stringify(after));
  await p.evaluate(`(${main})().currentTime = 47`);
  await p.waitForFunction(() => window.__made.some((x) => !x.paused), null, { timeout: 15000 }).catch(() => undefined);
  await p.waitForTimeout(700);
  await p.getByRole("button", { name: /^Pause/ }).first().click();
  await p.waitForTimeout(400);
  say("pause silences both", await p.evaluate(() => ![...document.querySelectorAll("audio"), ...window.__made].some((a) => !a.paused)));

  p = await open("/mood", { routes });
  await p.getByRole("switch", { name: "Smooth blends" }).click();
  await spy(p);
  await pick(p);
  await p.waitForFunction(main);
  await p.evaluate(`(${main})().currentTime = 50`);
  await p.waitForTimeout(6000);
  say("switched off, songs wait for their turn", (await p.evaluate(() => window.__made.length)) === 0 && (await p.evaluate(`(${main})().currentTime`)) > 54);

  p = await open("/year", { wide: !APP });
  say("the year in numbers", (await seen(p.getByTestId("year-minutes"))) && /4.821/.test(await p.getByTestId("year-minutes").innerText()));
  const card = p.getByTestId("year-card");
  say("and as a card", await seen(card));
  await picture(card, "card");
  await picture(p, "year");
  moodDemo.history = false;
  p = await open("/year");
  say("without a history it says how, and shows what was made", (await seen(p.getByRole("link", { name: "Open the setting" }))) && (await seen(p.getByText("likes on your songs"))));
  moodDemo.history = true;
  for (const size of APP ? SIZES : [[320, 640], [390, 844]])
    for (const [path, words] of [["/mood", "Wake me up"], ["/year", "What you made"]]) {
      p = await open(path, { size, routes });
      await seen(p.getByText(words).first());
      say(`${path.slice(1)} fits ${size.join("x")}`, (await sideways(p)) <= 0);
      if (APP) await picture(p, `${path.slice(1)}-${size[0]}`);
      await p.context().close();
    }
};
