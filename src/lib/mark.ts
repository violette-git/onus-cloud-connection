/**
 * The ONUS mark as two vector shapes, traced from public/brand/onus-mark-*.png (620 x 667).
 * The mark is two rounded blocks interlocked on an S-curve; B is A turned 180 degrees.
 * Used by the cover plates (tile pattern), the seal and the share flyer.
 */
export const MARK_W = 620;
export const MARK_H = 667;
export const MARK_A = "M100 0H415C300 10 230 140 203 320C195 370 150 405 100 405C45 405 0 360 0 305V100C0 45 45 0 100 0Z";
export const MARK_B = "M520 667H205C320 657 390 527 417 347C425 297 470 262 520 262C575 262 620 307 620 362V567C620 622 575 667 520 667Z";
/** An S-curve through the gap between the two blocks, symmetric about the mark's center. */
export const MARK_SPLIT = "M415 -60C300 0 240 160 310 333.5C380 507 320 667 205 727";
