// node --experimental-strip-types --no-warnings src/lib/features/adminLogic.test.mjs
import assert from "node:assert/strict";
import { actionWords, detailText, funnelKept, funnelPct, heartbeatState, isBanned, modItemLink, retentionAlpha } from "./adminLogic.ts";

const now = Date.parse("2026-12-21T12:00:00Z");
assert.equal(isBanned(null, now), false);
assert.equal(isBanned("infinity", now), true);
assert.equal(isBanned("2026-12-22T00:00:00Z", now), true);
assert.equal(isBanned("2026-12-20T00:00:00Z", now), false);
assert.equal(isBanned("not a date", now), true);

assert.equal(heartbeatState(null), "bad");
assert.equal(heartbeatState(5000), "ok");
assert.equal(heartbeatState(59_999), "ok");
assert.equal(heartbeatState(60_000), "warn");
assert.equal(heartbeatState(299_999), "warn");
assert.equal(heartbeatState(300_000), "bad");

assert.equal(modItemLink({ kind: "song", target_id: "a", author_handle: null }), "/songs/a");
assert.equal(modItemLink({ kind: "post", target_id: "b", author_handle: null }), "/posts/b");
assert.equal(modItemLink({ kind: "profile", target_id: "c", author_handle: "demo" }), "/u/demo");
assert.equal(modItemLink({ kind: "profile", target_id: "c", author_handle: null }), null);
assert.equal(modItemLink({ kind: "radio_track", target_id: "d", author_handle: "x" }), null);

assert.equal(actionWords("provenance_approve"), "Provenance approve");
assert.equal(detailText({ days: 7, reason: "spam", note: null, empty: "" }), "days: 7, reason: spam");
assert.equal(detailText(null), "");
assert.equal(detailText({ a: { b: 1 } }), 'a: {"b":1}');

assert.equal(funnelPct([{ n: 200 }, { n: 100 }, { n: 54 }]), 27);
assert.equal(funnelPct([]), 0);
assert.equal(funnelPct([{ n: 0 }, { n: 0 }]), 0);
assert.deepEqual(funnelKept([{ n: 200 }, { n: 100 }, { n: 0 }, { n: 0 }]), [null, 50, 0, 0]);

assert.equal(retentionAlpha(0), 0.08);
assert.ok(Math.abs(retentionAlpha(150) - 0.9) < 1e-9);
assert.ok(Math.abs(retentionAlpha(50) - 0.49) < 1e-9);

console.log("adminLogic: all checks passed");

/* drill-down links */
import { auditTargetLink, dayStart, inWindow, memberMatches, parseWindow, rangeForDay, realPath, sourceHost, utcDay } from "./adminLogic.ts";
assert.equal(realPath("/radio"), "/radio");
assert.equal(realPath("/songs/:id"), null);
assert.equal(realPath("//evil.example"), null);
assert.equal(realPath(null), null);
assert.equal(sourceHost("discord.com"), "discord.com");
assert.equal(sourceHost("https://www.Reddit.com/r/x"), "www.reddit.com");
assert.equal(sourceHost("android-app"), null);
assert.equal(sourceHost(null), null);
assert.equal(utcDay("2026-12-03T23:30:00Z"), "2026-12-03");
assert.equal(dayStart("2026-12-03"), Date.UTC(2026, 11, 3));
assert.equal(dayStart("nope"), null);
assert.equal(rangeForDay("2026-12-19", now), 7);
assert.equal(rangeForDay("2026-12-01", now), 30);
assert.equal(rangeForDay("2026-10-01", now), 90);
const P = (o) => (k) => o[k] ?? null;
assert.equal(parseWindow(P({}), now), null);
assert.deepEqual(parseWindow(P({ day: "2026-12-03" }), now), { kind: "day", day: "2026-12-03", from: Date.UTC(2026, 11, 3), to: Date.UTC(2026, 11, 4) });
assert.equal(parseWindow(P({ cohort: "2026-11-30" }), now).to, Date.UTC(2026, 11, 7));
assert.equal(parseWindow(P({ since: "7d" }), now).from, now - 7 * 86_400_000);
assert.equal(parseWindow(P({ step: "came_back", days: "90" }), now).days, 90);
assert.equal(parseWindow(P({ step: "bogus", since: "7d" }), now).kind, "since");
const wf = parseWindow(P({ step: "came_back", days: "30" }), now);
assert.equal(memberMatches({ created_at: "2026-12-01T00:00:00Z", songs: 0, files: 0, last_active_at: "2026-12-10T00:00:00Z" }, wf), true);
assert.equal(memberMatches({ created_at: "2026-12-01T00:00:00Z", songs: 0, files: 0, last_active_at: "2026-12-03T00:00:00Z" }, wf), false);
assert.equal(memberMatches({ created_at: "2026-01-01T00:00:00Z", songs: 5, files: 0, last_active_at: null }, wf), false);
assert.equal(memberMatches({ created_at: "2026-12-10T00:00:00Z", songs: 2, files: 0, last_active_at: null }, parseWindow(P({ step: "added_song" }), now)), true);
assert.equal(memberMatches({ created_at: "2026-12-10T00:00:00Z", songs: 2, files: 0, last_active_at: null }, parseWindow(P({ step: "added_file" }), now)), false);
assert.equal(inWindow("2026-12-03T12:00:00Z", parseWindow(P({ day: "2026-12-03" }), now)), true);
assert.equal(inWindow("2026-12-04T00:00:00Z", parseWindow(P({ day: "2026-12-03" }), now)), false);
const U = "00000000-0000-4000-8000-000000000002";
assert.equal(auditTargetLink({ target_type: "user", target_id: U }), `/admin/users/${U}`);
assert.equal(auditTargetLink({ target_type: "user", target_id: "demo_x" }), "/admin/users/@demo_x");
assert.equal(auditTargetLink({ target_type: "song", target_id: U }), `/admin/songs/${U}`);
assert.equal(auditTargetLink({ target_type: "flag", target_id: "hosts" }), "/admin/flags#flag-hosts");
assert.equal(auditTargetLink({ target_type: "error", target_id: "fp1" }), "/admin/errors?status=all&fp=fp1");
assert.equal(auditTargetLink({ target_type: "api_key", target_id: U }), "/admin/api");
assert.equal(auditTargetLink({ target_type: null, target_id: null }), null);
console.log("drill-down link helpers ok");

/* bulk genres */
import { genreSetArgs, genresSavedText, undoGroups } from "./adminLogic.ts";
assert.deepEqual(genreSetArgs("add", ["Country"]), { p_add: ["Country"], p_remove: null, p_replace: null });
assert.deepEqual(genreSetArgs("remove", ["Country"]), { p_add: null, p_remove: ["Country"], p_replace: null });
assert.deepEqual(genreSetArgs("replace", ["Country"]), { p_add: null, p_remove: null, p_replace: ["Country"] });
// Replace with nothing picked must not wipe a song's genres; only the "every genre" choice does.
assert.deepEqual(genreSetArgs("replace", []), { p_add: null, p_remove: null, p_replace: null });
assert.deepEqual(genreSetArgs("remove", ["Country"], true), { p_add: null, p_remove: null, p_replace: [] });
assert.deepEqual(
  undoGroups([{ id: "a", genres: [] }, { id: "b", genres: ["Pop"] }, { id: "c", genres: [] }]),
  [{ songs: ["a", "c"], genres: [], style: null }, { songs: ["b"], genres: ["Pop"], style: null }],
);
// A style that was empty before goes back to empty (""), one that was not part of the change is left alone (null).
assert.deepEqual(undoGroups([{ id: "a", genres: [], style: null }, { id: "b", genres: [], style: "x" }]).map((g) => g.style), ["", "x"]);
assert.deepEqual(undoGroups(Array.from({ length: 5 }, (_, i) => ({ id: String(i), genres: [] })), 2).map((g) => g.songs.length), [2, 2, 1]);
assert.equal(genresSavedText(1, 0, "genres"), "Saved the genres on 1 song.");
assert.equal(genresSavedText(12, 2, "genres and style"), "Saved the genres and style on 12 songs. 2 songs kept the first 6 genres, the most a song can have.");
assert.equal(genresSavedText(0, 1, "genres"), "Nothing changed. 1 song already has 6 genres, the most a song can have.");
assert.equal(genresSavedText(0, 0, "style"), "Nothing to change: the picked songs already match.");
console.log("bulk genre helpers ok");
