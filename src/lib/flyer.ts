/**
 * The share flyer: a 1080 x 1350 PNG drawn on canvas in the Pirate Signal look. The cover plate
 * (or the wax seal) big, the title in condensed display type, the @handle, tags as tape labels,
 * the ONUS mark and a "HEARD ON ONUS" footer with the page's short address as plain text.
 *
 * Text on fills is always ink on paper or a bright ink (6.7:1 or better). Nothing private goes on
 * a flyer: a sealed song's flyer says only "A SEALED SONG FOR SOMEONE".
 *
 * Canvas fontStretch is missing in some browsers (older Safari, Firefox). There the condensed
 * headline is drawn at normal width and squeezed with ctx.scale(0.62, 1), which looks close.
 */
import { MARK_A, MARK_B, MARK_H, MARK_W } from "./mark";
import { PLATE_INKS, plateSpec, plateSvg } from "./plate";
import { sealSvg } from "./seal";
import { canShareFiles, saveFile, shareFile } from "../native/onusShare";
import { isOnusApp } from "./socialAuthCore";

export interface FlyerInput {
  /** ONUS's own label for the kind of page, e.g. "Song", "Musician", "Request". */
  kind: string;
  /** The big line. User content is drawn exactly as typed (never uppercased). */
  title: string;
  /** Seed for the cover plate (song id, handle...). */
  seed: string;
  /** Title for the plate's glyph and piano-roll patterns, when it may be shown. */
  plateTitle?: string;
  handle?: string | null;
  tags?: string[] | null;
  /** The full address of the page; drawn without https://. */
  url: string;
  /** "seal" draws the wax seal instead of a plate (sealed songs). */
  art?: "plate" | "seal";
  /** Simpler look: no tilt, no halftone, flat plate. */
  simple?: boolean;
  /** A rubber stamp over the art in condensed type, e.g. "CASE CLOSED". ONUS's own words only. */
  stamp?: string;
  /** Up to 3 boxed numbers under the title, e.g. { value: "14", label: "detectives guessed" }. */
  stats?: FlyerStat[] | null;
}

export interface FlyerStat {
  value: string;
  label: string;
}

export const FLYER_W = 1080;
export const FLYER_H = 1350;

/** The print colors, also used by the video clips (src/lib/clip/draw.ts). */
export const FLYER_COLORS = {
  night: "#0E0D0B",
  plate: "#1B1A15",
  rule: "#3B382E",
  paper: "#F3EEE2",
  muted: "#B3AB99",
  flare: "#FF5AA8",
  flareText: "#FF7DBA",
};
const C = FLYER_COLORS;
const DISPLAY = '"Archivo Variable", Archivo, "Arial Narrow", sans-serif';
const MONO = '"JetBrains Mono Variable", ui-monospace, Menlo, monospace';
const M = 90;

export type Ctx = CanvasRenderingContext2D & { fontStretch?: string; letterSpacing?: string };

export async function loadFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`800 64px "Archivo Variable"`),
      document.fonts.load(`400 32px "Archivo Variable"`),
      document.fonts.load(`600 28px "JetBrains Mono Variable"`),
    ]);
  } catch {
    /* Fallback fonts still draw a readable flyer. */
  }
}

export function svgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("art did not load"));
    };
    img.src = url;
  });
}

/** The ONUS cut: two opposite corners big, two small. */
export function cutPath(ctx: Ctx, x: number, y: number, w: number, h: number, big: number, small: number) {
  ctx.beginPath();
  ctx.moveTo(x + big, y);
  ctx.lineTo(x + w - small, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + small);
  ctx.lineTo(x + w, y + h - big);
  ctx.quadraticCurveTo(x + w, y + h, x + w - big, y + h);
  ctx.lineTo(x + small, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - small);
  ctx.lineTo(x, y + big);
  ctx.quadraticCurveTo(x, y, x + big, y);
  ctx.closePath();
}

export function drawMark(ctx: Ctx, x: number, y: number, height: number, color: string) {
  const s = height / MARK_H;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(MARK_A));
  ctx.fill(new Path2D(MARK_B));
  ctx.restore();
}

export function setMono(ctx: Ctx, px: number, weight = 600, tracking = 0.08) {
  ctx.font = `${weight} ${px}px ${MONO}`;
  if ("fontStretch" in ctx) ctx.fontStretch = "normal";
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${Math.round(px * tracking)}px`;
}

/** Condensed display face. Returns the horizontal squeeze to apply when the browser cannot stretch. */
export function setDisplay(ctx: Ctx, px: number): number {
  ctx.font = `800 ${px}px ${DISPLAY}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  if ("fontStretch" in ctx) {
    ctx.fontStretch = "extra-condensed";
    if (ctx.fontStretch === "extra-condensed") return 1;
  }
  return 0.62;
}

export function widthOf(ctx: Ctx, text: string, squeeze: number) {
  return ctx.measureText(text).width * squeeze;
}

/** Word wrap with character breaks for words longer than a line. */
export function wrap(ctx: Ctx, text: string, max: number, squeeze: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (widthOf(ctx, next, squeeze) <= max) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    let piece = "";
    for (const ch of Array.from(word)) {
      if (widthOf(ctx, piece + ch, squeeze) > max && piece) {
        lines.push(piece);
        piece = ch;
      } else piece += ch;
    }
    line = piece;
  }
  if (line) lines.push(line);
  return lines;
}

export function ellipsize(ctx: Ctx, text: string, max: number, squeeze: number): string {
  if (widthOf(ctx, text, squeeze) <= max) return text;
  const chars = Array.from(text);
  while (chars.length && widthOf(ctx, `${chars.join("").trimEnd()}…`, squeeze) > max) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

/** Biggest size from `most` down to `least` px where the title fits in maxLines lines and the height; else maxLines lines with an ellipsis. */
export function fitTitle(ctx: Ctx, text: string, maxW: number, maxH: number, maxLines = 3, most = 116, least = 60): { size: number; squeeze: number; lines: string[] } {
  for (let size = most; size >= least; size -= 4) {
    const squeeze = setDisplay(ctx, size);
    const lines = wrap(ctx, text, maxW, squeeze);
    if (lines.length <= maxLines && lines.length * size * 0.94 <= maxH) return { size, squeeze, lines };
  }
  const squeeze = setDisplay(ctx, least);
  const lines = wrap(ctx, text, maxW, squeeze);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = ellipsize(ctx, `${lines[maxLines - 1]}…`, maxW, squeeze);
  }
  return { size: least, squeeze, lines };
}

export function drawText(ctx: Ctx, text: string, x: number, y: number, squeeze: number) {
  if (squeeze === 1) {
    ctx.fillText(text, x, y);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squeeze, 1);
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Paper tape with ink text, tilted unless simple. Returns its width. */
export function tape(ctx: Ctx, text: string, x: number, y: number, px: number, fill: string, tilt: number): number {
  setMono(ctx, px, 600, 0.04);
  const w = ctx.measureText(text).width + px * 1.1;
  const h = px * 1.7;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.fillStyle = fill;
  ctx.fillRect(0, -h / 2, w, h);
  ctx.fillStyle = C.night;
  ctx.textBaseline = "middle";
  ctx.fillText(text, px * 0.55, 1);
  ctx.restore();
  ctx.textBaseline = "alphabetic";
  return w;
}

/**
 * A rubber stamp: flare (or paper) fill, an inset ink rule and ink condensed type (6.7:1 or better),
 * tilted and with an ink offset shadow unless simple.
 * (cx, cy) is its center; the stamp never gets wider than maxW.
 */
function stampMark(ctx: Ctx, text: string, cx: number, cy: number, maxW: number, tilt: number, fill: string, shadow: boolean) {
  let size = 150;
  let sq = setDisplay(ctx, size);
  const label = text.toUpperCase();
  while (widthOf(ctx, label, sq) + size * 0.7 > maxW && size > 56) sq = setDisplay(ctx, (size -= 6));
  const tw = widthOf(ctx, label, sq);
  const w = tw + size * 0.7;
  const h = size * 1.12;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  if (shadow) {
    ctx.fillStyle = C.night;
    ctx.fillRect(-w / 2 + 10, -h / 2 + 10, w, h);
  }
  ctx.fillStyle = fill;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = C.night;
  ctx.lineWidth = 6;
  ctx.strokeRect(-w / 2 + 14, -h / 2 + 14, w - 28, h - 28);
  ctx.fillStyle = C.night;
  ctx.textBaseline = "middle";
  drawText(ctx, label, -tw / 2, size * 0.06, sq);
  ctx.restore();
  ctx.textBaseline = "alphabetic";
}

/** Boxed numerals (paper box, ink mono numbers) with a mono label after each, on one row from x. */
function statRow(ctx: Ctx, stats: FlyerStat[], x: number, y: number, maxW: number) {
  let cx = x;
  for (const st of stats.slice(0, 3)) {
    setMono(ctx, 34, 700, 0);
    const vw = ctx.measureText(st.value).width + 28;
    setMono(ctx, 24, 600, 0.08);
    const label = st.label.toUpperCase();
    const lw = ctx.measureText(label).width;
    if (cx + vw + 14 + Math.min(lw, 60) > x + maxW) break;
    ctx.fillStyle = C.paper;
    ctx.fillRect(cx, y - 30, vw, 52);
    setMono(ctx, 34, 700, 0);
    ctx.fillStyle = C.night;
    ctx.fillText(st.value, cx + 14, y + 8);
    setMono(ctx, 24, 600, 0.08);
    ctx.fillStyle = C.paper;
    const room = x + maxW - (cx + vw + 14);
    const shown = ellipsize(ctx, label, room, 1);
    ctx.fillText(shown, cx + vw + 14, y + 4);
    cx += vw + 14 + ctx.measureText(shown).width + 36;
  }
}

export function halftoneCorner(ctx: Ctx, color: string = C.rule) {
  ctx.fillStyle = color;
  for (let x = FLYER_W - 6; x > FLYER_W - 560; x -= 16) {
    for (let y = 6; y < 520; y += 16) {
      const d = Math.hypot(FLYER_W - x, y);
      const r = 3.4 * (1 - d / 540);
      if (r <= 0.3) continue;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Snaps every channel to 16 levels. Halftone plates and anti-aliased type make many near-identical
 * colors, which PNG compresses badly; with fewer levels a flyer stays well under 400 KB and looks the same.
 */
export function posterize(ctx: Ctx, w = FLYER_W, h = FLYER_H) {
  const keep = new Set(
    [...Object.values(C), ...PLATE_INKS].map((hex) => parseInt(hex.slice(1), 16)),
  );
  try {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      // Flat areas in the brand colors stay exact; only in-between edge and dot colors are snapped.
      if (keep.has((d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!)) continue;
      d[i] = Math.round(d[i]! / 17) * 17;
      d[i + 1] = Math.round(d[i + 1]! / 17) * 17;
      d[i + 2] = Math.round(d[i + 2]! / 17) * 17;
    }
    ctx.putImageData(img, 0, 0);
  } catch {
    /* A canvas that cannot be read back is saved as drawn. */
  }
}

export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export async function renderFlyer(input: FlyerInput): Promise<Blob> {
  await loadFonts();
  const canvas = document.createElement("canvas");
  canvas.width = FLYER_W;
  canvas.height = FLYER_H;
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("This browser cannot draw the flyer.");
  const bold = !input.simple;

  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, FLYER_W, FLYER_H);
  if (bold) halftoneCorner(ctx);

  // Top line: ONUS / KIND, and the mark on the right.
  setMono(ctx, 26);
  ctx.fillStyle = C.muted;
  ctx.fillText(`ONUS / ${input.kind.toUpperCase()}`, M, 98);
  drawMark(ctx, FLYER_W - M - (66 * MARK_W) / MARK_H, 44, 66, C.paper);

  // The art: plate or seal, 780px square with the ONUS cut and a flare print shadow.
  const S = 780;
  const top = 140;
  const art = await svgImage(
    input.art === "seal" ? sealSvg("flyer", S) : plateSvg({ seed: input.seed, title: input.plateTitle }, input.simple ? "flat" : "art", S),
  ).catch(() => null);
  if (input.art === "seal") {
    ctx.fillStyle = C.plate;
    cutPath(ctx, M, top, S, S, 72, 14);
    ctx.fill();
    if (art) ctx.drawImage(art, M + 90, top + 90, S - 180, S - 180);
  } else {
    if (bold) {
      ctx.fillStyle = C.flare;
      cutPath(ctx, M + 12, top + 12, S, S, 72, 14);
      ctx.fill();
    }
    ctx.save();
    cutPath(ctx, M, top, S, S, 72, 14);
    ctx.clip();
    ctx.fillStyle = C.plate;
    ctx.fillRect(M, top, S, S);
    if (art) ctx.drawImage(art, M, top, S, S);
    ctx.restore();
  }

  // Right column: the kind in big condensed flare type, reading upward.
  ctx.save();
  ctx.translate(FLYER_W - M + 10, top + S);
  ctx.rotate(-Math.PI / 2);
  let side = 112;
  let sq = setDisplay(ctx, side);
  const sideText = input.kind.toUpperCase();
  while (widthOf(ctx, sideText, sq) > S && side > 60) sq = setDisplay(ctx, (side -= 8));
  ctx.fillStyle = C.flareText;
  ctx.textBaseline = "alphabetic";
  drawText(ctx, sideText, 0, 0, sq);
  ctx.restore();

  // Tags as tape labels over the plate's bottom edge, as typed.
  const tags = (input.tags ?? []).filter(Boolean).slice(0, 3);
  let tx = M - 14;
  tags.forEach((t, i) => {
    setMono(ctx, 28, 600, 0.04);
    const label = ellipsize(ctx, t, 300, 1);
    const est = ctx.measureText(label).width + 31;
    if (tx + est > M + S + 40) return;
    const tilt = bold ? ((i % 2 ? 1.2 : -1.5) * Math.PI) / 180 : 0;
    tx += tape(ctx, label, tx, top + S + 6, 28, C.paper, tilt) + 16;
  });

  // A stamp over the art, low and to the left so the plate still shows.
  if (input.stamp) {
    // A flare stamp would sink into a flare plate, so that one gets a paper stamp.
    const fill = input.art !== "seal" && plateSpec(input.seed).ink === C.flare ? C.paper : C.flare;
    stampMark(ctx, input.stamp, M + S * 0.5, top + S * 0.66, S * 0.86, bold ? (-7 * Math.PI) / 180 : 0, fill, bold);
  }

  // Title, fitted to the width in up to 3 lines (less room when a row of numbers follows).
  const stats = (input.stats ?? []).filter((st) => st.value && st.label);
  const titleTop = top + S + 74;
  const room = stats.length ? (input.handle ? 96 : 140) : input.handle ? 172 : 212;
  const fit = fitTitle(ctx, input.title, FLYER_W - 2 * M, room, stats.length ? (input.handle ? 1 : 2) : 3);
  ctx.fillStyle = C.paper;
  let y = titleTop + fit.size * 0.8;
  for (const line of fit.lines) {
    drawText(ctx, line, M, y, fit.squeeze);
    y += fit.size * 0.94;
  }

  // Handle.
  if (input.handle) {
    setMono(ctx, 32, 500, 0);
    ctx.fillStyle = C.muted;
    ctx.fillText(ellipsize(ctx, `@${input.handle}`, FLYER_W - 2 * M, 1), M, Math.min(y + 18, stats.length ? 1150 : 1212));
  }

  // Numbers row, just above the footer rule.
  if (stats.length) statRow(ctx, stats, M, 1196, FLYER_W - 2 * M);

  // Footer strip: rule, then the mark and HEARD ON ONUS, then the page's address as plain text.
  ctx.fillStyle = C.rule;
  ctx.fillRect(M, 1238, FLYER_W - 2 * M, 2);
  drawMark(ctx, M, 1256, 34, C.paper);
  setMono(ctx, 26, 700, 0.08);
  ctx.fillStyle = C.paper;
  ctx.fillText("HEARD ON ONUS", M + 46, 1284);
  let px = 24;
  setMono(ctx, px, 500, 0);
  const addr = shortUrl(input.url);
  while (ctx.measureText(addr).width > FLYER_W - 2 * M && px > 18) setMono(ctx, --px, 500, 0);
  ctx.fillStyle = C.muted;
  ctx.fillText(ellipsize(ctx, addr, FLYER_W - 2 * M, 1), M, 1322);

  posterize(ctx);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The flyer could not be saved."))), "image/png"));
}

/** "stuck": nothing was saved or shared, because this version of the phone app can do neither. */
export type FlyerResult = "shared" | "downloaded" | "cancelled" | "stuck";
/** What to say then. */
export const FLYER_STUCK = "This version of the app can't save files. Open the page in your phone's browser and do it there.";

/** Shares the file (a flyer's PNG, a clip's video) with the phone's share sheet or the Web Share API when it takes files, otherwise downloads it. */
export async function shareOrDownload(blob: Blob, filename: string, text: string, url: string): Promise<FlyerResult> {
  if (canShareFiles()) {
    try {
      return await shareFile(blob, filename, text, `${text} ${url}`);
    } catch {
      return download(blob, filename);
    }
  }
  const file = new File([blob], filename, { type: blob.type || "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: text, text: `${text} ${url}` });
      return "shared";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "cancelled";
      // Some browsers say yes to canShare and then refuse; fall through to a download.
    }
  }
  return download(blob, filename);
}

/** Saves the file to the device: its downloads, or the phone's own folders in the app (a picture goes to Pictures there). */
export async function download(blob: Blob, filename: string): Promise<"downloaded" | "cancelled" | "stuck"> {
  if (canShareFiles()) {
    return (await saveFile(blob, filename)) ? "downloaded" : "cancelled";
  }
  // A download link does nothing at all in the app's own window.
  if (isOnusApp(navigator.userAgent)) return "stuck";
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 4000);
  return "downloaded";
}

export function flyerFilename(name: string, kind = "flyer", ending = "png"): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `onus-${kind}${slug ? `-${slug}` : ""}.${ending}`;
}
