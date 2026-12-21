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
