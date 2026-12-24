/**
 * Images for the ONUS Discord Server Hub, in the same Pirate Signal look as the link preview card
 * and drawn without a browser:
 *   - the hub banner, 2100 x 600 (Discord lays the server name over its lower left, so that stays plain)
 *   - Text & Image cards, 1600 x 900, one per topic, each with its own riso ink.
 */
import { MARK_A, MARK_B, MARK_H } from "../lib/mark";
import { PLATE_INKS, plateTree } from "../lib/plate";
import { DISPLAY, MONO } from "./fonts.gen";
import { clockwise, pathFill, reverse } from "./path";
import type { Color, Deflate } from "./raster";
import { Raster, circlePoly, encodePng, hex, mul, rectPoly, rotate, scale, transformPoly, translate } from "./raster";
import { drawPlate } from "./svg";
import { drawText, measure } from "./text";

const C = {
  night: hex("#0E0D0B"),
  rule: hex("#3B382E"),
  paper: hex("#F3EEE2"),
  muted: hex("#B3AB99"),
};
const IDENT: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];

function cutD(x: number, y: number, w: number, h: number, big: number, small: number): string {
  return (
    `M${x + big} ${y}L${x + w - small} ${y}Q${x + w} ${y} ${x + w} ${y + small}` +
    `L${x + w} ${y + h - big}Q${x + w} ${y + h} ${x + w - big} ${y + h}` +
    `L${x + small} ${y + h}Q${x} ${y + h} ${x} ${y + h - small}` +
    `L${x} ${y + big}Q${x} ${y} ${x + big} ${y}Z`
  );
}

function drawMark(r: Raster, x: number, y: number, height: number, c: Color) {
  const m = mul(translate(x, y), scale(height / MARK_H));
  r.fill([...pathFill(MARK_A, m), ...pathFill(MARK_B, m)], c);
}

function halftone(r: Raster, cx: number, cy: number, reach: number, step: number, maxR: number, c: Color) {
  const dots = [];
  for (let x = cx % step; x < r.w; x += step) {
    for (let y = cy % step; y < r.h; y += step) {
      const rad = maxR * (1 - Math.hypot(x - cx, (y - cy) * 1.25) / reach);
      if (rad > 0.5) dots.push(circlePoly(x, y, rad, 12));
    }
  }
  r.fill(dots, c);
}

function tape(r: Raster, text: string, x: number, y: number, px: number, tilt: number, fill: Color): number {
  const tracking = px * 0.04;
  const w = measure(MONO, text, px, tracking) + px * 1.1;
  const h = px * 1.7;
  const m = rotate(tilt, x, y);
  r.fill([transformPoly(rectPoly(x, y - h / 2, w, h), m)], fill);
  drawText(r, MONO, text, x + px * 0.55, y + px * 0.36, px, C.night, tracking, { m });
  return w;
}

/** A square plate with the ONUS cut and a print shadow in the given ink. */
function plate(r: Raster, seed: string, PX: number, PY: number, S: number, shadowInk: Color) {
  const BIG = Math.round(S * 0.09);
  const SMALL = Math.round(S * 0.019);
  const OFF = Math.round(S * 0.022);
  const shadow = pathFill(cutD(PX + OFF, PY + OFF, S, S, BIG, SMALL), IDENT);
  r.fill(shadow, shadowInk, { clip: { x0: PX + S - BIG, y0: PY, x1: PX + S + OFF + 2, y1: PY + S + OFF + 2 } });
  r.fill(shadow, shadowInk, { clip: { x0: PX, y0: PY + S - BIG, x1: PX + S - BIG, y1: PY + S + OFF + 2 } });
  drawPlate(r, plateTree({ seed }, "art"), PX, PY, S);
  const cutAway = pathFill(cutD(PX, PY, S, S, BIG, SMALL), IDENT).map(reverse);
  for (const [cx, cy, k] of [
    [PX, PY, BIG],
    [PX + S - SMALL, PY, SMALL],
    [PX + S - BIG, PY + S - BIG, BIG],
    [PX, PY + S - SMALL, SMALL],
  ] as [number, number, number][]) {
    const clip = { x0: cx - 1, y0: cy - 1, x1: cx + k + 1, y1: cy + k + 1 };
    r.fill([clockwise(rectPoly(PX, PY, S, S)), ...cutAway], C.night, { clip, rule: "positive" });
    r.fill([...shadow.map(clockwise), ...cutAway], shadowInk, { clip, rule: "positive" });
  }
}

const exact = () => [...Object.values(C), ...PLATE_INKS.map(hex)];

/* ---------- hub banner ---------- */

export const HUB_W = 2100;
export const HUB_H = 600;

export function drawHubBanner(seed: string): Raster {
  const r = new Raster(HUB_W, HUB_H, C.night, exact());
  const acid = hex("#D7FF3F");
  const flare = hex("#FF5AA8");
  halftone(r, HUB_W * 0.62, 0, 620, 20, 5, C.rule);
  // Right: a wide band of plate, three squares side by side, cut together as one strip.
  const S = 420;
  plate(r, seed, HUB_W - 90 - S, 70, S, flare);
  // Left top: label and the headline on one line; the lower left stays plain for Discord's overlay.
  const X = 90;
  drawText(r, MONO, "ONUS / SERVER HUB", X, 120, 30, C.muted, 2.4);
  drawText(r, DISPLAY, "Where AI musicians", X, 250, 128, C.paper);
  drawText(r, DISPLAY, "hang out", X, 370, 128, acid);
  let tx = X + measure(DISPLAY, "hang out", 128) + 40;
  ["radio 24/7", "collabs", "feedback"].forEach((t, i) => {
    tx += tape(r, t, tx, 330, 30, i % 2 ? 1.6 : -1.8, i === 0 ? flare : C.paper) + 18;
  });
  const right = "ONUS.SOCIAL";
  drawText(r, MONO, right, HUB_W - 90 - S - 60 - measure(MONO, right, 30, 2.4), 540, 30, C.muted, 2.4);
  return r;
}

/* ---------- Text & Image cards ---------- */

export const CARD_W = 1600;
export const CARD_H = 900;

export interface HubCard {
  /** File name without .png */
  slug: string;
  kicker: string;
  lines: string[];
  ink: string;
  tags: string[];
  footer: string;
  seed: string;
}

export function drawHubCard(card: HubCard): Raster {
  const r = new Raster(CARD_W, CARD_H, C.night, exact());
  const ink = hex(card.ink);
  halftone(r, CARD_W, CARD_H, 640, 20, 4.5, C.rule);
  const S = 560;
  plate(r, card.seed, CARD_W - 90 - S, 110, S, ink);

  const X = 90;
  r.fill([rectPoly(X, 96, 14, 14)], ink);
  drawText(r, MONO, card.kicker.toUpperCase(), X + 30, 110, 30, C.muted, 2.4);
  const size = card.lines.length > 2 ? 128 : 156;
  let y = 170 + size * 0.78;
  card.lines.forEach((line, i) => {
    if (i) y += size * 0.92;
    drawText(r, DISPLAY, line, X, y, size, i === card.lines.length - 1 ? ink : C.paper);
  });
  let tx = X;
  card.tags.forEach((t, i) => {
    tx += tape(r, t, tx, y + 100, 30, i % 2 ? 1.4 : -1.6, i === 0 ? ink : C.paper) + 18;
  });

  r.fill([rectPoly(X, 770, CARD_W - 2 * X, 3)], C.rule);
  drawMark(r, X, 798, 44, C.paper);
  drawText(r, MONO, card.footer, X + 62, 832, 30, C.paper, 2.2);
  return r;
}

export const encode = (r: Raster, deflate: Deflate) => encodePng(r, deflate);
