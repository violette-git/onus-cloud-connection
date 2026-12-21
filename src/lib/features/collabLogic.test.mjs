// Checks the pure parts of finding collaborators (collabLogic.ts): filter cleaning and the /find query string,
// saved search matching (mirrors collab_post_matches() in the database), list cleaning, the hourly
// "last active" touch, last active words and take links. Demo data only.
//
//   npm run test:collab
import assert from "node:assert/strict";
import {
  COLLAB_TAKE_KEY,
  cleanFilters,
  cleanRoles,
  cleanShortList,
  cleanTools,
  filtersCanAlert,
  filtersFromSearch,
  filtersName,
  filtersToSearch,
  isTakeLink,
  lastActiveText,
  postMatchesFilters,
  shouldTouch,
} from "./collabLogic.ts";

// filters
assert.deepEqual(cleanFilters({ role: "astronaut", tool: "suno", city: "  Birmingham  ", available: "1", sort: "last_active", junk: 1 }), {
  tool: "suno",
  city: "Birmingham",
  available: true,
});
assert.deepEqual(cleanFilters({ credit: "cash" }), {}, "no cash option");
assert.deepEqual(cleanFilters(null), {});
const p = filtersToSearch({ role: "vocalist", genre: "Pop", has_audio: true, sort: "songs" });
assert.equal(p.toString(), "role=vocalist&genre=Pop&sort=songs&has_audio=1");
assert.deepEqual(filtersFromSearch(p), { role: "vocalist", genre: "Pop", has_audio: true, sort: "songs" });
assert.equal(filtersName({ role: "human_singer_for_ai_track", city: "Birmingham" }), "Human singer for an AI track, Birmingham");
assert.equal(filtersName({}), "Everyone");

// matching
assert.equal(filtersCanAlert({ available: true }), false);
const post = { roles_wanted: ["vocalist"], genres: ["Pop"], tools: ["suno"], scope: "one_song", credit: "credit_only", city: null, remote_ok: true };
assert.equal(postMatchesFilters(post, { role: "vocalist" }), true);
assert.equal(postMatchesFilters(post, { role: "lyricist" }), false);
assert.equal(postMatchesFilters(post, { role: "vocalist", genre: "Jazz" }), false);
assert.equal(postMatchesFilters(post, { city: "Austin" }), true, "remote posts match any city");
assert.equal(postMatchesFilters({ ...post, remote_ok: false, city: "Birmingham, AL" }, { city: "birmingham" }), true);
assert.equal(postMatchesFilters({ ...post, remote_ok: false, city: "Birmingham, AL" }, { city: "Austin" }), false);
assert.equal(postMatchesFilters(post, {}), false, "an empty saved search alerts on nothing");

// lists
assert.deepEqual(cleanShortList(["  Piano ", "piano", "", "Guitar", "x".repeat(50)], 3, 30), ["Piano", "Guitar", "x".repeat(30)]);
assert.deepEqual(cleanRoles(["vocalist", "vocalist", "astronaut", "mixer"]), ["vocalist", "mixer"]);
assert.deepEqual(cleanTools(["suno", "udio", "spotify"]), ["suno", "udio"]);

// touch at most once an hour
const now = Date.parse("2026-12-21T06:00:00Z");
assert.equal(shouldTouch(null, now), true);
assert.equal(shouldTouch(now - 10 * 60_000, now), false);
assert.equal(shouldTouch(now - 61 * 60_000, now), true);
assert.equal(shouldTouch(now + 5 * 60_000, now), true, "a clock in the future resets");
assert.equal(lastActiveText("2026-12-21T01:00:00Z", now), "Active today");
assert.equal(lastActiveText("2026-12-20T01:00:00Z", now), "Active yesterday");
assert.equal(lastActiveText("2026-12-11T01:00:00Z", now), "Active 10 days ago");
assert.equal(lastActiveText("2026-10-01T01:00:00Z", now), "Active over a month ago");
assert.equal(lastActiveText(null, now), null);

// takes
assert.equal(isTakeLink("https://drive.google.com/file/d/abc/view"), true);
assert.equal(isTakeLink("http://example.com/a.mp3"), false);
assert.equal(isTakeLink("https://nohost"), false);
assert.equal(isTakeLink("https://example.com/" + "a".repeat(600)), false);
assert.ok(COLLAB_TAKE_KEY.test("collab/" + "a".repeat(32) + ".wav"));
assert.ok(!COLLAB_TAKE_KEY.test("radio/" + "a".repeat(32) + ".mp3"));

console.log("collab logic: all checks passed");
