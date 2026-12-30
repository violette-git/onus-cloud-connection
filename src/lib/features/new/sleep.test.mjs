// The sleep timer: the end time, the way down, the end of a song, and a page the browser slowed down.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SLEEP_FADE_MS, createSleepTimer, sleepLeftText, sleepLevel, sleepText } from "./sleep.ts";

/** A clock moved by hand, with one player on it. */
function bench() {
  const b = { t: 1_000_000, jobs: [], level: 1, on: true, paused: 0, levelAtPause: null, song: { key: "a", leftMs: 200_000 }, there: true };
  const player = {
    playing: () => b.on,
    song: () => b.song && { ...b.song },
    level: (v) => (b.level = v),
    pause: () => {
      b.on = false;
      b.paused++;
      b.levelAtPause = b.level;
    },
  };
  b.timer = createSleepTimer({
    target: () => (b.there ? player : null),
    now: () => b.t,
    setTimer: (fn, ms) => {
      const j = { fn, at: b.t + ms };
      b.jobs.push(j);
      return j;
    },
    clearTimer: (j) => (b.jobs = b.jobs.filter((x) => x !== j)),
  });
  /** Moves the clock. jump: the browser ran nothing in between. */
  b.go = (ms, jump = false) => {
    const end = b.t + ms;
    const step = (to) => {
      if (b.on && b.song?.leftMs != null) b.song.leftMs -= to - b.t;
      b.t = to;
    };
    if (jump) step(end);
    for (;;) {
      const next = b.jobs.filter((j) => j.at <= end).sort((x, y) => x.at - y.at)[0];
      if (!next) break;
      b.jobs = b.jobs.filter((j) => j !== next);
      if (next.at > b.t) step(next.at);
      next.fn();
    }
    if (b.t < end) step(end);
  };
  return b;
}

test("pauses at the end time, after going down for 20 seconds", () => {
  const b = bench();
  b.timer.set(15);
  assert.equal(b.timer.get().at, 1_000_000 + 900_000);
  b.go(900_000 - SLEEP_FADE_MS - 100);
  assert.equal(b.level, 1);
  b.go(10_100);
  assert.ok(b.level > 0.45 && b.level < 0.55, String(b.level));
  b.go(9_900);
  assert.ok(b.on && b.level < 0.02);
  b.go(200);
  assert.equal(b.paused, 1);
  assert.ok(b.levelAtPause < 0.02, "still quiet when it pauses");
  assert.equal(b.level, 1, "and back at the listener's own volume for the next play");
  assert.deepEqual(b.timer.get(), { at: null, endOfSong: false });
  assert.equal(b.jobs.length, 0);
});

test("a page that slept stops at once when it wakes up", () => {
  const b = bench();
  b.timer.set(15);
  b.go(3_600_000, true);
  assert.equal(b.paused, 1);
});

test("turning it off keeps the music on, at full volume", () => {
  const b = bench();
  b.timer.set(15);
  b.go(890_000);
  assert.ok(b.level < 1);
  b.timer.clear();
  assert.equal(b.level, 1);
  b.go(60_000);
  assert.equal(b.paused, 0);
});

test("more time while it goes down brings the sound back", () => {
  const b = bench();
  b.timer.set(15);
  b.go(890_000);
  b.timer.set((b.timer.get().at - b.t) / 60_000 + 10);
  assert.equal(b.level, 1);
  assert.equal(b.timer.get().at - b.t, 610_000);
});

test("ends quietly when nothing plays, and never starts or closes anything", () => {
  const b = bench();
  b.timer.set(15);
  b.on = false;
  b.go(901_000);
  assert.equal(b.paused, 0);
  assert.equal(b.timer.get().at, null);
});

test("the end of this song, before the next one is heard", () => {
  const b = bench();
  b.timer.endOfSong();
  assert.equal(b.timer.get().at, 1_200_000);
  b.go(199_000);
  assert.ok(b.on && b.level < 0.1);
  b.go(1_000);
  assert.equal(b.paused, 1);
  assert.deepEqual(b.timer.get(), { at: null, endOfSong: false });
});

test("skipping follows the new song; a song that gives way by itself ends it", () => {
  const b = bench();
  b.timer.endOfSong();
  b.go(5_000);
  b.song = { key: "b", leftMs: 100_000 };
  b.go(5_000);
  assert.equal(b.paused, 0);
  assert.ok(Math.abs(b.timer.get().at - (b.t + 95_000)) < 2_000);
  b.song.leftMs = 2_000;
  b.go(1_000);
  b.song = { key: "c", leftMs: 100_000 };
  b.go(1_000);
  assert.equal(b.paused, 1);
});

test("a page that slept past the end of the song does not play the next one through", () => {
  const b = bench();
  b.timer.endOfSong();
  b.t += 400_000;
  b.song = { key: "b", leftMs: 60_000 };
  b.timer.check();
  assert.equal(b.paused, 1);
});

test("the live stream, whose songs have no known end: soon after the next one is heard", () => {
  const b = bench();
  b.song = { key: "a", leftMs: null };
  b.timer.endOfSong();
  assert.deepEqual(b.timer.get(), { at: null, endOfSong: true });
  b.go(600_000);
  assert.equal(b.paused, 0);
  b.song = { key: "b", leftMs: null };
  b.go(2_500);
  assert.ok(b.on && b.level < 1);
  b.go(4_000);
  assert.equal(b.paused, 1);
  assert.equal(b.level, 1);
});

test("the end of a song is forgotten when nothing has played for a while", () => {
  const b = bench();
  b.timer.endOfSong();
  b.go(5_000);
  b.on = false;
  b.go(11 * 60_000);
  assert.deepEqual(b.timer.get(), { at: null, endOfSong: false });
});

test("words", () => {
  assert.equal(sleepLeftText(900_000), "15 min");
  assert.equal(sleepLeftText(899_000), "15 min");
  assert.equal(sleepLeftText(59_001), "1 min");
  assert.equal(sleepLeftText(12_000), "12 sec");
  assert.equal(sleepLeftText(90 * 60_000), "1 hr 30 min");
  assert.equal(sleepLeftText(3_600_000), "1 hr");
  assert.equal(sleepText({ at: 61_000, endOfSong: false }, 1_000), "in 1 min");
  assert.equal(sleepText({ at: 61_000, endOfSong: true }, 1_000), "at the end of this song");
  assert.equal(sleepText({ at: null, endOfSong: false }, 1_000), null);
  assert.equal(sleepLevel(10_000), 0.5);
  assert.equal(sleepLevel(60_000), 1);
});
