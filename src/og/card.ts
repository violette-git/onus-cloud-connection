/**
 * The link preview card: a 1200 x 630 PNG in the Pirate Signal look, drawn without a browser.
 * Left: the item's cover plate (same art as the app) with the ONUS cut and a flare print shadow.
 * Right: ONUS / KIND label, the title in condensed display type, the @handle, up to three tags
 * as paper tape, and a footer with the mark and HEARD ON ONUS.
 *
 * Text is drawn exactly as typed (never uppercased), except ONUS's own labels.
 */
import { MARK_A, MARK_B, MARK_H, MARK_W } from "../lib/mark";
import { PLATE_INKS, plateTree } from "../lib/plate";
import { DISPLAY, MONO } from "./fonts.gen";
import { clockwise, pathFill, reverse } from "./path";
import type { Color, Deflate } from "./raster";
import { Raster, circlePoly, encodePng, hex, mul, rectPoly, rotate, scale, transformPoly, translate } from "./raster";
import { drawPlate } from "./svg";
import { clean, drawText, ellipsize, fit, measure } from "./text";

export const CARD_W = 1200;
export const CARD_H = 630;

const C = {
  night: hex("#0E0D0B"),
  plate: hex("#1B1A15"),
  rule: hex("#3B382E"),
  paper: hex("#F3EEE2"),
  muted: hex("#B3AB99"),
  acid: hex("#D7FF3F"),
  flare: hex("#FF5AA8"),
};

export interface CardInput {
  /** ONUS's own label for the kind of page: "Song", "Musician", "Request", "Collab". */
  kind: string;
  /** The big line, as typed. */
  title: string;
  /** Seed for the cover plate (the item's id). */
  seed: string;
  /** Title for the plate's glyph and piano-roll patterns. */
  plateTitle?: string;
  handle?: string | null;
  tags?: (string | null | undefined)[] | null;
  /** Small line in the footer, e.g. the site's host. ONUS's own text, never user content. */
  footer?: string;
  /** Footer shows the ONUS SOCIAL lockup (mark, ONUS, SOCIAL in acid mono) in place of HEARD ON ONUS. */
  lockup?: boolean;
}

/** The ONUS cut: two opposite corners big, two small (same shape as the flyer). */
function cutD(x: number, y: number, w: number, h: number, big: number, small: number): string {
  return (
    `M${x + big} ${y}L${x + w - small} ${y}Q${x + w} ${y} ${x + w} ${y + small}` +
    `L${x + w} ${y + h - big}Q${x + w} ${y + h} ${x + w - big} ${y + h}` +
    `L${x + small} ${y + h}Q${x} ${y + h} ${x} ${y + h - small}` +
    `L${x} ${y + big}Q${x} ${y} ${x + big} ${y}Z`
  );
}

const IDENT: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];

function drawMark(r: Raster, x: number, y: number, height: number, c: Color) {
  const m = mul(translate(x, y), scale(height / MARK_H));
  r.fill([...pathFill(MARK_A, m), ...pathFill(MARK_B, m)], c);
}

function halftoneCorner(r: Raster) {
  const dots = [];
  for (let x = CARD_W - 5; x > CARD_W - 470; x -= 14) {
    for (let y = 5; y < 330; y += 14) {
      const d = Math.hypot(CARD_W - x, y * 1.25);
      const rad = 3 * (1 - d / 440);
      if (rad <= 0.35) continue;
      dots.push(circlePoly(x, y, rad, 10));
    }
  }
  r.fill(dots, C.rule);
}

/** Paper tape with ink text, slightly tilted. Returns its width. */
function tape(r: Raster, text: string, x: number, y: number, px: number, tilt: number): number {
  const tracking = px * 0.04;
  const w = measure(MONO, text, px, tracking) + px * 1.1;
  const h = px * 1.7;
  const m = rotate(tilt, x, y);
  r.fill([transformPoly(rectPoly(x, y - h / 2, w, h), m)], C.paper);
  drawText(r, MONO, text, x + px * 0.55, y + px * 0.36, px, C.night, tracking, { m });
  return w;
}

export function drawCard(input: CardInput): Raster {
  const r = new Raster(CARD_W, CARD_H, C.night, [...Object.values(C), ...PLATE_INKS.map(hex)]);
  halftoneCorner(r);

  // The plate, 534 px square, with a flare print shadow and the ONUS cut. The plate is drawn
  // straight onto the card (clipped to its square), then each corner outside the cut is painted
  // back: night, and in the bottom-right corner the part of the shadow that shows there.
  const S = 534;
  const PX = 48;
  const PY = 48;
  const BIG = 48;
  const SMALL = 10;
  const shadow = pathFill(cutD(PX + 10, PY + 10, S, S, BIG, SMALL), IDENT);
  // Only the strips that show to the right of and below the plate (the rest is covered).
  r.fill(shadow, C.flare, { clip: { x0: PX + S - BIG, y0: PY, x1: PX + S + 12, y1: PY + S + 12 } });
  r.fill(shadow, C.flare, { clip: { x0: PX, y0: PY + S - BIG, x1: PX + S - BIG, y1: PY + S + 12 } });
  drawPlate(r, plateTree({ seed: input.seed, title: input.plateTitle }, "art"), PX, PY, S);
  const cutAway = pathFill(cutD(PX, PY, S, S, BIG, SMALL), IDENT).map(reverse);
  const corners: [number, number, number][] = [
    [PX, PY, BIG],
    [PX + S - SMALL, PY, SMALL],
    [PX + S - BIG, PY + S - BIG, BIG],
    [PX, PY + S - SMALL, SMALL],
  ];
  for (const [cx, cy, k] of corners) {
    const clip = { x0: cx - 1, y0: cy - 1, x1: cx + k + 1, y1: cy + k + 1 };
    r.fill([clockwise(rectPoly(PX, PY, S, S)), ...cutAway], C.night, { clip, rule: "positive" });
    r.fill([...shadow.map(clockwise), ...cutAway], C.flare, { clip, rule: "positive" });
  }

  // Right column.
  const X = 640;
  const W = CARD_W - 48 - X;
  drawText(r, MONO, `ONUS / ${clean(MONO, input.kind).toUpperCase()}`, X, 86, 20, C.muted, 1.6);
  drawMark(r, CARD_W - 48 - (36 * MARK_W) / MARK_H, 58, 36, C.paper);

  const title = clean(DISPLAY, input.title) || clean(DISPLAY, input.kind.toUpperCase());
  const handle = input.handle ? clean(MONO, input.handle) : "";
  const tags = (input.tags ?? [])
    .map((t) => clean(MONO, t ?? ""))
    .filter(Boolean)
    .slice(0, 3);
  const room = 400 - (handle ? 54 : 0) - (tags.length ? 60 : 0);
  const lineH = (s: number) => s * 0.94;
  let maxLines = 3;
  const height = (f: { size: number; lines: string[] }) => (f.lines.length - 1) * lineH(f.size) + f.size;
  let t = fit(DISPLAY, title, W, maxLines, 104, 52);
  while (height(t) > room && maxLines > 1) t = fit(DISPLAY, title, W, --maxLines, 104, 52);

  let y = 128 + t.size * 0.78;
  t.lines.forEach((line, i) => {
    if (i) y += lineH(t.size);
    drawText(r, DISPLAY, line, X, y, t.size, C.paper);
  });
  y += t.size * 0.2;

  if (handle) {
    y += 46;
    drawText(r, MONO, ellipsize(MONO, `@${handle}`, 26, W), X, y, 26, C.acid);
    y += 8;
  }

  if (tags.length) {
    let tx = X;
    const ty = y + 38;
    tags.forEach((tag, i) => {
      const label = ellipsize(MONO, tag, 20, 220, 0.8);
      const est = measure(MONO, label, 20, 0.8) + 22;
      if (tx + est > X + W) return;
      tx += tape(r, label, tx, ty, 20, i % 2 ? 1.2 : -1.5) + 14;
    });
  }

  // Footer: rule, mark, HEARD ON ONUS, and the site.
  r.fill([rectPoly(X, 540, W, 2)], C.rule);
  if (input.lockup) {
    // Same lockup as the site header: mark, ONUS, and SOCIAL under it in acid monospace.
    drawMark(r, X, 556, 46, C.paper);
    drawText(r, DISPLAY, "ONUS", X + 56, 580, 28, C.paper, 6);
    drawText(r, MONO, "SOCIAL", X + 57, 602, 17, C.acid, 4);
  } else {
    drawMark(r, X, 558, 30, C.paper);
    drawText(r, MONO, "HEARD ON ONUS", X + 40, 582, 20, C.paper, 1.6);
  }
  if (input.footer) {
    const f = ellipsize(MONO, clean(MONO, input.footer), 18, W - 260);
    drawText(r, MONO, f, X + W - measure(MONO, f, 18), 581, 18, C.muted);
  }
  return r;
}

export async function renderCard(input: CardInput, deflate: Deflate): Promise<Uint8Array> {
  return encodePng(drawCard(input), deflate);
}
export { encodePng } from "./raster";
