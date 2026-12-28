// node --experimental-strip-types --no-warnings src/lib/features/backups.test.mjs
import assert from "node:assert/strict";
import { backupAlarm, backupRows } from "./backups.ts";

const now = Date.parse("2027-01-05T12:00:00Z");
const at = (h) => new Date(now - h * 3600e3).toISOString();
const good = {
  on: true, last_copy_at: at(3), keep_days: 30,
  last_run: { at: at(1), ok: true, detail: {} },
  last_copy: { at: at(3), detail: { bytes: 1, copies: 9, not_covered: [] } },
  files: { at: at(2), detail: { total: 900, saved: 900, waiting: 0, full: false } },
};
const states = (b) => backupRows(b, now).map((r) => r.state).join(" ");
assert.equal(states(good), "ok ok");
assert.equal(backupAlarm(good, now), null);
assert.equal(states({ ...good, on: false }), "warn");
assert.equal(backupAlarm({ ...good, on: false }, now), null);
assert.equal(backupAlarm(undefined, now), null);
const missed = { ...good, last_copy_at: at(30), last_run: { at: at(1), ok: false, detail: { step: "database", error: "timeout" } } };
assert.equal(states(missed), "bad ok");
assert.match(backupAlarm(missed, now), /A night was missed.*timeout/);
assert.equal(states({ ...good, last_copy_at: at(26.5) }), "ok ok");
assert.equal(states({ ...good, last_copy_at: null }), "bad ok");
assert.equal(states({ ...good, files: { at: at(1), detail: { total: 900, saved: 300, waiting: 600 } } }), "ok warn");
assert.equal(states({ ...good, files: { at: at(1), detail: { total: 900, saved: 300, waiting: 600, full: true } } }), "ok bad");
assert.equal(states({ ...good, files: { at: at(60), detail: good.files.detail } }), "ok bad");
assert.equal(states({ ...good, files: null }), "ok warn");
assert.equal(states({ ...good, last_copy: { at: at(3), detail: { not_covered: ["type: x"] } } }), "ok ok warn");
console.log("backups: ok");
