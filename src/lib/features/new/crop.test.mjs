import test from "node:test";
import assert from "node:assert/strict";
import { cropBox, dragBy, looksSoft, placeInFrame, settle, startCrop, zoomTo } from "./crop.ts";

const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-6, `${why ?? ""} ${a} is not ${b}`);
const inside = (p, aspect, c) => {
  const b = cropBox(p, aspect, c);
  assert.ok(b.x >= -1e-6 && b.y >= -1e-6 && b.x + b.w <= p.w + 1e-6 && b.y + b.h <= p.h + 1e-6, JSON.stringify(b));
  near(b.w / b.h, aspect);
};
const PHOTOS = [{ w: 4000, h: 3000 }, { w: 3000, h: 4000 }, { w: 50, h: 9000 }, { w: 9000, h: 50 }, { w: 1, h: 1 }];

test("starts with as much of the photo as fits, and the frame is always full", () => {
  for (const p of PHOTOS) for (const a of [1, 3]) inside(p, a, startCrop(p, a));
  near(cropBox({ w: 4000, h: 3000 }, 1, startCrop({ w: 4000, h: 3000 }, 1)).w, 3000);
  near(cropBox({ w: 4000, h: 3000 }, 3, startCrop({ w: 4000, h: 3000 }, 3)).w, 4000);
});
test("no drag or zoom can leave a gap", () => {
  let n = 7;
  const rnd = () => ((n = (n * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const p of PHOTOS)
    for (const a of [1, 3]) {
      let c = startCrop(p, a);
      for (let i = 0; i < 300; i++) {
        c = i % 2 ? dragBy(p, a, c, rnd() * 3, rnd() * 3) : zoomTo(p, a, c, 3 + rnd() * 4, (rnd() + 1) / 2, (rnd() + 1) / 2);
        inside(p, a, c);
      }
    }
  inside(PHOTOS[0], 1, settle(PHOTOS[0], 1, { x: 0, y: 0, zoom: NaN }));
});
test("dragging right shows more of the left", () => {
  const p = PHOTOS[0];
  const c = zoomTo(p, 1, startCrop(p, 1), 2);
  near(cropBox(p, 1, dragBy(p, 1, c, 0.1, 0)).x, cropBox(p, 1, c).x - 150);
});
test("the spot under the fingers stays put while zooming", () => {
  const p = PHOTOS[0];
  const c = zoomTo(p, 1, startCrop(p, 1), 2);
  const spot = (k) => { const b = cropBox(p, 1, k); return [b.x + 0.3 * b.w, b.y + 0.6 * b.h]; };
  const z = zoomTo(p, 1, c, 3, 0.3, 0.6);
  near(spot(c)[0], spot(z)[0]);
  near(spot(c)[1], spot(z)[1]);
});
test("the whole photo is placed so the crop fills the frame", () => {
  assert.deepEqual(placeInFrame({ w: 400, h: 200 }, 1, { x: 200, y: 100, zoom: 1 }), { width: "200.000%", height: "100.000%", left: "-50.000%", top: "0.000%" });
});
test("says when a photo is too small to look sharp", () => {
  assert.equal(looksSoft({ w: 200, h: 200 }, 1, { x: 100, y: 100, zoom: 1 }, 512), true);
  assert.equal(looksSoft({ w: 600, h: 600 }, 1, { x: 300, y: 300, zoom: 1 }, 512), false);
});
