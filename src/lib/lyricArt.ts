/**
 * The lyric card: 1 to 4 lines of a song as a picture, 1080 x 1350 or 1080 x 1920, drawn on a canvas with the
 * share flyer's tools (flyer.ts). Three looks:
 *
 * quote: the lines huge in paper on night, the song's plate small beside its name.
 * ink:   a sheet of acid or flare with everything in ink.
 * print: the plate behind it all, the lines on strips of paper tape.
 *
 * Only ONUS's own plate goes on a card, never a cover from another site. Lines are drawn as the artist wrote them.
 */
import { CARD_SIZE, type CardLook, type CardShape } from "./features/new/lyricCard";
import { FLYER_COLORS as C, cutPath, drawMark, drawText, ellipsize, fitTitle, halftoneCorner, loadFonts, posterize, setDisplay, setMono, shortUrl, svgImage, tape, widthOf, wrap, type Ctx } from "./flyer";
import { MARK_H, MARK_W } from "./mark";
import { plateSpec, plateSvg } from "./plate";

const ACID = "#D7FF3F";
const M = 90;

export interface LyricArt {
  songId: string;
  title: string;
  handle?: string | null;
  /** Names only: the tool or model, and the artist's AI label. */
  tags: string[];
  url: string;
  lines: string[];
  look: CardLook;
  shape: CardShape;
  /** Simpler look: a flat plate, no dots and nothing tilted. */
  simple?: boolean;
}

interface Fit {
  size: number;
  squeeze: number;
  /** Rows per lyric line. */
  lines: string[][];
  height: number;
}

/** Rows within a line stand close; the next line gets a little air, so a wrapped line still reads as one. */
const LEAD = 0.95;

/** Wraps into the same number of rows, but evenly, so no word is left alone on the last one. */
function even(ctx: Ctx, line: string, maxW: number, squeeze: number): string[] {
  let rows = wrap(ctx, line, maxW, squeeze);
  const longest = Math.max(...line.split(/\s+/).map((w) => widthOf(ctx, w, squeeze)));
  for (let w = maxW - 20; w >= longest; w -= 20) {
    const next = wrap(ctx, line, w, squeeze);
    if (next.length > rows.length) break;
    rows = next;
  }
  return rows;
}

/** The biggest letters the lines fit in. A long word is only broken when even the smallest size can't hold it. */
function fitLines(ctx: Ctx, lines: string[], maxW: number, maxH: number, most: number, least: number, air: number): Fit {
  const words = lines.flatMap((l) => l.split(/\s+/));
  for (let size = most; ; size -= 4) {
    const squeeze = setDisplay(ctx, size);
    const rows = lines.map((l) => wrap(ctx, l, maxW, squeeze));
    const height = rows.flat().length * size * LEAD + (lines.length - 1) * size * air;
    const whole = words.every((w) => widthOf(ctx, w, squeeze) <= maxW);
    if (size <= least || (whole && height <= maxH)) return { size, squeeze, lines: lines.map((l) => even(ctx, l, maxW, squeeze)), height };
  }
}

function drawLines(ctx: Ctx, fit: Fit, x: number, top: number, air: number) {
  setDisplay(ctx, fit.size);
  let y = top + fit.size * 0.8;
  for (const rows of fit.lines) {
    for (const row of rows) {
      drawText(ctx, row, x, y, fit.squeeze);
      y += fit.size * LEAD;
    }
    y += fit.size * air;
  }
}

/** Every row on its own strip of tape, a hair off level. All the paper first, so no strip covers the tail of a g. */
function drawTapes(ctx: Ctx, fit: Fit, x: number, top: number, air: number, simple: boolean) {
  setDisplay(ctx, fit.size);
  const pad = fit.size * 0.22;
  const step = fit.size * LEAD;
  for (const part of ["paper", "words"] as const) {
    let y = top;
    let n = 0;
    for (const rows of fit.lines) {
      for (const row of rows) {
        ctx.save();
        ctx.translate(x, y + step / 2);
        if (!simple) ctx.rotate(((n % 2 ? 0.5 : -0.6) * Math.PI) / 180);
        ctx.fillStyle = part === "paper" ? C.paper : C.night;
        if (part === "paper") ctx.fillRect(0, -step / 2 - 1, widthOf(ctx, row, fit.squeeze) + pad * 2, step + fit.size * 0.07);
        else drawText(ctx, row, pad, fit.size * 0.3, fit.squeeze);
        ctx.restore();
        y += step;
        n++;
      }
      y += fit.size * air;
    }
  }
}

/** Song, artist, tags, mark and address, META tall from `top`. */
const META = 300;
function meta(ctx: Ctx, art: LyricArt, top: number, x: number, right: number, ink: string, soft: string, rule: string) {
  const w = right - x;
  const fit = fitTitle(ctx, art.title, w, 76, 1, 76, 48);
  ctx.fillStyle = ink;
  drawText(ctx, fit.lines[0] ?? "", x, top + 62, fit.squeeze);
  if (art.handle) {
    setMono(ctx, 32, 600, 0);
    ctx.fillStyle = soft;
    ctx.fillText(ellipsize(ctx, `@${art.handle}`, w, 1), x, top + 108);
  }
  let tx = x;
  art.tags.forEach((t, i) => {
    setMono(ctx, 28, 600, 0.04);
    if (tx + ctx.measureText(t).width + 31 > right) return;
    tx += tape(ctx, t, tx, top + 152, 28, C.paper, art.simple ? 0 : ((i % 2 ? 1.2 : -1.2) * Math.PI) / 180) + 16;
  });
  ctx.fillStyle = rule;
  ctx.fillRect(M, top + 206, 1080 - 2 * M, 3);
  const markW = (44 * MARK_W) / MARK_H;
  drawMark(ctx, M, top + 232, 44, ink);
  setMono(ctx, 30, 700, 0.08);
  ctx.fillStyle = ink;
  ctx.fillText("ONUS", M + markW + 16, top + 265);
  const from = M + markW + 16 + ctx.measureText("ONUS").width + 28;
  let px = 24;
  setMono(ctx, px, 500, 0);
  const addr = shortUrl(art.url);
  while (ctx.measureText(addr).width > 1080 - M - from && px > 18) setMono(ctx, --px, 500, 0);
  ctx.fillStyle = soft;
  const shown = ellipsize(ctx, addr, 1080 - M - from, 1);
  ctx.fillText(shown, 1080 - M - ctx.measureText(shown).width, top + 264);
}

function platePicture(ctx: Ctx, img: HTMLImageElement | null, x: number, y: number, s: number) {
  ctx.save();
  cutPath(ctx, x, y, s, s, s * 0.12, s * 0.03);
  ctx.clip();
  ctx.fillStyle = C.plate;
  ctx.fillRect(x, y, s, s);
  if (img) ctx.drawImage(img, x, y, s, s);
  ctx.restore();
}

/** Night dots that grow toward the words at the bottom, so the plate fades out under them the way ink does. */
function nightfall(ctx: Ctx, w: number, from: number, to: number) {
  const pitch = 24;
  ctx.fillStyle = C.night;
  ctx.beginPath();
  for (let y = from, r = 0; y < to + pitch; y += pitch, r++)
    for (let x = r % 2 ? pitch / 2 : 0; x < w + pitch; x += pitch) {
      const rad = ((y - from) / (to - from)) * pitch * 0.75;
      if (rad < 1) continue;
      ctx.moveTo(x + rad, y);
      ctx.arc(x, y, rad, 0, Math.PI * 2);
    }
  ctx.fill();
}

export async function renderLyricCard(art: LyricArt): Promise<Blob> {
  await loadFonts();
  const { w, h } = CARD_SIZE[art.shape];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("This browser cannot draw the card.");
  const bold = !art.simple;
  // Stories cover the top and the bottom of the picture with their own buttons.
  const top = art.shape === "story" ? 250 : 84;
  const bottom = art.shape === "story" ? 1580 : 1290;
  const foot = bottom - META;
  const { ink } = plateSpec(art.songId);
  const plate = art.look === "ink" ? null : await svgImage(plateSvg({ seed: art.songId, title: art.title }, art.simple ? "flat" : "art", art.look === "print" ? h : 400)).catch(() => null);

  if (art.look === "quote") {
    ctx.fillStyle = C.night;
    ctx.fillRect(0, 0, w, h);
    if (bold) halftoneCorner(ctx);
    // The opening mark, in the plate's own ink.
    setDisplay(ctx, 330);
    ctx.fillStyle = ink === C.paper ? ACID : ink;
    ctx.fillText("\u201C", M - 12, top + 236);
    const from = top + 150;
    const fit = fitLines(ctx, art.lines, w - 2 * M, foot - 50 - from, 236, 60, 0.2);
    ctx.fillStyle = C.paper;
    drawLines(ctx, fit, M, from + Math.max(0, (foot - 50 - from - fit.height) * 0.5), 0.2);
    platePicture(ctx, plate, M, foot + 4, 176);
    meta(ctx, art, foot, M + 176 + 30, w - M, C.paper, C.muted, C.rule);
  } else if (art.look === "ink") {
    ctx.fillStyle = ink === C.flare ? C.flare : ACID;
    ctx.fillRect(0, 0, w, h);
    if (bold) halftoneCorner(ctx, "rgb(14 13 11 / 0.16)");
    const fit = fitLines(ctx, art.lines, w - 2 * M, foot - 70 - top, 280, 60, 0.2);
    ctx.fillStyle = C.night;
    drawLines(ctx, fit, M, top + Math.max(0, (foot - 70 - top - fit.height) * 0.4), 0.2);
    meta(ctx, art, foot, M, w - M, C.night, C.night, C.night);
  } else {
    ctx.fillStyle = C.plate;
    ctx.fillRect(0, 0, w, h);
    if (plate) ctx.drawImage(plate, (w - h) / 2, 0, h, h);
    if (bold) nightfall(ctx, w, foot - 420, foot - 36);
    ctx.fillStyle = C.night;
    ctx.fillRect(0, foot - 36, w, h - foot + 36);
    const fit = fitLines(ctx, art.lines, w - 2 * M - 40, foot - 90 - top, 200, 60, 0.28);
    drawTapes(ctx, fit, M - 24, top + Math.max(0, (foot - 90 - top - fit.height) * 0.6), 0.28, !bold);
    meta(ctx, art, foot, M, w - M, C.paper, C.muted, C.rule);
  }

  posterize(ctx, w, h);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The card could not be saved."))), "image/png"));
}
