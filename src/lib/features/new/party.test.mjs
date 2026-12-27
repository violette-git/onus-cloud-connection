import assert from "node:assert/strict";
import { test } from "node:test";
import { addSaid, clockGap, offBeat, partySpot, soonText } from "./party.ts";

const LIST = [{ at_ms: 0, duration_ms: 100_000 }, { at_ms: 101_500, duration_ms: 60_000 }];
test("everyone is at the same second", () => {
  assert.deepEqual(partySpot(LIST, 1000, 500), { state: "before", index: 0, offset: -0.5 });
  assert.deepEqual(partySpot(LIST, 1000, 31_000), { state: "on", index: 0, offset: 30 });
  assert.deepEqual(partySpot(LIST, 0, 101_000), { state: "on", index: 1, offset: -0.5 });
  assert.equal(partySpot(LIST, 0, 161_500).state, "over");
  assert.equal(partySpot([], 0, 5).state, "over");
});
test("the server's clock wins", () => {
  assert.equal(clockGap(10_100, 9_000, 9_200), 1000);
  assert.ok(offBeat(10, 12) && !offBeat(10, 11));
});
test("messages come once and can be taken off", () => {
  assert.deepEqual(addSaid([{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }], [1]).map((m) => m.id), [2, 3]);
  assert.equal(addSaid([], Array.from({ length: 9 }, (_, id) => ({ id })), [], 4).length, 4);
});
test("how long until it starts", () => {
  assert.equal(soonText(20_000), "in 20 seconds");
  assert.equal(soonText(4 * 60_000), "in 4 minutes");
  assert.equal(soonText(60 * 60_000), "in 1 hour");
});
