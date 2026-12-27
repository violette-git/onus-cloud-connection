/**
 * The pictures of a video clip, one per moment, drawn on a 2D canvas. Three looks over the song's own cover plate:
 *
 * signal: the player's halftone dots, grown to the width of the screen. The place in the clip is the transmitter
 *         and every sound leaves it to both sides, bass at the bottom and treble at the top.
 * print:  the plate, with the flare and acid inks slipping out from behind it on bass and treble.
 * tape:   the title as big as it fits, over a strip of dots.
 *
 * Only ONUS's own drawings go on the canvas (never a cover from another site, which would also lock the canvas).
 * Everything that stands still is drawn once in prepareClip, so a phone can keep up while it records.
 */
import { END_S, clipLayout, type Box, type ClipLayout, type ClipLook, type ClipShape } from "../features/new/clip";
import { FLYER_COLORS as C, cutPath, drawMark, drawText, ellipsize, fitTitle, loadFonts, setDisplay, setMono, shortUrl, svgImage, tape, widthOf, type Ctx } from "../flyer";
import { MARK_H, MARK_W } from "../mark";
import { plateSpec, plateSvg } from "../plate";

const ACID = "#D7FF3F";

/** What the looks read from a song. lib/levels/levels.ts Levels is one. */
export interface ClipLevels {
  readonly seconds: number;
  at(band: number, t: number): number;
  low(t: number): number;
  high(t: number): number;
  hit(t: number): number;
}

/** A slow swell, for a song whose sound has not been measured yet. */
export function calmLevels(seconds: number): ClipLevels {
  const at = (band: number, t: number) => 0.5 + 0.2 * Math.sin(t * 1.3 + band * 0.55) + 0.12 * Math.sin(t * 0.7 - band * 0.9);
  return { seconds, at, low: (t) => at(1, t) * 0.8, high: (t) => at(9, t) * 0.8, hit: () => 0 };
}

export interface ClipInfo {
  songId: string;
  /** Drawn as typed. */
  title: string;
  handle?: string | null;
  /** Names only: the tool or model, and the artist's AI label. */
  tags: string[];
  url: string;
  /** Simpler look: a flat plate and nothing tilted. */
  simple?: boolean;
}

export interface ClipScene {
  readonly layout: ClipLayout;
  /** Draws the moment `at` seconds into the clip, which starts `start` seconds into the song. */
  draw(ctx: Ctx, levels: ClipLevels, start: number, at: number, length: number): void;
}

function layer(w: number, h: number, paint: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("This browser cannot draw the clip.");
  paint(ctx);
  return c;
}

const deg = (n: number) => (n * Math.PI) / 180;

interface Dots {
  color: string;
  /** A dot's radius, 0 for none. */
  size: (cx: number, cy: number, row: number) => number;
}

/** A field of halftone dots, rows counted from the bottom. An `edge` keeps dots readable over a bright plate. */
function field(ctx: Ctx, box: Box, pitch: number, inks: Dots[], edge = 0) {
  const cols = Math.ceil(box.w / pitch);
  const rows = Math.floor(box.h / pitch);
  const left = box.x + (box.w - cols * pitch) / 2 + pitch / 2;
  for (const ink of inks) {
    const spots: number[] = [];
    for (let i = 0; i < cols; i++)
      for (let r = 0; r < rows; r++) {
        const cx = left + i * pitch;
        const cy = box.y + box.h - r * pitch - pitch / 2;
        const rad = ink.size(cx, cy, r);
        if (rad > 1.5) spots.push(cx, cy, rad);
      }
    for (const grow of edge ? [edge, 0] : [0]) {
      ctx.beginPath();
      for (let k = 0; k < spots.length; k += 3) {
        ctx.moveTo(spots[k]! + spots[k + 2]! + grow, spots[k + 1]!);
        ctx.arc(spots[k]!, spots[k + 1]!, spots[k + 2]! + grow, 0, 7);
      }
      ctx.fillStyle = grow ? C.night : ink.color;
      ctx.fill();
    }
  }
}

const band = (row: number, rows: number) => (rows > 1 ? (row / (rows - 1)) * 10.4 : 1);

/** Two inks that stand out from the plate and from each other: what has played, and what is still to come. */
function inksFor(seed: string): { played: string; ahead: string } {
  const ink = plateSpec(seed).ink;
  if (ink === C.flare) return { played: ACID, ahead: C.paper };
  return { played: C.flare, ahead: ink === C.paper ? ACID : C.paper };
}

/** The strip from the players, at any size: dots leave the place in the clip and thin out with distance. */
function transmit(ctx: Ctx, box: Box, pitch: number, levels: ClipLevels, t: number, p: number, colors: { played: string; ahead: string }, edge: number) {
  const place = box.x + p * box.w;
  const rows = Math.floor(box.h / pitch);
  const speed = box.w * 0.6;
  const far = box.w * 0.55;
  const size = (cx: number, r: number) => {
    const d = Math.abs(cx - place);
    const fall = Math.exp(-d / far);
    return Math.min(pitch * 0.5, Math.pow(levels.at(band(r, rows), t - d / speed), 1.7) * fall * (1.14 - (r / rows) * 0.4) * pitch * 0.7);
  };
  field(
    ctx,
    box,
    pitch,
    [
      { color: colors.ahead, size: (cx, _cy, r) => (cx > place ? size(cx, r) : 0) },
      { color: colors.played, size: (cx, _cy, r) => (cx > place ? 0 : size(cx, r)) },
    ],
    edge,
  );
  const mast = pitch * 0.8 + levels.hit(t) * (box.h - pitch);
  const wide = Math.max(6, pitch * 0.2);
  ctx.fillStyle = C.night;
  ctx.fillRect(place - wide / 2 - edge, box.y + box.h - mast - edge, wide + 2 * edge, mast + edge);
  ctx.fillStyle = C.paper;
  ctx.fillRect(place - wide / 2, box.y + box.h - mast, wide, mast);
}

/** Title, handle and tape labels. The last tapes that would not fit are left out, never cut. */
function words(ctx: Ctx, l: ClipLayout, info: ClipInfo, ink: string, soft: string, tapeInk: string, fromTop = false) {
  const { title: b } = l;
  const fit = fitTitle(ctx, info.title, b.w, b.h, l.titleLines, l.type[0], l.type[1]);
  ctx.fillStyle = ink;
  let y = b.y + fit.size * 0.8;
  // The words sit on the handle's side of their box, so a short title leaves no hole.
  if (!fromTop) y += Math.max(0, b.h - fit.lines.length * fit.size * 0.94);
  for (const line of fit.lines) {
    drawText(ctx, line, b.x, y, fit.squeeze);
    y += fit.size * 0.94;
  }
  if (info.handle) {
    setMono(ctx, 38, 600, 0);
    ctx.fillStyle = soft;
    ctx.fillText(ellipsize(ctx, `@${info.handle}`, l.handle.w, 1), l.handle.x, l.handle.y);
  }
  let x = l.tags.x;
  info.tags.forEach((tag, i) => {
    setMono(ctx, 34, 600, 0.04);
    if (x + ctx.measureText(tag).width + 38 > l.tags.right) return;
    x += tape(ctx, tag, x, l.tags.y, 34, tapeInk, info.simple ? 0 : deg(i % 2 ? 1.2 : -1.5)) + 18;
  });
}

/** The plate with the ONUS cut, as its own picture. */
function plateLayer(art: HTMLImageElement | null, s: number): HTMLCanvasElement {
  return layer(s, s, (x) => {
    cutPath(x, 0, 0, s, s, s * 0.092, s * 0.018);
    x.clip();
    x.fillStyle = C.plate;
    x.fillRect(0, 0, s, s);
    if (art) x.drawImage(art, 0, 0, s, s);
  });
}

/** The whole song's shape in faint ink, rising from the bottom edge: it fills what the apps cover with their buttons. */
function songShape(ctx: Ctx, l: ClipLayout, levels: ClipLevels, start: number, length: number, color: string) {
  const h = l.h - (l.safe.y + l.safe.h) - 40;
  if (h < 100) return;
  const pitch = 36;
  const rows = Math.floor(h / pitch);
  const size = (cx: number, r: number) => {
    const t = (cx / l.w) * levels.seconds;
    const step = levels.seconds / (l.w / pitch) / 4;
    let v = 0;
    for (let k = 0; k < 4; k++) v += levels.at(band(r, rows), t + k * step);
    return Math.min(pitch * 0.5, Math.pow(v / 4, 1.7) * (1.1 - (r / rows) * 0.36) * pitch * 0.66);
  };
  const inClip = (cx: number) => {
    const t = (cx / l.w) * levels.seconds;
    return t >= start - levels.seconds / 60 && t <= start + length;
  };
  field(ctx, { x: 0, y: l.h - h, w: l.w, h }, pitch, [
    { color, size: (cx, _cy, r) => (inClip(cx) ? 0 : size(cx, r)) },
    { color: C.flare, size: (cx, _cy, r) => (inClip(cx) ? size(cx, r) : 0) },
  ]);
}

/** The last second and a half: the mark, who made it, and where to hear the rest. */
function endCard(l: ClipLayout, info: ClipInfo): HTMLCanvasElement {
  return layer(l.w, l.h, (x) => {
    x.fillStyle = C.night;
    x.fillRect(0, 0, l.w, l.h);
    const mid = l.safe.y + l.safe.h / 2;
    const tall = l.h > l.w;
    const mark = tall ? 420 : 300;
    const top = mid - (tall ? 440 : 350);
    drawMark(x, (l.w - (mark * MARK_W) / MARK_H) / 2, top, mark, C.paper);
    x.textAlign = "left";
    const center = (text: string, y: number, squeeze: number) => drawText(x, text, (l.w - widthOf(x, text, squeeze)) / 2, y, squeeze);
    // Two spaces: one is too thin to read in letters this narrow.
    const line = "HEAR  ALL  OF  IT  ON  ONUS";
    let size = 130;
    let sq = setDisplay(x, size);
    while (widthOf(x, line, sq) > l.safe.w && size > 60) sq = setDisplay(x, (size -= 4));
    x.fillStyle = ACID;
    let y = top + mark + size * 1.25;
    center(line, y, sq);
    if (info.handle) {
      setMono(x, 54, 700, 0);
      x.fillStyle = C.paper;
      y += 100;
      center(ellipsize(x, `@${info.handle}`, l.safe.w, 1), y, 1);
    }
    const addr = shortUrl(info.url);
    let px = 38;
    setMono(x, px, 500, 0);
    while (x.measureText(addr).width > l.safe.w && px > 24) setMono(x, --px, 500, 0);
    x.fillStyle = C.muted;
    center(ellipsize(x, addr, l.safe.w, 1), y + 76, 1);
  });
}

export async function prepareClip(info: ClipInfo, shape: ClipShape, look: ClipLook): Promise<ClipScene> {
  await loadFonts();
  const l = clipLayout(shape, look);
  const { ink } = plateSpec(info.songId);
  const art = await svgImage(plateSvg({ seed: info.songId, title: info.title }, info.simple ? "flat" : "art", l.art.w)).catch(() => null);
  const plate = plateLayer(art, l.art.w);
  const end = endCard(l, info);
  const colors = inksFor(info.songId);

  const dark = look !== "tape";
  const text = layer(l.w, l.h, (x) => words(x, l, info, dark ? C.paper : C.night, dark ? C.muted : C.night, C.paper, !dark));
  // The title alone in a second ink, for the slip on a kick.
  const slip = dark ? null : layer(l.w, l.h, (x) => words(x, l, { ...info, handle: null, tags: [] }, ink === C.flare ? ACID : C.flare, C.night, C.paper, true));

  // Drawn again only when the start or the levels change.
  let back: { of: ClipLevels; start: number; at: HTMLCanvasElement } | null = null;
  const backdrop = (levels: ClipLevels, start: number, length: number) => {
    if (!back || back.of !== levels || back.start !== start)
      back = {
        of: levels,
        start,
        at: layer(l.w, l.h, (x) => {
          x.fillStyle = dark ? C.night : ink;
          x.fillRect(0, 0, l.w, l.h);
          if (look === "signal") x.drawImage(plate, l.art.x, l.art.y);
          if (dark && look !== "print") songShape(x, l, levels, start, length, C.rule);
        }),
      };
    return back.at;
  };

  const body = (ctx: Ctx, levels: ClipLevels, t: number, p: number) => {
    if (look === "signal") {
      transmit(ctx, l.dots, l.pitch, levels, t, p, colors, 5);
      ctx.drawImage(text, 0, 0);
      return;
    }
    const kick = levels.hit(t);
    const { x, y, w: s } = l.art;
    if (look === "print") {
      const cx = x + s / 2;
      const cy = y + s / 2;
      const reach = Math.hypot(l.w, l.h) / 2;
      field(ctx, l.dots, l.pitch, [
        {
          color: C.rule,
          size: (dx, dy, r) => {
            // Never behind the words, and nothing to draw under the plate.
            if (dy > l.title.y - 30 && dy < l.handle.y + 40) return 0;
            if (Math.abs(dx - cx) < s / 2 - 30 && Math.abs(dy - cy) < s / 2 - 30) return 0;
            const d = Math.hypot(dx - cx, dy - cy);
            return Math.pow(levels.at((d / reach) * 10, t - d / 900), 1.5) * (1.15 - (d / reach) * 0.7) * l.pitch * (r % 2 ? 0.46 : 0.5);
          },
        },
      ]);
      const unit = s / 340;
      const low = Math.pow(levels.low(t), 1.5);
      const high = Math.pow(levels.high(t), 1.5);
      const sheet = (color: string, dx: number, dy: number, turn: number) => {
        ctx.save();
        ctx.translate(cx + dx, cy + dy);
        ctx.rotate(turn);
        ctx.fillStyle = color;
        cutPath(ctx, -s / 2, -s / 2, s, s, s * 0.092, s * 0.018);
        ctx.fill();
        ctx.restore();
      };
      const down = (5 + low * 26) * unit;
      // A plate in one of the two inks would swallow it: paper takes its place.
      sheet(ink === C.flare ? C.paper : C.flare, down, down, deg(info.simple ? 0 : kick * 3.2));
      sheet(ink === ACID ? C.paper : ACID, -(4 + high * 24) * unit, (high * 14 - 6) * unit, deg(info.simple ? 0 : kick * -1.6));
      const grown = s * (1 + kick * 0.025);
      ctx.drawImage(plate, cx - grown / 2, cy - grown / 2, grown, grown);
      ctx.drawImage(text, 0, 0);
      return;
    }
    if (slip) {
      const off = 6 + kick * 26;
      ctx.drawImage(slip, off, off);
    }
    ctx.drawImage(text, 0, 0);
    ctx.save();
    const b = l.dots;
    ctx.translate(l.w / 2, b.y + b.h / 2);
    if (!info.simple) ctx.rotate(deg(-3));
    ctx.translate(-l.w / 2, -(b.y + b.h / 2));
    ctx.fillStyle = C.night;
    ctx.fillRect(b.x, b.y - 30, b.w, b.h + 60);
    // Inside the picture, not inside the wider band, so the place starts at the left edge.
    transmit(ctx, { ...b, x: 0, w: l.w }, l.pitch, levels, t, p, { played: ink, ahead: ink === C.paper ? C.flare : C.paper }, 0);
    ctx.restore();
    // A night edge, so the plate shows on its own ink.
    ctx.fillStyle = C.night;
    cutPath(ctx, x - 10, y - 10, s + 20, s + 20, s * 0.092 + 8, s * 0.018 + 8);
    ctx.fill();
    ctx.drawImage(plate, x, y);
  };

  return {
    layout: l,
    draw(ctx, levels, start, at, length) {
      const now = Math.max(0, Math.min(length, at));
      const over = now - (length - END_S);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      if (over < 0.2) {
        ctx.drawImage(backdrop(levels, start, length), 0, 0);
        body(ctx, levels, start + now, now / length);
      }
      if (over > 0) {
        ctx.globalAlpha = Math.min(1, over / 0.2);
        ctx.drawImage(end, 0, 0);
        ctx.globalAlpha = 1;
      }
    },
  };
}
