// npm run test:guess: ONUS Guess pure rules, clip byte math and music site links.
import assert from "node:assert/strict";
import { test } from "node:test";
import { guessPoints, outcomeOf, shareSquares, shareText, calibrationLine, foolRateLine, defaultHook, classOfLevel, GUESS_CHOICES, CHOICES_TEXT } from "./guessLogic.ts";
import { AI_LEVELS } from "../tools.ts";
import { clipBytes, rangeIn } from "../../game/clipMath.ts";
import { parseMusicLink } from "../musicLinks.ts";

test("points mirror the database", () => {
  assert.equal(guessPoints("ai", "ai", 3), 100);
  assert.equal(guessPoints("ai", "human", 3), -50);
  assert.equal(guessPoints("human_ai", "human", 1), 20);
  assert.equal(guessPoints("human", "human_ai", 3), 0);
  assert.equal(guessPoints("ai_human", "human_ai", 2), 10);
  assert.equal(guessPoints("ai_human", "human", 3), -50);
  assert.equal(guessPoints("ai", "human_ai", 1), 0);
  assert.equal(outcomeOf("ai", "ai_human"), "close");
  assert.equal(outcomeOf("ai", "human_ai"), "wrong");
  assert.equal(classOfLevel("ai_core"), "ai_human");
  assert.equal(classOfLevel("ai_production"), "human_ai");
  assert.equal(classOfLevel("no_ai"), "human");
  assert.equal(classOfLevel(null), null);
});

test("the four answers are the site's four label names, in the site's order, with no descriptions", () => {
  assert.deepEqual(GUESS_CHOICES.map((c) => [c.level, c.label]), AI_LEVELS.map((l) => [l.id, l.label]));
  assert.deepEqual(GUESS_CHOICES.map((c) => c.label), ["AI", "AI+Human", "Human+AI", "Human"]);
  assert.equal(CHOICES_TEXT, "AI, AI+Human, Human+AI or Human");
  for (const c of GUESS_CHOICES) assert.deepEqual(Object.keys(c).sort(), ["id", "label", "level"]);
});

test("share card shows squares and no song names", () => {
  const items = [
    { guess: "ai", truth: "ai", points: 100 },
    { guess: "ai", truth: "human", points: -25 },
    { guess: "ai_human", truth: "ai", points: 10 },
    { guess: null, truth: null, points: null },
  ];
  assert.equal([...shareSquares(items)].length, 4);
  const t = shareText({ day: "2026-12-22", items, days: 3, origin: "https://onus.social/" });
  assert.match(t, /1\/4, 85 points/);
  assert.match(t, /3 days played/);
  assert.doesNotMatch(shareText({ day: "2026-12-22", items, days: 1, origin: "https://onus.social/" }), /played/);
  assert.match(t, /https:\/\/onus\.social\/guess$/);
  assert.doesNotMatch(t, /\u2014|\u2013/);
});

test("calibration and fool rate words", () => {
  assert.match(calibrationLine([{ confidence: 3, n: 10, right: 9 }]), /90%/);
  assert.equal(calibrationLine([{ confidence: 3, n: 2, right: 2 }]), null);
  assert.equal(foolRateLine({ guesses: 4, fooled: 4 }), null);
  assert.equal(foolRateLine({ guesses: 10, fooled: 3 }), "Fooled 30% of 10 listeners in ONUS Guess");
});

test("default hook stays inside the song", () => {
  assert.deepEqual(defaultHook(100000), { start: 35000, len: 30000 });
  assert.deepEqual(defaultHook(40000), { start: 10000, len: 30000 });
  const short = defaultHook(20000);
  assert.ok(short.start + short.len <= 20000);
});

test("clip bytes skip the header and stay inside the file", () => {
  const c = clipBytes({ bytes: 2_000_000, duration_ms: 100_000, start_ms: 0, len_ms: 30_000 });
  assert.equal(c.offset, 4096);
  const d = clipBytes({ bytes: 2_000_000, duration_ms: 100_000, start_ms: 90_000, len_ms: 30_000 });
  assert.equal(d.offset + d.length, 2_000_000);
  assert.equal(clipBytes({ bytes: 0, duration_ms: 1, start_ms: 0, len_ms: 1 }), null);
  assert.deepEqual(rangeIn("bytes=0-", 100), { start: 0, end: 99 });
  assert.deepEqual(rangeIn("bytes=-10", 100), { start: 90, end: 99 });
  assert.equal(rangeIn("bytes=200-", 100), "bad");
  assert.equal(rangeIn(null, 100), null);
});

test("music site links give official players", () => {
  assert.equal(parseMusicLink("https://www.youtube.com/watch?v=dQw4w9WgXcQ").embed, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(parseMusicLink("https://youtu.be/dQw4w9WgXcQ").site, "youtube");
  assert.match(parseMusicLink("https://soundcloud.com/artist/track-name").embed, /^https:\/\/w\.soundcloud\.com\/player\/\?url=https%3A%2F%2Fsoundcloud\.com%2Fartist%2Ftrack-name/);
  assert.equal(parseMusicLink("https://open.spotify.com/intl-de/track/4uLU6hMCjMI75M1A2tKUQC").embed, "https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC");
  assert.equal(parseMusicLink("https://music.apple.com/us/album/some-album/1440857781?i=1440857782").embed, "https://embed.music.apple.com/us/album/some-album/1440857781?i=1440857782");
  assert.equal(parseMusicLink("https://audiomack.com/artist/song/my-song").embed, "https://audiomack.com/embed/artist/song/my-song");
  assert.equal(parseMusicLink("https://tidal.com/browse/track/12345678").embed, "https://embed.tidal.com/tracks/12345678");
  assert.equal(parseMusicLink("https://www.deezer.com/en/track/3135556").embed, "https://widget.deezer.com/widget/dark/track/3135556");
  assert.equal(parseMusicLink("https://www.instagram.com/reel/Cabc123XYZ/").embed, "https://www.instagram.com/reel/Cabc123XYZ/embed");
  const bc = parseMusicLink("https://someband.bandcamp.com/track/a-song");
  assert.equal(bc.site, "bandcamp");
  assert.equal(bc.embed, null);
  assert.equal(parseMusicLink("http://soundcloud.com/a/b"), null);
  assert.equal(parseMusicLink("https://evil.example/soundcloud.com/a/b"), null);
  assert.equal(parseMusicLink("https://soundcloud.com.evil.example/a/b"), null);
});

test("clip route sends only the clip bytes, never the key", async () => {
  const { build } = await import("rolldown");
  const { mkdirSync } = await import("node:fs");
  const { fileURLToPath, pathToFileURL } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
  const tmp = join(root, "node_modules", ".cache", "guess-test");
  mkdirSync(tmp, { recursive: true });
  const file = join(tmp, `game-${Date.now()}.mjs`);
  await build({ input: join(root, "src/game/routes.ts"), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
  const { handleGame } = await import(pathToFileURL(file).href);
  const data = new Uint8Array(1_000_000).map((_, i) => i % 251);
  const seen = [];
  const bucket = {
    async get(key, opts) {
      seen.push({ key, ...opts.range });
      const { offset, length } = opts.range;
      return { body: new Blob([data.slice(offset, offset + length)]).stream() };
    },
  };
  const fetcher = async (url, init) => {
    const body = JSON.parse(init.body);
    assert.match(body.p_ticket, /^[0-9]{10}\.[0-9a-f]{64}$/);
    return new Response(JSON.stringify({ key: "radio/" + "a".repeat(32) + ".mp3", bytes: 1_000_000, type: "audio/mpeg", duration_ms: 100_000, start_ms: 20_000, len_ms: 30_000 }));
  };
  const env = { RADIO: bucket, RADIO_UPLOAD_SECRET: "x".repeat(40) };
  const cfg = { supabaseUrl: "https://db.example", supabaseKey: "pk" };
  const id = "11111111-2222-4333-8444-555555555555";
  const res = await handleGame(new Request(`https://onus.social/api/game/clip/${id}.mp3`), env, cfg, fetcher);
  assert.equal(res.status, 200);
  const buf = new Uint8Array(await res.arrayBuffer());
  assert.equal(seen[0].offset, 200_000);
  assert.equal(buf.length, 306_000);
  assert.ok(!res.headers.get("content-disposition").includes("radio/"));
  const part = await handleGame(new Request(`https://onus.social/api/game/clip/${id}.mp3`, { headers: { range: "bytes=0-99" } }), env, cfg, fetcher);
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("content-range"), "bytes 0-99/306000");
  const bad = await handleGame(new Request(`https://onus.social/api/game/clip/not-an-id.mp3`), env, cfg, fetcher);
  assert.equal(bad.status, 404);
});
