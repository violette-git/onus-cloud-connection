// The listening history: only seconds that really sounded, one entry per listen, and nothing odd sent.
import assert from "node:assert/strict";
import { test } from "node:test";
import { WAIT_MOST, finish, fromPhone, heardFor, minutesText, readHistory, readOpen, readWaiting, step } from "./heard.ts";

const A = "00000000-0000-4000-8000-000000000701";
const B = "00000000-0000-4000-8000-000000000702";
const T = Date.parse("2026-12-26T20:00:00Z");
const alone = (song) => ({ song, channel: "" });
const radio = (song, channel = "beats") => ({ song, channel });

/** Plays a list of [what sounds, for how many seconds], looking every five seconds. */
function listen(parts, start = T) {
  let now = start;
  let last = null;
  let open = null;
  const done = [];
  for (const [on, seconds] of parts)
    for (let s = 0; s <= seconds; s += 5) {
      const r = step(open, on, heardFor(last, on, now), now);
      open = r.open;
      done.push(...r.done);
      last = { on, at: now };
      now += 5000;
    }
  return { open, done, now };
}

test("a song and the next one", () => {
  const r = listen([[alone(A), 100], [alone(B), 60]]);
  assert.deepEqual(r.done, [{ song: A, channel: "", seconds: 100, at: T }]);
  assert.equal(finish(r.open)[0].seconds, 60);
});

test("a pause adds nothing, and a short one goes on as the same listen", () => {
  const r = listen([[alone(A), 60], [null, 40], [alone(A), 30]]);
  assert.equal(r.done.length, 0);
  assert.equal(r.open.seconds, 90);
});

test("a long quiet ends the listen", () => {
  const r = listen([[alone(A), 60], [null, 200], [alone(A), 30]]);
  assert.equal(r.done.length, 1);
  assert.equal(r.done[0].seconds, 60);
  assert.equal(r.open.seconds, 30);
});

test("the same song on a station and on its own are two listens", () => {
  const r = listen([[radio(A), 30], [alone(A), 30], [radio(A, "drift"), 30]]);
  assert.deepEqual(r.done.map((d) => d.channel), ["beats", ""]);
});

test("a song passed by is not a song heard", () => {
  assert.deepEqual(listen([[alone(A), 5], [alone(B), 60]]).done, []);
  assert.deepEqual(finish(null), []);
});

test("a device that slept did not listen", () => {
  const on = alone(A);
  assert.equal(heardFor({ on, at: T }, on, T + 8 * 3_600_000), 75_000);
  const r = step({ ...on, seconds: 60, at: T, seen: T }, on, 0, T + 8 * 3_600_000);
  assert.equal(r.done[0].seconds, 60);
  assert.equal(r.open.seconds, 0);
  assert.equal(heardFor({ on, at: T }, on, T - 5000), 0);
  assert.equal(heardFor(null, on, T), 0);
});

test("a song on repeat all night is handed over by the hour", () => {
  const r = listen([[alone(A), 7300]]);
  assert.deepEqual(r.done.map((d) => d.seconds), [3600, 3600]);
});

test("what waits on the device is read with care", () => {
  const ok = { song: A, channel: "beats", seconds: 31.6, at: T };
  assert.deepEqual(readWaiting(JSON.stringify([ok, { song: "x" }, null, { ...ok, seconds: 4 }, { ...ok, at: T - 15 * 86_400_000 }]), T), [{ ...ok, seconds: 32 }]);
  assert.deepEqual(readWaiting("[{", T), []);
  assert.deepEqual(readWaiting(null, T), []);
  assert.equal(readWaiting(JSON.stringify(Array(900).fill(ok)), T).length, WAIT_MOST);
  assert.equal(readOpen("{}"), null);
  assert.equal(readOpen(null), null);
  assert.equal(readOpen(JSON.stringify({ ...ok, seen: T })).song, A);
});

test("the phone's log reads the same", () => {
  assert.deepEqual(fromPhone([{ songId: A, channel: null, seconds: 40, at: T }, { songId: B, channel: "onus", seconds: 200, at: T }, { songId: "radio", seconds: 50, at: T }]), [
    { song: A, channel: "", seconds: 40, at: T },
    { song: B, channel: "onus", seconds: 200, at: T },
  ]);
  assert.deepEqual(fromPhone(undefined), []);
});

test("the summary in words", () => {
  assert.equal(minutesText(0), "Under a minute");
  assert.equal(minutesText(42), "42 min");
  assert.equal(minutesText(120), "2 h");
  assert.equal(minutesText(134), "2 h 14 min");
  assert.equal(readHistory(null), null);
  assert.equal(readHistory({}), null);
  assert.deepEqual(readHistory({ on_since: null }), { on_since: null, kept: false, minutes: 0, songs: 0, days: 0, top_songs: [], top_channels: [] });
});
