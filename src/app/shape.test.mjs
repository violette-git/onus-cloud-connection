import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// Only the two pure functions: the rest of the file needs a window.
const src = readFileSync(new URL("./shape.ts", import.meta.url), "utf8");
const pick = (re) => src.match(re)[0].replace(/^export /, "").replace(/: (number|Shape|"bottom" \| "side")(?=[,)\s])/g, "");
const { shapeOf, tabsOf } = await import(`data:text/javascript,${encodeURIComponent(`${pick(/export function shapeOf[\s\S]*?\n}/)}\n${pick(/export const tabsOf.*;/)}\nexport { shapeOf, tabsOf };`)}`);

// [phone, width, height, shape, tabs] in CSS px, from the makers' pixel sizes at 3x (see docs/fold-sizes.md)
export const SCREENS = [
  ["ordinary phone", 384, 832, "phone", "bottom"],
  ["ordinary phone, on its side", 832, 384, "side", "side"],
  ["Z Fold6 closed", 323, 792, "phone", "bottom"],
  ["Z Fold7 and Fold8 Ultra closed", 360, 840, "phone", "bottom"],
  ["Z Fold7 open", 656, 728, "wide", "bottom"],
  ["Z Fold7 open, turned", 728, 656, "wide", "bottom"],
  ["Z Fold8 Ultra open", 752, 835, "wide", "bottom"],
  ["Z Fold8 closed", 416, 657, "phone", "bottom"],
  ["Z Fold8 open", 616, 816, "wide", "bottom"],
  ["Z Fold8 open, turned", 816, 616, "wide", "side"],
  ["Pixel 11 Pro Fold open", 692, 717, "wide", "bottom"],
  ["Z Flip open", 360, 840, "phone", "bottom"],
  ["Z Flip7 outside", 474, 524, "mini", "bottom"],
  ["Z Flip6 outside", 360, 374, "mini", "bottom"],
  ["iPhone Duo outside", 466, 678, "phone", "bottom"],
  ["iPhone Duo outside, turned", 678, 466, "side", "side"],
  ["iPhone Duo inside", 669, 951, "wide", "bottom"],
  ["iPhone Duo inside, turned", 951, 669, "wide", "side"],
  ["Z TriFold open, turned", 1080, 792, "wide", "side"],
];
for (const [name, w, h, shape, tabs] of SCREENS)
  test(name, () => assert.deepEqual([shapeOf(w, h), tabsOf(w, h)], [shape, tabs]));
