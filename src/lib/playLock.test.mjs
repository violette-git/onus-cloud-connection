// One sound at a time: the play lock and the YouTube/Vimeo message reader.
//   npm run test:play-lock
import assert from "node:assert/strict";
import { test } from "node:test";
import { createPlayLock, installMediaLock } from "./playLock.ts";
import { embedHelloMessages, embedOriginOk, embedPauseMessage, readEmbedMessage } from "./embedMessages.ts";

function counter() {
  const n = { count: 0 };
  return [n, () => (n.count += 1)];
}

test("claiming stops every other player, not the one claiming", () => {
  const lock = createPlayLock();
  const [radio, stopRadio] = counter();
  const [song, stopSong] = counter();
  const [video, stopVideo] = counter();
  lock.register("radio", stopRadio);
  lock.register("song", stopSong);
  lock.register("video", stopVideo);
  lock.claim("song");
  assert.equal(lock.owner(), "song");
  assert.equal(song.count, 0);
  assert.equal(radio.count, 1);
  assert.equal(video.count, 1);
  lock.claim("radio");
  assert.equal(lock.owner(), "radio");
  assert.equal(song.count, 1);
  assert.equal(radio.count, 1);
});

test("release clears only its own claim; re-claim works", () => {
  const lock = createPlayLock();
  lock.register("a", () => {});
  lock.register("b", () => {});
  lock.claim("a");
  lock.release("b");
  assert.equal(lock.owner(), "a");
  lock.release("a");
  assert.equal(lock.owner(), null);
  lock.claim("a");
  assert.equal(lock.owner(), "a");
});

test("unregistered players are not stopped; a broken stop does not block the rest", () => {
  const lock = createPlayLock();
  const [gone, stopGone] = counter();
  const [kept, stopKept] = counter();
  const off = lock.register("gone", stopGone);
  lock.register("broken", () => {
    throw new Error("demo");
  });
  lock.register("kept", stopKept);
  off();
  lock.claim("new");
  assert.equal(gone.count, 0);
  assert.equal(kept.count, 1);
});

test("unregistering the owner clears the lock, and subscribers hear owner changes", () => {
  const lock = createPlayLock();
  const seen = [];
  lock.subscribe((o) => seen.push(o));
  const off = lock.register("a", () => {});
  lock.claim("a");
  off();
  assert.equal(lock.owner(), null);
  assert.deepEqual(seen, ["a", null]);
});

test("a claim in another tab stops this tab's players", () => {
  const handlers = [];
  const sent = [];
  const busA = { postMessage: (m) => sent.push(m), addEventListener: () => {} };
  const busB = { postMessage: () => {}, addEventListener: (_t, fn) => handlers.push(fn) };
  const tabA = createPlayLock({ bus: busA, tabId: "A" });
  const tabB = createPlayLock({ bus: busB, tabId: "B" });
  const [radioB, stopRadioB] = counter();
  tabB.register("radio", stopRadioB);
  tabB.claim("radio");
  tabA.claim("song");
  assert.equal(sent.length, 1);
  handlers.forEach((fn) => fn({ data: sent[0] }));
  assert.equal(radioB.count, 1);
  assert.equal(tabB.owner(), null);
  // Its own echo is ignored.
  handlers.forEach((fn) => fn({ data: { type: "onus-play-claim", tab: "B" } }));
  assert.equal(radioB.count, 1);
});

test("media elements claim on play, leave on pause, and the radio's own elements are skipped", () => {
  const listeners = {};
  const doc = {
    addEventListener: (type, fn) => ((listeners[type] ??= []).push(fn)),
    removeEventListener: (type, fn) => (listeners[type] = (listeners[type] ?? []).filter((f) => f !== fn)),
  };
  const fire = (type, target) => (listeners[type] ?? []).forEach((fn) => fn({ target }));
  const el = (radio = false) => {
    const e = { paused: true, pauses: 0, pause() { this.paused = true; this.pauses += 1; }, hasAttribute: (a) => radio && a === "data-onus-radio" };
    return e;
  };
  const lock = createPlayLock();
  const [radio, stopRadio] = counter();
  lock.register("radio", stopRadio);
  const undo = installMediaLock(doc, lock);
  const one = el();
  const two = el();
  fire("play", one);
  assert.equal(radio.count, 1);
  assert.equal(lock.owner()?.startsWith("media-"), true);
  fire("play", two);
  assert.equal(one.pauses, 1);
  fire("pause", one);
  fire("pause", two);
  assert.equal(lock.owner(), null);
  fire("play", el(true));
  assert.equal(lock.owner(), null);
  undo();
  fire("play", one);
  assert.equal(lock.owner(), null);
});

test("YouTube and Vimeo messages", () => {
  assert.equal(readEmbedMessage("youtube", JSON.stringify({ event: "onStateChange", info: 1 })), "playing");
  assert.equal(readEmbedMessage("youtube", JSON.stringify({ event: "onStateChange", info: 2 })), "stopped");
  assert.equal(readEmbedMessage("youtube", JSON.stringify({ event: "infoDelivery", info: { playerState: 1 } })), "playing");
  assert.equal(readEmbedMessage("youtube", JSON.stringify({ event: "infoDelivery", info: { currentTime: 3 } })), null);
  assert.equal(readEmbedMessage("youtube", JSON.stringify({ event: "onReady" })), "ready");
  assert.equal(readEmbedMessage("youtube", "not json"), null);
  assert.equal(readEmbedMessage("vimeo", { event: "play" }), "playing");
  assert.equal(readEmbedMessage("vimeo", JSON.stringify({ event: "ended" })), "stopped");
  assert.equal(readEmbedMessage("vimeo", JSON.stringify({ event: "ready" })), "ready");
  assert.equal(embedOriginOk("youtube", "https://www.youtube-nocookie.com"), true);
  assert.equal(embedOriginOk("youtube", "https://evil.example"), false);
  assert.equal(embedOriginOk("vimeo", "https://player.vimeo.com"), true);
  assert.deepEqual(JSON.parse(embedPauseMessage("youtube", "y1")), { event: "command", func: "pauseVideo", args: [], id: "y1", channel: "widget" });
  assert.deepEqual(JSON.parse(embedPauseMessage("vimeo", "v1")), { method: "pause" });
  assert.equal(embedHelloMessages("vimeo", "v1").length, 3);
  assert.equal(JSON.parse(embedHelloMessages("youtube", "y1")[0]).event, "listening");
});
