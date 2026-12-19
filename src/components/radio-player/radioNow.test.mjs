// Checks the pure parts of the site-wide radio player (radioNow.ts): the Radio route test, the now
// playing fields for the stream and the shared clock, and when the mini player shows. Demo data only.
//
//   node --experimental-strip-types --no-warnings src/components/radio-player/radioNow.test.mjs
import assert from "node:assert/strict";
import { NOTHING_ON, clockNowInfo, isRadioPath, sameNow, showMiniPlayer, streamFallbackTitle, streamNowInfo } from "./radioNow.ts";

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e?.stack ?? e}`);
  }
}

const A = "11111111-1111-4111-8111-111111111111";

test("radio path", () => {
  assert.equal(isRadioPath("/radio"), true);
  assert.equal(isRadioPath("/radio/"), true);
  assert.equal(isRadioPath("/admin/radio"), false);
  assert.equal(isRadioPath("/radios"), false);
  assert.equal(isRadioPath("/"), false);
});

test("mini player shows off the radio page only, once engaged", () => {
  assert.equal(showMiniPlayer(true, "/explore"), true);
  assert.equal(showMiniPlayer(true, "/radio"), false);
  assert.equal(showMiniPlayer(false, "/explore"), false);
  assert.equal(showMiniPlayer(true, "/admin/radio"), true);
});

test("stream song with a handle", () => {
  const info = streamNowInfo({ kind: "song", song_id: A, title: "Demo Song A", artist: null, handle: "demo_creator" }, true);
  assert.deepEqual(info, { songId: A, title: "Demo Song A", artist: "@demo_creator", playing: true });
});

test("stream host break uses its credit and a fallback title", () => {
  const info = streamNowInfo({ kind: "voice", song_id: null, title: null, artist: "Hosts, voiced by elevenlabs.io", handle: null }, false);
  assert.deepEqual(info, { songId: null, title: "On the mic", artist: "Hosts, voiced by elevenlabs.io", playing: false });
  assert.equal(streamFallbackTitle("live"), "Live on air");
  assert.equal(streamFallbackTitle("song"), "The ONUS stream");
});

test("stream with nothing known yet", () => {
  assert.deepEqual(streamNowInfo(null, true), { ...NOTHING_ON, playing: true });
});

test("clock song", () => {
  const song = { track: { song_id: A, title: "Demo song: Porch Light", handle: null } };
  assert.deepEqual(clockNowInfo(song, true, true), { songId: A, title: "Demo song: Porch Light", artist: null, playing: true });
  assert.equal(clockNowInfo(song, true, false).playing, false, "off air is not playing");
  assert.equal(clockNowInfo(song, false, true).playing, false, "paused is not playing");
  assert.deepEqual(clockNowInfo(null, false, false), NOTHING_ON);
});

test("sameNow compares all four fields", () => {
  const a = { songId: A, title: "x", artist: "@y", playing: true };
  assert.equal(sameNow(a, { ...a }), true);
  assert.equal(sameNow(a, { ...a, playing: false }), false);
  assert.equal(sameNow(a, { ...a, title: "z" }), false);
  assert.equal(sameNow(a, { ...a, songId: null }), false);
  assert.equal(sameNow(a, { ...a, artist: null }), false);
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  console.error(`\n${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`radio player: ${passed} passed`);
