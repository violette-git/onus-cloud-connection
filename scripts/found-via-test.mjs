// Checks the "How did you find ONUS?" helpers (src/lib/foundVia.ts).
//
//   npm run test:found-via
import assert from "node:assert/strict";
import { FOUND_VIA_OPTIONS, foundViaLabel, foundViaMetadata, isFoundVia } from "../src/lib/foundVia.ts";

assert.deepEqual(
  FOUND_VIA_OPTIONS.map((o) => o.key),
  ["tiktok", "instagram", "x", "reddit", "discord", "youtube", "facebook", "suno", "friend", "other"],
  "keys match the database check",
);
assert.equal(isFoundVia("tiktok"), true);
assert.equal(isFoundVia(""), false);
assert.equal(isFoundVia("myspace"), false);
assert.equal(isFoundVia(null), false);

assert.deepEqual(foundViaMetadata("", ""), {}, "no answer sends nothing");
assert.deepEqual(foundViaMetadata("myspace", "x"), {}, "unknown answer sends nothing");
assert.deepEqual(foundViaMetadata("reddit", "ignored"), { found_via: "reddit" }, "text only for Somewhere else");
assert.deepEqual(foundViaMetadata("other", "   "), { found_via: "other" });
assert.deepEqual(foundViaMetadata("other", "  my   cousin's  podcast "), { found_via: "other", found_via_other: "my cousin's podcast" });
const long = foundViaMetadata("other", "a".repeat(80));
assert.equal(long.found_via_other?.length, 60, "cut to 60");

assert.equal(foundViaLabel("friend"), "A friend");
assert.equal(foundViaLabel("other"), "Somewhere else");
assert.equal(foundViaLabel("nope"), "Unknown");

console.log("found-via: all checks passed");
