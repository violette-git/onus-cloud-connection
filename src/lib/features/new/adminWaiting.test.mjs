import test from "node:test";
import assert from "node:assert/strict";
import { adminWaitingLine, adminWaitingTotal, askRole, readKeptRole } from "./adminWaiting.ts";

test("what waits, in words", () => {
  assert.equal(adminWaitingLine({}), null);
  assert.equal(adminWaitingLine({ open_reports: 1, open_errors: 0 }), "1 report");
  assert.equal(adminWaitingLine({ open_reports: 5, open_errors: 1200, provenance_waiting: 1 }), "5 reports, 1 song to clear and 1,200 errors");
  assert.equal(adminWaitingTotal({ open_reports: 5, open_errors: 3, song_checks: 2 }), 10);
});

test("the kept answer belongs to one member and wears off for members", () => {
  const kept = (admin, at) => ({ user: "a", admin, at });
  assert.equal(readKeptRole(null, "a"), null);
  assert.equal(readKeptRole("not json", "a"), null);
  assert.equal(readKeptRole(JSON.stringify(kept(true, 1)), "b"), null);
  assert.deepEqual(readKeptRole(JSON.stringify(kept(true, 1)), "a"), kept(true, 1));
  assert.equal(askRole(null, 0), true);
  assert.equal(askRole(kept(true, 1000), 2000), true);
  assert.equal(askRole(kept(false, 1000), 2000), false);
  assert.equal(askRole(kept(false, 1000), 1000 + 25 * 3600_000), true);
});
