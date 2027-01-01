// node --experimental-strip-types --no-warnings src/tour/light.test.mjs
import assert from "node:assert/strict";
import { cardAt, holePath, litBox } from "./light.ts";
const ROOMS = {
  small: { w: 323, h: 792 }, phone: { w: 390, h: 844 }, flip: { w: 360, h: 374 }, fold: { w: 690, h: 829, crease: { x: 345, w: 0 } }, side: { w: 844, h: 390 }, computer: { w: 1366, h: 860 },
};
let n = 0;
for (const [name, r] of Object.entries(ROOMS)) {
  const room = { top: 0, bottom: 0, crease: null, ...r };
  const card = { w: room.w < 600 ? Math.min(380, room.w - 20) : room.crease ? 321 : 340, h: room.h < 480 ? 170 : 235 };
  for (const y of [70, room.h * 0.3, room.h - 90])
    for (const x of [12, room.w / 2 - 40, room.w - 100]) {
      const lit = litBox({ x, y, w: 80, h: 56 }, room);
      const p = cardAt(lit, card, room);
      assert.ok(p.x >= 0 && p.x + card.w <= room.w && p.y >= 0 && p.y + card.h <= room.h, `${name}: the card stays on screen ${JSON.stringify(p)}`);
      const over = p.x < lit.x + lit.w && p.x + card.w > lit.x && p.y < lit.y + lit.h && p.y + card.h > lit.y;
      assert.ok(!over, `${name}: the card is beside the light, not on it ${JSON.stringify([lit, p])}`);
      if (room.crease) assert.ok(p.x >= room.crease.x || p.x + card.w <= room.crease.x, `${name}: off the crease ${JSON.stringify([lit, p])}`);
      n++;
    }
}
assert.match(holePath({ w: 10, h: 10 }, { x: 1, y: 1, w: 5, h: 5 }), /^path\(evenodd/);
console.log(`light: ${n} places fine`);
