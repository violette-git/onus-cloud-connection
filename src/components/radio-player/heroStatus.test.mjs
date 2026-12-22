// Checks the status words on the home page's live radio card (heroStatus.ts).
//
//   node --experimental-strip-types --no-warnings src/components/radio-player/heroStatus.test.mjs
import assert from "node:assert/strict";
import { heroOffAir, heroStatus } from "./heroStatus.ts";

const base = { useStream: false, clockAnswered: true, clockOnAir: true, hostBreak: false };

assert.equal(heroStatus({ ...base, clockAnswered: false, clockOnAir: false }), "On air 24/7", "no answer yet");
assert.equal(heroOffAir({ ...base, clockAnswered: false, clockOnAir: false }), false, "no answer is not off air");
assert.equal(heroStatus(base), "On air now", "a clock song");
assert.equal(heroStatus({ ...base, hostBreak: true }), "Coming up", "a host break");
assert.equal(heroStatus({ ...base, clockOnAir: false }), "Off air", "the clock is off air");
assert.equal(heroOffAir({ ...base, clockOnAir: false }), true);
assert.equal(heroStatus({ ...base, useStream: true, clockAnswered: false, clockOnAir: false }), "On air now", "the stream wins");
assert.equal(heroOffAir({ ...base, useStream: true, clockOnAir: false }), false, "never off air on the stream");
console.log("hero status: 8 passed");
