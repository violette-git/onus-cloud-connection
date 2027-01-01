// ONUS Featured words and reading: node --experimental-strip-types src/lib/features/featuredWords.test.mjs
import assert from "node:assert/strict";
import { monthLine, monthName, opensOn, parseFeaturedMine } from "./featuredWords.ts";
import { friendlyError } from "../errors.ts";

const base = { month: "2026-12-01", next_month: "2027-01-01", used: false, this_month: null, on_station: [], can_add: [] };
// The month's name never slips a day, whatever the listener's time zone.
for (const tz of ["Pacific/Kiritimati", "America/Los_Angeles", "UTC"]) {
  process.env.TZ = tz;
  assert.equal(monthName("2026-12-01"), "December");
  assert.equal(monthName("2027-01-01", "short"), "Jan");
  assert.equal(opensOn("2027-01-01"), "January 1");
}
assert.equal(monthName("nonsense"), "this month");
for (const bad of [null, [], "x", {}, { ...base, month: "2026-12-15" }, { ...base, next_month: null }]) assert.equal(parseFeaturedMine(bad), null);
const m = parseFeaturedMine({ ...base, on_station: [{ song_id: "a", title: "A", month: "2026-11-01", playing: true }, { title: "no id" }, null], can_add: [{ song_id: "b", title: "" }] });
assert.deepEqual(m.on_station, [{ song_id: "a", title: "A", cover_url: null, month: "2026-11-01", playing: true }]);
assert.deepEqual(m.can_add, [{ song_id: "b", title: "Untitled", cover_url: null }]);
assert.equal(monthLine(m), "Your December song is open.");
const used = (t) => monthLine(parseFeaturedMine({ ...base, used: true, this_month: t }));
assert.equal(used({ song_id: "a", title: "A", on: true }), '"A" is your December song.');
assert.equal(used({ song_id: "a", title: "A", on: false }), 'You took "A" off, and it still counts as your December song.');
assert.equal(used({ song_id: null, title: null, on: false }), "Your December song was deleted, and it still counts.");
// What the database says no with reaches the artist word for word, also with the longest title it sends.
for (const said of [
  `You already added "${"W".repeat(40)}..." for September. Your next one opens October 1`,
  "You already used your song for December. Your next one opens January 1",
  "This song is already on ONUS Featured. Pick another one",
  "Only songs that can play on ONUS Radio can go on ONUS Featured. Add the song file and confirm it first",
  "You can only add your own songs",
]) assert.equal(friendlyError({ code: "P0001", message: said }), `${said}.`);
console.log("ONUS Featured words: all checks passed");
