// Pure parts of the cloud host breaks in the player: when to ask, when to play, how much to duck.
//   node --experimental-strip-types --no-warnings src/components/radio-player/hostBreak.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { dbToGain, hostBreakUrl, shouldAsk, shouldPlay, DUCK_DB, HOSTS_CREDIT } from "./hostBreak.ts";

test("duck is about -12 dB (a quarter of the level)", () => {
  assert.equal(DUCK_DB, -12);
  assert.ok(Math.abs(dbToGain(-12) - 0.251) < 0.001);
  assert.equal(dbToGain(0), 1);
});

test("one URL per item, naming channel, track and start", () => {
  assert.equal(hostBreakUrl("drift", "11111111-1111-4111-8111-111111111111", 1766300000000.4), "/radio/host-break?ch=drift&item=11111111-1111-4111-8111-111111111111&at=1766300000000");
});

test("ask only near the start of a song", () => {
  assert.equal(shouldAsk(0.5), true);
  assert.equal(shouldAsk(4), true);
  assert.equal(shouldAsk(30), false);
  assert.equal(shouldAsk(Number.NaN), false);
});

test("play only if still early and the break fits", () => {
  assert.equal(shouldPlay(3, 15, 180), true);
  assert.equal(shouldPlay(12, 15, 180), false, "arrived too late");
  assert.equal(shouldPlay(2, 30, 180), false, "break too long");
  assert.equal(shouldPlay(2, 15, 16), false, "song too short");
});

test("credit text", () => {
  assert.equal(HOSTS_CREDIT, "Hosts voiced by ElevenLabs");
});
