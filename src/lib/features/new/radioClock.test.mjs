// The radio's clock on a listener's device: a slow answer must not move it, and a song is never moved for a few seconds.
import assert from "node:assert/strict";
import { test } from "node:test";
import { registerHooks } from "node:module";
// radioClock.ts names its neighbour without an ending, as the site's own build allows.
registerHooks({ resolve: (name, ctx, next) => next(name === "./radioChannels" ? "./radioChannels.ts" : name, ctx) });
const { estimateSkew, settleClock, startSecond, TOO_FAR_S } = await import("../radioClock.ts");

/** One answer: the server's clock is `skew` ahead, the way there takes `up`, the work `work` and the way back `down` ms. */
const ask = (at, skew, up, work, down) => {
  const got = at + up + work + down;
  return { skewMs: estimateSkew(at + up + work + skew, at, got), slackMs: (up + work + down) / 2, at: got };
};

test("a slow answer alone is seconds off, and it used to move the song", () => {
  const slow = ask(0, 500, 40, 4400, 40);
  assert.ok(slow.skewMs - 500 > 2000, `off by ${slow.skewMs - 500} ms`);
});

test("after a quick answer, slow ones change nothing", () => {
  let clock = settleClock(null, ask(0, 500, 40, 60, 40));
  const first = clock.skewMs;
  for (let i = 1; i < 120; i++) clock = settleClock(clock, ask(i * 60_000, 500, 40, i % 5 ? 300 : 4400, 40 + (i % 7) * 200));
  // A device's own clock may wander, so after many minutes a middling answer may take over: a quarter second at most.
  assert.ok(Math.abs(clock.skewMs - first) < 250, `moved by ${clock.skewMs - first} ms`);
  assert.ok(Math.abs(clock.skewMs - 500) < 250);
});

test("a slow first answer is put right by the first quick one", () => {
  let clock = settleClock(null, ask(0, -200, 800, 2500, 100));
  assert.ok(Math.abs(clock.skewMs + 200) > 1000);
  clock = settleClock(clock, ask(60_000, -200, 30, 50, 30));
  assert.ok(Math.abs(clock.skewMs + 200) < 60);
});

test("a changed clock on the device is noticed at once", () => {
  let clock = settleClock(null, ask(0, 500, 40, 60, 40));
  clock = settleClock(clock, ask(60_000, 3_600_500, 40, 60, 40));
  assert.ok(Math.abs(clock.skewMs - 3_600_500) < 60);
});

test("a song that just came on plays from its first note", () => {
  assert.equal(startSecond(0.6), 0);
  assert.equal(startSecond(2.9), 0);
  assert.equal(startSecond(61), 61);
  assert.ok(TOO_FAR_S >= 8);
});
