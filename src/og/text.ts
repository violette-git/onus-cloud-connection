/** Text from glyph outlines (src/og/fonts.gen.ts): cleaning, measuring, wrapping, drawing. */
import type { GlyphFont } from "./fonts.gen";
import type { Color, FillOptions, Matrix, Poly, Raster } from "./raster";
import { mul, scale, translate } from "./raster";
import { pathFill } from "./path";

export function has(font: GlyphFont, ch: string): boolean {
  return font.glyphs[String(ch.codePointAt(0))] !== undefined;
}

/**
 * Keeps only characters the font can draw: tries the character, then its base letter (é from
 * NFKD), else drops it. Whitespace runs become one space. Emoji and scripts the font lacks vanish,
 * which is fine: the page's real title still travels in og:title.
 */
export function clean(font: GlyphFont, s: string): string {
  let out = "";
  for (const ch of Array.from(s.normalize("NFC"))) {
    if (/\s/u.test(ch)) {
      out += " ";
      continue;
    }
    if (has(font, ch)) {
      out += ch;
      continue;
    }
    const base = ch.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    for (const b of Array.from(base)) if (has(font, b)) out += b;
  }
  return out.replace(/ {2,}/g, " ").trim();
}

export function measure(font: GlyphFont, text: string, size: number, tracking = 0): number {
  let w = 0;
  const chars = Array.from(text);
  for (const ch of chars) {
    const g = font.glyphs[String(ch.codePointAt(0))];
    w += g ? g[0] : font.upm * 0.5;
  }
  return (w * size) / font.upm + tracking * Math.max(0, chars.length - 1);
}

/** Polygons for a line of text with its baseline at (x, y), in device space under m. */
export function textPolys(font: GlyphFont, text: string, x: number, y: number, size: number, tracking = 0, m?: Matrix): Poly[] {
  const k = size / font.upm;
  const polys: Poly[] = [];
  let pen = x;
  for (const ch of Array.from(text)) {
    const g = font.glyphs[String(ch.codePointAt(0))];
    if (!g) {
      pen += size * 0.5 + tracking;
      continue;
    }
    if (g[1]) {
      let gm = mul(translate(pen, y), scale(k, -k));
      if (m) gm = mul(m, gm);
      polys.push(...pathFill(g[1], gm));
    }
    pen += g[0] * k + tracking;
  }
  return polys;
}

export function drawText(r: Raster, font: GlyphFont, text: string, x: number, y: number, size: number, c: Color, tracking = 0, opt?: FillOptions & { m?: Matrix }) {
  const polys = textPolys(font, text, x, y, size, tracking, opt?.m);
  if (polys.length) r.fill(polys, c, opt);
}

export function ellipsize(font: GlyphFont, text: string, size: number, max: number, tracking = 0): string {
  if (measure(font, text, size, tracking) <= max) return text;
  const chars = Array.from(text);
  while (chars.length && measure(font, `${chars.join("").trimEnd()}…`, size, tracking) > max) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

/** Word wrap; words longer than a line break between characters. */
export function wrap(font: GlyphFont, text: string, size: number, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    if (!word) continue;
    const next = line ? `${line} ${word}` : word;
    if (measure(font, next, size) <= max) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    let piece = "";
    for (const ch of Array.from(word)) {
      if (piece && measure(font, piece + ch, size) > max) {
        lines.push(piece);
        piece = ch;
      } else piece += ch;
    }
    line = piece;
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest size (from `big` down to `small`) where the text fits in `maxLines`; else ellipsis on the last line. */
export function fit(font: GlyphFont, text: string, maxW: number, maxLines: number, big: number, small: number, step = 4): { size: number; lines: string[] } {
  for (let size = big; size >= small; size -= step) {
    const lines = wrap(font, text, size, maxW);
    if (lines.length <= maxLines) return { size, lines };
  }
  const lines = wrap(font, text, small, maxW);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = ellipsize(font, `${lines[maxLines - 1]}…`, small, maxW);
  }
  return { size: small, lines };
}
