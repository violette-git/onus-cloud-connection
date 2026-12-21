// Checks the stream's /now reader and the "what is playing right now" pick (src/lib/features/streamNow.ts):
// the title follows the program time of the audio, not the newest /now answer. All data is demo data.
//
//   npm run test:stream-sync
import assert from "node:assert/strict";
import { parseStreamNow, pickHistoryEntry, streamShowing } from "../src/lib/features/streamNow.ts";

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
const B = "22222222-2222-4222-8222-222222222222";
const T0 = 1_766_000_000_000;
const history = [
  { kind: "song", song_id: A, title: "Demo Song A", artist: null, started_at: T0 },
  { kind: "voice", song_id: "host-break-7", title: "Host break", artist: "Hosts, voiced by elevenlabs.io", started_at: T0 + 180_000 },
  { kind: "song", song_id: B, title: "Demo Song B", artist: null, started_at: T0 + 200_000 },
];
const body = {
  fresh: true,
  kind: "song",
  song_id: B,
  title: "Demo Song B",
  handle: "demo_maker",
  segment_seconds: 2,
  history,
};

test("parse: older /now without history still works", () => {
  const n = parseStreamNow({ fresh: true, song_id: A, title: "Demo Song A", handle: "demo_maker" });
  assert.equal(n.fresh, true);
  assert.equal(n.kind, "song");
  assert.equal(n.song_id, A);
  assert.deepEqual(n.history, []);
  assert.equal(n.segment_seconds, null);
  const s = streamShowing(n, T0 + 5000);
  assert.equal(s.title, "Demo Song A");
  assert.equal(s.handle, "demo_maker");
});

test("parse: history entries, kinds, song ids and segment_seconds", () => {
  const n = parseStreamNow(body);
  assert.equal(n.segment_seconds, 2);
  assert.equal(n.history.length, 3);
  assert.equal(n.history[1].kind, "voice");
  assert.equal(n.history[1].song_id, null, "a host break never links to a song");
  assert.equal(n.history[1].artist, "Hosts, voiced by elevenlabs.io");
  assert.equal(n.history[2].song_id, B);
  assert.equal(parseStreamNow({ kind: "live" }).kind, "live");
  assert.equal(parseStreamNow({ kind: "bogus" }).kind, "song");
});

test("parse: junk history is dropped, kept sorted, capped at 8", () => {
  const junk = [null, 5, "x", { title: "no time" }, { started_at: "soon" }, { started_at: -1 }];
  const many = Array.from({ length: 12 }, (_, i) => ({ kind: "song", song_id: A, title: `S${i}`, started_at: T0 + (11 - i) * 1000 }));
  const n = parseStreamNow({ history: [...junk, ...many] });
  assert.equal(n.history.length, 8);
  for (let i = 1; i < n.history.length; i++) assert.ok(n.history[i].started_at > n.history[i - 1].started_at);
  assert.equal(n.history.at(-1).title, "S0");
  assert.deepEqual(parseStreamNow({ history: "nope" }).history, []);
  assert.equal(parseStreamNow({ segment_seconds: -2 }).segment_seconds, null);
  assert.equal(parseStreamNow(null).fresh, false);
});

test("pick: the entry on air at the playing time", () => {
  const h = parseStreamNow(body).history;
  assert.equal(pickHistoryEntry(h, T0 + 10_000).title, "Demo Song A");
  assert.equal(pickHistoryEntry(h, T0 + 180_000).title, "Host break", "the exact start counts");
  assert.equal(pickHistoryEntry(h, T0 + 199_999).title, "Host break");
  assert.equal(pickHistoryEntry(h, T0 + 500_000).title, "Demo Song B");
});

test("pick: before every entry gives the oldest; no time or no history gives null", () => {
  const h = parseStreamNow(body).history;
  assert.equal(pickHistoryEntry(h, T0 - 60_000).title, "Demo Song A");
  assert.equal(pickHistoryEntry(h, null), null);
  assert.equal(pickHistoryEntry(h, Number.NaN), null);
  assert.equal(pickHistoryEntry([], T0), null);
});

test("pick: unsorted input still picks the right one", () => {
  const h = [...parseStreamNow(body).history].reverse();
  assert.equal(pickHistoryEntry(h, T0 + 190_000).title, "Host break");
});

test("showing: a skip shows the old song until the audio reaches the new one", () => {
  const n = parseStreamNow(body);
  // /now already says Demo Song B, but the listener is still hearing the host break.
  const s1 = streamShowing(n, T0 + 195_000);
  assert.equal(s1.kind, "voice");
  assert.equal(s1.title, "Host break");
  assert.equal(s1.song_id, null);
  assert.equal(s1.handle, null);
  const s2 = streamShowing(n, T0 + 201_000);
  assert.equal(s2.title, "Demo Song B");
  assert.equal(s2.song_id, B);
  assert.equal(s2.handle, "demo_maker", "the top-level handle is borrowed for the same song");
  const s3 = streamShowing(n, T0 + 1000);
  assert.equal(s3.handle, null, "no handle borrowed for a different song");
});

test("showing: no program time yet uses the top-level fields", () => {
  const s = streamShowing(parseStreamNow(body), null);
  assert.equal(s.title, "Demo Song B");
  assert.equal(s.handle, "demo_maker");
});

test("now: channel and block from the deck (channels format v1)", () => {
  const n = parseStreamNow({ fresh: true, channel: "ONUS", block: { id: "late_night", name: "Late Night", ends_ms: T0 } });
  assert.equal(n.channel, "onus");
  assert.deepEqual(n.block, { id: "late_night", name: "Late Night", ends_ms: T0 });
  const old = parseStreamNow({ fresh: true });
  assert.equal(old.channel, null);
  assert.equal(old.block, null);
  assert.equal(parseStreamNow({ block: { id: "x" } }).block, null);
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`stream-sync: ${passed} passed`);
