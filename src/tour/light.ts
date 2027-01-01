/** Where the light and the card go. Pure sums, so light.test.mjs can check every phone shape without a browser. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Room {
  w: number;
  h: number;
  /** What the phone's own bars take at the top and the bottom. */
  top: number;
  bottom: number;
  /** An open fold's crease, when it runs down the middle. */
  crease: { x: number; w: number } | null;
}

const EDGE = 10;
const GAP = 16;
/** Below this the card takes the whole width, at the top or at the bottom. */
export const NARROW = 600;

/** The lit part: the target with a little air. A tall one is lit only at its top, so the card keeps its room. */
export function litBox(t: Box, room: Room, card = 0): Box {
  const pad = 7;
  const most = Math.max(56, Math.min(room.h * 0.44, room.h - room.top - room.bottom - card - 134));
  const x = Math.max(3, t.x - pad);
  const y = Math.max(3, t.y - pad);
  return { x, y, w: Math.min(room.w - 3, t.x + t.w + pad) - x, h: Math.min(t.h, most) + pad * 2 };
}

const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export function cardAt(lit: Box | null, card: { w: number; h: number }, room: Room): { x: number; y: number } {
  const low = room.h - room.bottom - card.h - EDGE;
  const high = room.top + EDGE;
  if (room.w < NARROW) {
    const x = (room.w - card.w) / 2;
    if (!lit) return { x, y: low };
    const down = overlap(lit, { x, y: low, ...card });
    return { x, y: down > 0 && overlap(lit, { x, y: high, ...card }) < down ? high : low };
  }
  const clampX = (x: number) => Math.min(room.w - card.w - EDGE, Math.max(EDGE, x));
  const clampY = (y: number) => Math.min(low, Math.max(high, y));
  if (!lit) return offCrease({ x: clampX((room.w - card.w) / 2), y: clampY((room.h - card.h) / 2) }, card, room);
  const mid = { x: clampX(lit.x + lit.w / 2 - card.w / 2), y: clampY(lit.y + lit.h / 2 - card.h / 2) };
  const below = { x: mid.x, y: lit.y + lit.h + GAP };
  const above = { x: mid.x, y: lit.y - GAP - card.h };
  const right = { x: lit.x + lit.w + GAP, y: mid.y };
  const left = { x: lit.x - GAP - card.w, y: mid.y };
  const fits = (p: { x: number; y: number }) => p.x >= EDGE && p.x + card.w <= room.w - EDGE && p.y >= high && p.y <= low;
  // On an open fold the other half is free, so the card goes there first.
  const order = room.crease ? [right, left, below, above] : [below, above, right, left];
  for (const p of order) {
    const q = offCrease(p, card, room);
    const clear = overlap(lit, { ...q, ...card }) === 0 || q.x >= lit.x + lit.w || q.x + card.w <= lit.x;
    if (fits(q) && clear) return q;
  }
  return { x: mid.x, y: lit.y + lit.h / 2 > room.h / 2 ? high : low };
}

/** Never over the crease when one of the halves has room. */
function offCrease(p: { x: number; y: number }, card: { w: number; h: number }, room: Room): { x: number; y: number } {
  const c = room.crease;
  if (!c || p.x >= c.x + c.w || p.x + card.w <= c.x) return p;
  const right = c.x + c.w + EDGE;
  if (right + card.w <= room.w - EDGE) return { ...p, x: right };
  const left = c.x - EDGE - card.w;
  return left >= EDGE ? { ...p, x: left } : p;
}

/** The dark sheet with a cut-cornered hole in it, as a clip path. */
export function holePath(room: { w: number; h: number }, b: Box | null): string {
  const all = `M0 0H${room.w}V${room.h}H0Z`;
  if (!b) return `path("${all}")`;
  const r = Math.min(16, b.w / 3, b.h / 3);
  const s = Math.min(4, r);
  const n = (v: number) => v.toFixed(1);
  const [x, y, X, Y] = [b.x, b.y, b.x + b.w, b.y + b.h];
  return `path(evenodd, "${all}M${n(x + r)} ${n(y)}H${n(X - s)}Q${n(X)} ${n(y)} ${n(X)} ${n(y + s)}V${n(Y - r)}Q${n(X)} ${n(Y)} ${n(X - r)} ${n(Y)}H${n(x + s)}Q${n(x)} ${n(Y)} ${n(x)} ${n(Y - s)}V${n(y + r)}Q${n(x)} ${n(y)} ${n(x + r)} ${n(y)}Z")`;
}
