// Which songs can play in the bar with their own site's player, and with what address (src/lib/embedPlay.ts).
//   npm run test:embed-play
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "embed-play-test");
mkdirSync(tmp, { recursive: true });
const file = join(tmp, `embed-${Date.now()}.mjs`);
await build({ input: join(root, "src/lib/embedPlay.ts"), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
const { embedOf, linkEmbed, SUNO_BAR } = await import(pathToFileURL(file).href);

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
const song = (x) => ({ id: "s1", title: "Demo", suno_url: null, suno_song_id: null, made_with: "suno", source_url: null, ...x });

test("a Suno song opens Suno's own player and asks it to start", () => {
  const e = embedOf(song({ suno_url: `https://suno.com/song/${ID}`, suno_song_id: ID }));
  assert.equal(e.src, `https://suno.com/embed/${ID}?autoplay=1`);
  assert.equal(e.songId, "s1");
  assert.equal(e.height, SUNO_BAR);
  assert.equal(e.sandbox, false);
});
test("the id is read from the link when the song has none saved", () => {
  assert.equal(embedOf(song({ suno_url: `https://suno.com/song/${ID}` })).key, `suno:${ID}`);
  assert.equal(embedOf(song({ suno_url: `https://suno.com/song/${ID}`, made_with: undefined })).key, `suno:${ID}`);
});
test("a short Suno link has no id, so its page opens instead", () => assert.equal(embedOf(song({ suno_url: "https://suno.com/s/abc123" })), null));
test("Udio songs stay links", () => assert.equal(embedOf(song({ made_with: "udio", source_url: "https://www.youtube.com/watch?v=jNQXAC9IVRw" })), null));
test("no link, no player", () => assert.equal(embedOf(song({ made_with: "other" })), null));

const start = (url) => { const e = linkEmbed(url, "Demo", null); return e && new URL(e.src).searchParams; };
test("YouTube, SoundCloud and Deezer are asked to start", () => {
  assert.equal(start("https://www.youtube.com/watch?v=jNQXAC9IVRw").get("autoplay"), "1");
  assert.equal(start("https://soundcloud.com/demo/track").get("auto_play"), "true");
  assert.equal(start("https://soundcloud.com/demo/track").getAll("auto_play").length, 1);
  assert.equal(start("https://www.deezer.com/track/12345").get("autoplay"), "true");
});
test("YouTube's picture keeps the size YouTube asks for", () => assert.ok(linkEmbed("https://youtu.be/jNQXAC9IVRw", "Demo", null).height >= 200));
test("tall players stay on their own page", () => {
  assert.equal(linkEmbed("https://www.instagram.com/reel/abcde12345", "Demo", null), null);
  assert.equal(linkEmbed("https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC", "Demo", null), null);
});
