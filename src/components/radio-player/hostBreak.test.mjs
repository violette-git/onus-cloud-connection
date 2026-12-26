// Pure parts of the AI hosts in the player: which line to fetch, when to speak, how much to duck.
//   node --experimental-strip-types --no-warnings src/components/radio-player/hostBreak.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { canTurnDown, dbToGain, HostSpeaker, hostBreakUrl, lineFits, lineToFetch, tagFits, DUCK_DB, HOSTS_CREDIT } from "./hostBreak.ts";

test("duck is about -12 dB (a quarter of the level)", () => {
  assert.equal(DUCK_DB, -12);
  assert.ok(Math.abs(dbToGain(-12) - 0.251) < 0.001);
  assert.equal(dbToGain(0), 1);
});

test("one URL per item and part", () => {
  assert.equal(hostBreakUrl("drift", "11111111-1111-4111-8111-111111111111", 1766300000000.4, "line"), "/radio/host-break?ch=drift&item=11111111-1111-4111-8111-111111111111&at=1766300000000&part=line");
  assert.match(hostBreakUrl("a b", "x", 1, "tag"), /ch=a%20b&.*part=tag$/);
});

test("fetches the break on now, or the next one once it is close", () => {
  const items = [
    { id: 1, kind: "song", starts_ms: 0, ends_ms: 180_000 },
    { id: 2, kind: "host", starts_ms: 180_000, ends_ms: 188_000 },
    { id: 3, kind: "song", starts_ms: 188_000, ends_ms: 300_000 },
    { id: 4, kind: "host", starts_ms: 300_000, ends_ms: 306_000 },
  ];
  assert.equal(lineToFetch(items, 10_000), null, "too early");
  assert.equal(lineToFetch(items, 140_000)?.id, 2);
  assert.equal(lineToFetch(items, 183_000)?.id, 2, "tuned in during the break");
  assert.equal(lineToFetch(items, 189_000), null);
  assert.equal(lineToFetch(items, 260_000)?.id, 4);
  assert.equal(lineToFetch([], 0), null);
});

test("a line may run a little into the song, not more", () => {
  assert.equal(lineFits(8, 5), true);
  assert.equal(lineFits(8, 10.5), true);
  assert.equal(lineFits(4, 9), false, "joined late");
  assert.equal(lineFits(0.2, 1), false, "the break is over");
  assert.equal(lineFits(30, 26), false, "not a host line");
  assert.equal(lineFits(8, 0), false);
});

test("the second host only speaks early in a song that is long enough", () => {
  assert.equal(tagFits(1, 3, 180), true);
  assert.equal(tagFits(9, 3, 180), false, "too late");
  assert.equal(tagFits(1, 3, 6), false, "short song");
  assert.equal(tagFits(Number.NaN, 3, 180), false);
});

test("a device whose volume cannot be changed (iPhone) is noticed, and the volume is left as it was", () => {
  const normal = { volume: 0.8 };
  assert.equal(canTurnDown(normal), true);
  assert.equal(normal.volume, 0.8);
  const iphone = { get volume() { return 1; }, set volume(_v) {} };
  assert.equal(canTurnDown(iphone), false);
});

test("the song goes down under a host and always comes back to full", async () => {
  const levels = [];
  let ended;
  globalThis.window = {
    AudioContext: class {
      state = "running";
      destination = {};
      decodeAudioData = async () => ({ duration: 2 });
      createBufferSource = () => ({ connect: (x) => x, start() { ended = this; }, stop() {} });
      createGain = () => ({ gain: { value: 1 }, connect: (x) => x });
    },
  };
  const s = new HostSpeaker((l) => levels.push(l));
  assert.equal(await s.play(new ArrayBuffer(8), 80, () => true, true), false, "nothing before the tap");
  s.unlock();
  assert.equal(await s.play(new ArrayBuffer(8), 80, () => false, true), false, "does not fit");
  assert.equal(await s.play(new ArrayBuffer(8), 80, () => true, true), true);
  assert.equal(s.talking(), true);
  await new Promise((r) => setTimeout(r, 560));
  assert.ok(Math.abs(levels.at(-1) - 0.251) < 0.01, `down to ${levels.at(-1)}`);
  ended.onended();
  assert.equal(s.talking(), false);
  await new Promise((r) => setTimeout(r, 1080));
  assert.equal(levels.at(-1), 1);
  delete globalThis.window;
});

test("listeners are told the hosts are AI", () => {
  assert.match(HOSTS_CREDIT, /AI voices/);
});
