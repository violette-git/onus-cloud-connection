// Checks the pure parts of ONUS Radio channels and time blocks (radioChannels.ts): reading the lineup,
// choosing a channel (unknown ids fall back to the flagship), the block on air in Central time, today's
// schedule, and the words for times. Demo data only.
//
//   npm run test:channels
import assert from "node:assert/strict";
import {
  FLAGSHIP_CHANNEL,
  blockAt,
  blocksForDay,
  currentBlock,
  genreListText,
  nextBlockAfter,
  normalizeChannelId,
  openingText,
  parseChannelExtras,
  parseLineup,
  rangeText,
  resolveChannelId,
  songCountText,
  stationDay,
  timeText,
  untilText,
  zoneDiffers,
  zoneName,
  zonedToUtc,
} from "./radioChannels.ts";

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

const TZ = "America/Chicago";
const US = { locale: "en-US", timeZone: TZ };
const block = (id, name, start, end, extra = {}) => ({ id, name, tagline: `Demo tagline: ${name}`, start_min: start, end_min: end, days: null, genres: [], lean: 0, ...extra });
const FLAGSHIP_BLOCKS = [
  block("late_night", "Late Night", 0, 360, { genres: ["Ambient"], lean: 0.7 }),
  block("first_light", "First Light", 360, 600),
  block("daytime", "Daytime", 600, 900),
  block("drive", "Drive Time", 900, 1140),
  block("prime", "Prime Time", 1140, 1440),
];
const RAW = {
  version: 1,
  station: "ONUS Radio",
  tz: TZ,
  host: { name: "Vesper" },
  channels: [
    { id: "drift", name: "ONUS Drift", tagline: "Demo: floating", genres: ["Electronic"], live: false, sort: 4, track_count: 3, blocks: [] },
    { id: "onus", name: "ONUS Radio", tagline: "Demo: everything", genres: [], live: true, sort: 1, track_count: 58, blocks: FLAGSHIP_BLOCKS, block_now: null },
    { id: "Heavy", name: "ONUS Heavy", genres: ["Metal", "Rock"], live: false, sort: 2, track_count: "7", blocks: null },
    { id: "bad id!", name: "Broken" },
    { id: "onus", name: "Duplicate" },
  ],
};

// 2026-12-21 is a Monday. Central is UTC-6 in December.
const at = (hh, mm = 0) => Date.UTC(2026, 11, 21, hh + 6, mm);

test("lineup: reads, sorts, drops broken and duplicate channels", () => {
  const l = parseLineup(RAW);
  assert.ok(l);
  assert.equal(l.station, "ONUS Radio");
  assert.equal(l.tz, TZ);
  assert.equal(l.host, "Vesper");
  assert.deepEqual(l.channels.map((c) => c.id), ["onus", "heavy", "drift"]);
  assert.equal(l.channels[0].name, "ONUS Radio");
  assert.equal(l.channels[0].live, true);
  assert.equal(l.channels[1].track_count, 7);
  assert.deepEqual(l.channels[1].blocks, []);
  assert.equal(l.channels[0].blocks.length, 5);
});

test("lineup: nothing usable means one station", () => {
  assert.equal(parseLineup(null), null);
  assert.equal(parseLineup({}), null);
  assert.equal(parseLineup({ channels: [] }), null);
  assert.equal(parseLineup({ channels: [{ id: "" }] }), null);
  assert.equal(parseLineup({ channels: [{ id: "onus" }], tz: "Not/AZone" }).tz, TZ);
});

test("channel ids: slugs only, unknown falls back to the flagship", () => {
  const l = parseLineup(RAW);
  assert.equal(normalizeChannelId(" Heavy "), "heavy");
  assert.equal(normalizeChannelId("../x"), null);
  assert.equal(normalizeChannelId(42), null);
  assert.equal(resolveChannelId("heavy", l.channels), "heavy");
  assert.equal(resolveChannelId("HEAVY", l.channels), "heavy");
  assert.equal(resolveChannelId("nope", l.channels), FLAGSHIP_CHANNEL);
  assert.equal(resolveChannelId(null, l.channels), FLAGSHIP_CHANNEL);
  assert.equal(resolveChannelId("heavy", []), FLAGSHIP_CHANNEL);
  // No flagship in the lineup: the live one, then the first.
  const noFlag = parseLineup({ channels: [{ id: "beats", sort: 1 }, { id: "heavy", live: true, sort: 2 }] }).channels;
  assert.equal(resolveChannelId("zzz", noFlag), "heavy");
});

test("channel extras from radio_channel_now", () => {
  const x = parseChannelExtras({ channel: { id: "beats", name: "ONUS Beats", live: false }, block: { id: "b", name: "B", starts_ms: 1, ends_ms: 2 }, next_block: null });
  assert.deepEqual(x.channel, { id: "beats", name: "ONUS Beats", live: false });
  assert.equal(x.block.name, "B");
  assert.equal(x.next_block, null);
  assert.deepEqual(parseChannelExtras({}), { channel: null, block: null, next_block: null });
  assert.equal(parseChannelExtras({ block: { id: "b", name: "B", starts_ms: 5, ends_ms: 5 } }).block, null);
});

test("station clock: midnight in Central, across DST", () => {
  assert.equal(zonedToUtc(2026, 12, 21, 0, TZ), Date.UTC(2026, 11, 21, 6));
  assert.equal(zonedToUtc(2026, 12, 21, 1440, TZ), Date.UTC(2026, 11, 22, 6));
  assert.equal(zonedToUtc(2026, 7, 4, 360, TZ), Date.UTC(2026, 6, 4, 11)); // CDT is UTC-5
  // 2026-03-08 springs forward at 2 AM: 6 AM that day is 11:00 UTC.
  assert.equal(zonedToUtc(2026, 3, 8, 360, TZ), Date.UTC(2026, 2, 8, 11));
  const d = stationDay(at(1, 30), TZ);
  assert.deepEqual([d.y, d.m, d.d, d.weekday, d.minute], [2026, 12, 21, 1, 90]);
  // 11:30 PM Sunday Central is already Monday in UTC, but still Sunday at the station.
  assert.equal(stationDay(Date.UTC(2026, 11, 21, 5, 30), TZ).weekday, 7);
});

test("block on air, and the next one", () => {
  assert.equal(blockAt(FLAGSHIP_BLOCKS, at(1), TZ).id, "late_night");
  assert.equal(blockAt(FLAGSHIP_BLOCKS, at(6), TZ).id, "first_light");
  assert.equal(blockAt(FLAGSHIP_BLOCKS, at(23, 59), TZ).id, "prime");
  const late = blockAt(FLAGSHIP_BLOCKS, at(2), TZ);
  assert.equal(late.starts_ms, at(0));
  assert.equal(late.ends_ms, at(6));
  assert.equal(nextBlockAfter(FLAGSHIP_BLOCKS, at(2), TZ).id, "first_light");
  // After Prime Time the next block is tomorrow's Late Night.
  const next = nextBlockAfter(FLAGSHIP_BLOCKS, at(21), TZ);
  assert.equal(next.id, "late_night");
  assert.equal(next.starts_ms, Date.UTC(2026, 11, 22, 6));
});

test("gaps, weekdays and overlaps", () => {
  const blocks = [block("am", "Mornings", 360, 600, { days: [1, 2, 3, 4, 5] }), block("wknd", "Weekend", 360, 720, { days: [6, 7] }), block("noon", "Noon", 540, 780)];
  assert.equal(blockAt(blocks, at(3), TZ), null); // a gap: no block
  assert.equal(blockAt(blocks, at(7), TZ).id, "am"); // Monday
  const day = blocksForDay(blocks, at(7), TZ);
  assert.deepEqual(day.map((b) => b.id), ["am", "noon"]);
  assert.equal(day[0].ends_ms, at(9)); // Noon starts at 9 and wins the overlap
  assert.equal(blockAt(blocks, at(9, 30), TZ).id, "noon");
  const sat = Date.UTC(2026, 11, 26, 14); // Saturday 8 AM Central
  assert.equal(blockAt(blocks, sat, TZ).id, "wknd");
});

test("current block: lineup definitions first, then a live server block", () => {
  const ch = parseLineup(RAW).channels[0];
  assert.equal(currentBlock(ch, at(4), TZ).name, "Late Night");
  const genre = parseLineup(RAW).channels[1];
  assert.equal(currentBlock(genre, at(4), TZ), null);
  const server = { id: "x", name: "From the server", tagline: null, starts_ms: at(3), ends_ms: at(5) };
  assert.equal(currentBlock(genre, at(4), TZ, server).name, "From the server");
  assert.equal(currentBlock(genre, at(6), TZ, server), null); // over
  assert.equal(currentBlock(null, at(4), TZ, server).name, "From the server");
});

test("words: times, ranges and until", () => {
  assert.equal(timeText(at(6), US), "6 AM");
  assert.equal(timeText(at(0), US), "12 AM");
  assert.equal(timeText(at(15, 30), US), "3:30 PM");
  assert.equal(timeText(at(18), { locale: "en-GB", timeZone: TZ }), "18:00");
  assert.equal(timeText(at(6), { locale: "en-US", timeZone: "America/New_York" }), "7 AM");
  const late = blockAt(FLAGSHIP_BLOCKS, at(2), TZ);
  assert.equal(untilText(late, US), "Late Night, until 6 AM");
  assert.equal(rangeText(late, US), "12 AM to 6 AM");
  assert.equal(rangeText(blockAt(FLAGSHIP_BLOCKS, at(20), TZ), US), "7 PM to 12 AM");
  for (const s of [untilText(late, US), rangeText(late, US), timeText(at(6), US)]) assert.ok(!/[\u2013\u2014]/.test(s), `no dashes in ${s}`);
});

test("words: counts, genres, zones", () => {
  assert.equal(songCountText(0), "No songs yet");
  assert.equal(songCountText(1), "1 song");
  assert.equal(songCountText(1200), "1,200 songs");
  assert.equal(genreListText([]), "Every genre");
  assert.equal(genreListText(["Metal"]), "Metal");
  assert.equal(genreListText(["Metal", "Rock", "Punk"]), "Metal, Rock and Punk");
  assert.equal(genreListText(["a", "b", "c", "d", "e"], 4), "a, b, c, d and more");
  assert.equal(zoneDiffers(TZ, TZ, at(1)), false);
  assert.equal(zoneDiffers("America/Mexico_City", TZ, at(1)), false); // same clock in December
  assert.equal(zoneDiffers("Europe/London", TZ, at(1)), true);
  assert.equal(zoneDiffers(null, TZ, at(1)), false);
  assert.equal(zoneName(TZ), "Central Time");
});

test("a station about to open: read, clamped, gone once it is on the dial", () => {
  const rush = { id: "rush", name: "ONUS Rush", tagline: "Demo: fast", genres: ["Drum and bass"], sort: 15, have: 2, need: 5 };
  assert.deepEqual(parseLineup(RAW).opening, []);
  assert.deepEqual(parseLineup({ ...RAW, opening: [rush] }).opening, [rush]);
  assert.equal(parseLineup({ ...RAW, opening: [{ ...rush, have: 9 }] }).opening[0].have, 5);
  assert.deepEqual(parseLineup({ ...RAW, opening: [{ ...rush, need: 0 }, { ...rush, id: "bad id!" }, null, { ...rush, id: "heavy" }] }).opening, []);
  assert.deepEqual(parseLineup({ ...RAW, opening: "x" }).opening, []);
  assert.equal(resolveChannelId("rush", parseLineup({ ...RAW, opening: [rush] }).channels), FLAGSHIP_CHANNEL);
  assert.equal(openingText({ have: 0, need: 5 }), "Opens at 5 songs");
  assert.equal(openingText({ have: 2, need: 5 }), "3 more songs and it opens");
  assert.equal(openingText({ have: 4, need: 5 }), "1 more song and it opens");
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  console.error(`\nradio channels: ${passed} passed, ${failures.length} failed`);
  process.exit(1);
}
console.log(`radio channels: ${passed} passed`);

test("eight channels: order by sort, extra keys ignored, a channel off the dial plays the main station", () => {
  const ids = [["onus", 0], ["human", 36], ["country", 34], ["experimental", 5], ["heavy", 10], ["indie", 32], ["drift", 30], ["beats", 20]];
  const l = parseLineup({ version: 1, station: "ONUS Radio", tz: "America/Chicago", host: { name: "Vesper" },
    channels: ids.map(([id, sort]) => ({ id, name: `Demo ${id}`, tagline: null, genres: [], live: id === "onus", sort, track_count: 5, min_songs: 5, freeform: false, blocks: [] })) });
  assert.deepEqual(l.channels.map((c) => c.id), ["onus", "experimental", "heavy", "beats", "drift", "indie", "country", "human"]);
  assert.equal(resolveChannelId("human", l.channels), "human");
  assert.equal(resolveChannelId("human", l.channels.filter((c) => c.id !== "human")), "onus");
  assert.equal(resolveChannelId("picks", l.channels), "onus");
});
