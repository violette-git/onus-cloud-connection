// Pure parts of the AI hosts in the player: which line to fetch, when to speak, how much to duck.
//   node --experimental-strip-types --no-warnings src/components/radio-player/hostBreak.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { breath, canTurnDown, dbToGain, HostSpeaker, hostBreakUrl, lineToFetch, planHandover, tagFits, DUCK_DB, HOSTS_CREDIT, UNDER_LEVEL } from "./hostBreak.ts";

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

test("the next song comes in two seconds before the host is done", () => {
  // 8 seconds of break, 5 of talk: the song is due 3 seconds into the line, so the clock moves on by 5.
  assert.equal(planHandover({ leftMs: 8000, breakMs: 8000, lineMs: 5000, canFade: true }), 5000);
  assert.equal(planHandover({ leftMs: 8000, breakMs: 8000, lineMs: 5000, canFade: false }), 3000, "an iPhone waits for the last word");
  assert.equal(planHandover({ leftMs: 5000, breakMs: 6000, lineMs: 8500, canFade: true }), -1500, "a long line: the song waits");
  assert.equal(planHandover({ leftMs: 2000, breakMs: 8000, lineMs: 9000, canFade: true }), null, "joined late");
  assert.equal(planHandover({ leftMs: 200, breakMs: 8000, lineMs: 1000, canFade: true }), null, "the break is over");
  assert.equal(planHandover({ leftMs: 30000, breakMs: 30000, lineMs: 26000, canFade: true }), null, "not a host line");
  assert.equal(planHandover({ leftMs: 8000, breakMs: 8000, lineMs: 0, canFade: true }), null);
  assert.ok(planHandover({ leftMs: 2400, breakMs: 2500, lineMs: 1000, canFade: true }) < 2400, "the song never comes before the host");
});

test("a listener stays within a few seconds of the station, hour after hour", () => {
  let ahead = 14_000; // tuned in at the start of a long break
  let worst = 0;
  let silent = 0;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 400; i++) {
    const line = 2500 + rnd() * 9000;
    const plan = Math.max(2500, line * (0.85 + rnd() * 0.3) - 500); // the database guesses the length within 15 percent
    const left = plan - breath(ahead, plan);
    const move = planHandover({ leftMs: left, breakMs: plan, lineMs: line, canFade: true });
    if (move !== null) ahead += move;
    else silent++;
    if (i > 15) worst = Math.max(worst, Math.abs(ahead));
  }
  assert.ok(worst < 8000, `up to ${Math.round(worst)} ms off`);
  assert.equal(silent, 0, "every line is said");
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

test("the next song rises from silence under the last words, then to full", async () => {
  const levels = [];
  let ended;
  let now = 10;
  globalThis.window = {
    AudioContext: class {
      state = "running";
      destination = {};
      get currentTime() { return now; }
      decodeAudioData = async () => ({ duration: 5 });
      createBufferSource = () => ({ connect: (x) => x, start() { ended = this; }, stop() {} });
      createGain = () => ({ gain: { value: 1 }, connect: (x) => x });
    },
  };
  const s = new HostSpeaker((l) => levels.push(l));
  s.rise();
  assert.equal(levels.length, 0, "nobody talks: the song starts as it is");
  s.unlock();
  await s.play(new ArrayBuffer(8), 80, () => true, false);
  now = 14.6;
  s.rise();
  assert.equal(levels[0], 0);
  await new Promise((r) => setTimeout(r, 520));
  assert.ok(Math.abs(levels.at(-1) - UNDER_LEVEL) < 0.01, `under the words at ${levels.at(-1)}`);
  ended.onended();
  await new Promise((r) => setTimeout(r, 1080));
  assert.equal(levels.at(-1), 1);
  assert.ok(levels.every((l, i) => i === 0 || l >= levels[i - 1]), "never down again");
  delete globalThis.window;
});

test("listeners are told the hosts are AI", () => {
  assert.match(HOSTS_CREDIT, /AI voices/);
});
