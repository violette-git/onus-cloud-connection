// Checks the pure parts of ONUS usage counts (trackCore.ts): the route pattern normalizer, the opt-out
// rule, the random browser id, field cleaning and the send queue's batching. Demo data only.
//
//   npm run test:track
import assert from "node:assert/strict";
import { test } from "node:test";
import { FLUSH_MS, MAX_BATCH, TrackQueue, cleanFields, isOptedOut, isOwnComputer, makeAnonId, normalizePath, referrerHost, validAnonId } from "./trackCore.ts";

const UUID = "0b8c3a2e-5f1d-4c7a-9e2b-1234567890ab";

test("normalizePath keeps route words and hides ids", () => {
  assert.equal(normalizePath("/"), "/");
  assert.equal(normalizePath(""), "/");
  assert.equal(normalizePath("/explore"), "/explore");
  assert.equal(normalizePath(`/songs/${UUID}`), "/songs/:id");
  assert.equal(normalizePath(`/songs/${UUID}/family`), "/songs/:id/family");
  assert.equal(normalizePath("/songs/new"), "/songs/new");
  assert.equal(normalizePath(`/collabs/${UUID}/edit`), "/collabs/:id/edit");
  assert.equal(normalizePath("/forum/123"), "/forum/:id");
  assert.equal(normalizePath("/me/song-files"), "/me/song-files");
  assert.equal(normalizePath("/admin/radio"), "/admin/radio");
});

test("normalizePath hides people and tokens", () => {
  assert.equal(normalizePath("/u/demo_creator"), "/u/:id");
  assert.equal(normalizePath("/u/someone/followers"), "/u/:id/followers");
  assert.equal(normalizePath("/inbox/demo_friend"), "/inbox/:id");
  assert.equal(normalizePath("/sealed/abcDEF123_-xyz"), "/sealed/:id");
  assert.equal(normalizePath("/sealed/short"), "/sealed/:id");
  assert.equal(normalizePath("/recipes/aB3dE5fG7hJ9kL1mN"), "/recipes/:id");
  assert.equal(normalizePath("/recipes/track2049x"), "/recipes/:id");
});

test("normalizePath keeps chat room slugs, drops query and hash, lowercases, caps length", () => {
  assert.equal(normalizePath("/chat/general"), "/chat/general");
  assert.equal(normalizePath("/radio?ch=heavy#x"), "/radio");
  assert.equal(normalizePath("/Explore"), "/explore");
  assert.equal(normalizePath("/this-page-does-not-exist-at-all"), "/:id");
  assert.equal(normalizePath("/help%20me"), "/:id");
  const long = normalizePath(`/${Array.from({ length: 40 }, () => "songs").join("/")}`);
  assert.ok(long.length <= 120);
});

test("referrerHost gives the host only, never the path, and skips this site", () => {
  assert.equal(referrerHost("https://www.google.com/search?q=onus"), "www.google.com");
  assert.equal(referrerHost("https://onus.social/songs/x", "onus.social"), undefined);
  assert.equal(referrerHost(""), undefined);
  assert.equal(referrerHost("not a url"), undefined);
});

test("opt-out: Do Not Track or the Settings switch means nothing is sent", () => {
  assert.equal(isOptedOut({ doNotTrack: "1" }), true);
  assert.equal(isOptedOut({ noTrack: "1" }), true);
  assert.equal(isOptedOut({ doNotTrack: "1", noTrack: "1" }), true);
  assert.equal(isOptedOut({ doNotTrack: "0", noTrack: null }), false);
  assert.equal(isOptedOut({ doNotTrack: "unspecified" }), false);
  assert.equal(isOptedOut({}), false);
});

test("a developer's or a test's own computer sends no counts and no errors", () => {
  assert.equal(isOwnComputer("localhost"), true);
  assert.equal(isOwnComputer("127.0.0.1"), true);
  assert.equal(isOwnComputer("onus.social"), false);
  assert.equal(isOwnComputer("app.onus.social"), false);
});

test("anon id: 22 url-safe characters that the server accepts", () => {
  let seed = 7;
  const rnd = (n) => Uint8Array.from({ length: n }, () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) & 255);
  const id = makeAnonId(rnd);
  assert.equal(id.length, 22);
  assert.match(id, /^[A-Za-z0-9_-]{22}$/);
  assert.ok(validAnonId(id));
  assert.equal(validAnonId("short"), false);
  assert.equal(validAnonId("has space in it ok"), false);
  assert.equal(validAnonId(null), false);
});

test("cleanFields drops bad song ids and props over 1 KB", () => {
  assert.deepEqual(cleanFields({ song_id: "nope" }), {});
  assert.deepEqual(cleanFields({ song_id: UUID, channel_id: "heavy" }), { song_id: UUID, channel_id: "heavy" });
  assert.deepEqual(cleanFields({ props: { big: "x".repeat(2000) } }), {});
  assert.deepEqual(cleanFields({ props: { via: "link" } }), { props: { via: "link" } });
  assert.deepEqual(cleanFields(undefined), {});
});

function fakeDeps() {
  const sent = [];
  const timers = new Map();
  let next = 1;
  return {
    sent,
    timers,
    deps: {
      send: (batch) => {
        sent.push(batch);
        return Promise.resolve();
      },
      setTimer: (fn, ms) => {
        const h = next++;
        timers.set(h, { fn, ms });
        return h;
      },
      clearTimer: (h) => timers.delete(h),
    },
    fire() {
      for (const [h, t] of [...timers]) {
        timers.delete(h);
        t.fn();
      }
    },
  };
}
const ev = (i) => ({ kind: "page_view", anon_id: "demoDemoDemoDemoDemo01", path: `/p${i}` });

test("queue waits 10 s, then sends what is queued in one batch", () => {
  const f = fakeDeps();
  const q = new TrackQueue(f.deps);
  q.push(ev(1));
  q.push(ev(2));
  assert.equal(f.sent.length, 0);
  assert.equal(f.timers.size, 1, "one timer, not one per event");
  assert.equal([...f.timers.values()][0].ms, FLUSH_MS);
  f.fire();
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].length, 2);
  assert.equal(q.size, 0);
});

test("queue sends at once at 25 events, in batches of at most 25", () => {
  const f = fakeDeps();
  const q = new TrackQueue(f.deps);
  for (let i = 0; i < MAX_BATCH; i++) q.push(ev(i));
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].length, MAX_BATCH);
  assert.equal(f.timers.size, 0, "the waiting timer is cleared by the flush");
  for (let i = 0; i < 3; i++) q.push(ev(i));
  assert.equal(f.timers.size, 1);
  q.flush();
  assert.equal(f.sent.length, 2);
  assert.equal(f.sent[1].length, 3);
});

test("queue flush on hide splits a long queue and never throws on send errors", () => {
  const sent = [];
  let calls = 0;
  const q = new TrackQueue({
    send: (b) => {
      calls++;
      sent.push(b.length);
      if (calls === 1) throw new Error("demo network down");
      return Promise.reject(new Error("demo rejected"));
    },
    setTimer: () => 1,
    clearTimer: () => undefined,
  });
  // push below the batch size so nothing sends early, then fill the queue past 25 by hand
  for (let i = 0; i < 24; i++) q.push(ev(i));
  q.flush();
  for (let i = 0; i < 24; i++) q.push(ev(i));
  assert.doesNotThrow(() => q.flush());
  assert.deepEqual(sent, [24, 24]);
  q.push(ev(1));
  q.clear();
  q.flush();
  assert.deepEqual(sent, [24, 24], "cleared events are never sent");
});
