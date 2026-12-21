/**
 * The ONUS Discord banner: a 1920 x 1080 PNG (16:9, Discord's server banner shape) in the same
 * Pirate Signal look as the link preview card, drawn without a browser. Used as the server banner
 * and at the top of #welcome.
 *
 * Left: ONUS / COMMUNITY label, the headline in condensed display type, paper tape tags.
 * Right: an acid plate with the ONUS cut and a flare print shadow. Footer: mark, site, radio.
 */
import { MARK_A, MARK_B, MARK_H } from "../lib/mark";
import { PLATE_INKS, plateTree } from "../lib/plate";
import { DISPLAY, MONO } from "./fonts.gen";
import { clockwise, pathFill, reverse } from "./path";
import type { Color, Deflate } from "./raster";
import { Raster, circlePoly, encodePng, hex, mul, rectPoly, rotate, scale, transformPoly, translate } from "./raster";
import { drawPlate } from "./svg";
import { drawText, measure } from "./text";

export const BANNER_W = 1920;
export const BANNER_H = 1080;

const C = {
  night: hex("#0E0D0B"),
  rule: hex("#3B382E"),
  paper: hex("#F3EEE2"),
  muted: hex("#B3AB99"),
  acid: hex("#D7FF3F"),
  flare: hex("#FF5AA8"),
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
      const d = Math.hypot(x - cx, (y - cy) * 1.25);
      const rad = maxR * (1 - d / reach);
      if (rad <= 0.5) continue;
      dots.push(circlePoly(x, y, rad, 12));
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

function plate(r: Raster, seed: string, PX: number, PY: number, S: number) {
  const BIG = Math.round(S * 0.09);
  const SMALL = Math.round(S * 0.019);
  const OFF = Math.round(S * 0.02);
  const shadow = pathFill(cutD(PX + OFF, PY + OFF, S, S, BIG, SMALL), IDENT);
  r.fill(shadow, C.flare, { clip: { x0: PX + S - BIG, y0: PY, x1: PX + S + OFF + 2, y1: PY + S + OFF + 2 } });
  r.fill(shadow, C.flare, { clip: { x0: PX, y0: PY + S - BIG, x1: PX + S - BIG, y1: PY + S + OFF + 2 } });
  drawPlate(r, plateTree({ seed }, "art"), PX, PY, S);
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
}

export interface BannerInput {
  /** Seed for the plate art (pick one whose plate is the acid interlock tile). */
  seed: string;
  headline?: string[];
  tags?: string[];
}

export function drawBanner(input: BannerInput): Raster {
  const r = new Raster(BANNER_W, BANNER_H, C.night, [...Object.values(C), ...PLATE_INKS.map(hex)]);
  halftone(r, BANNER_W, 0, 760, 22, 5, C.rule);
  halftone(r, 0, BANNER_H, 520, 22, 4, C.rule);

  // Right: the plate.
  const S = 720;
  plate(r, input.seed, BANNER_W - 110 - S, 120, S);

  // Left column.
  const X = 110;
  drawText(r, MONO, "ONUS / COMMUNITY", X, 186, 34, C.muted, 2.6);
  const lines = input.headline ?? ["Where AI", "musicians", "hang out"];
  const size = 188;
  let y = 250 + size * 0.78;
  lines.forEach((line, i) => {
    if (i) y += size * 0.92;
    drawText(r, DISPLAY, line, X, y, size, i === lines.length - 1 ? C.acid : C.paper);
  });

  let tx = X;
  const ty = y + 104;
  (input.tags ?? ["songs", "collabs", "feedback", "radio 24/7"]).forEach((t, i) => {
    tx += tape(r, t, tx, ty, 34, i % 2 ? 1.4 : -1.8, i === 3 ? C.flare : C.paper) + 22;
  });

  // Footer.
  r.fill([rectPoly(X, 930, BANNER_W - 2 * X, 3)], C.rule);
  drawMark(r, X, 962, 52, C.paper);
  drawText(r, MONO, "ONUS.SOCIAL", X + 72, 1003, 36, C.paper, 2.8);
  const right = "ONUS RADIO / LIVE 24/7";
  drawText(r, MONO, right, BANNER_W - X - measure(MONO, right, 32, 2.4), 1002, 32, C.muted, 2.4);
  return r;
}

export async function renderBanner(input: BannerInput, deflate: Deflate): Promise<Uint8Array> {
  return encodePng(drawBanner(input), deflate);
}
