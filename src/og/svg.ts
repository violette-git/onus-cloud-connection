/**
 * Draws the cover plate node tree from src/lib/plate.ts with the raster, so the link preview art
 * is the same plate the app shows. Supports exactly what plates use: g, rect, circle, path, text,
 * defs with pattern (userSpaceOnUse tiles), linearGradient and a gradient mask, fill, stroke,
 * stroke-width, stroke-opacity and translate/rotate/scale transforms.
 */
import type { SvgNode } from "../lib/plate";
import { DISPLAY } from "./fonts.gen";
import { pathFill, pathStroke, clockwise, reverse } from "./path";
import type { Color, Matrix, Poly, Raster, Rect } from "./raster";
import { circlePoly, hex, mul, rotate, roundRectPoly, scale, transformPoly, translate } from "./raster";
import { has, textPolys, measure } from "./text";

interface Ctx {
  m: Matrix;
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeOpacity: number;
  mask?: (x: number, y: number) => number;
}

type Defs = Map<string, SvgNode>;

export function parseTransform(s: string): Matrix {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  const re = /(translate|scale|rotate|matrix)\s*\(([^)]*)\)/g;
  let t: RegExpExecArray | null;
  while ((t = re.exec(s))) {
    const a = t[2]!
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    let n: Matrix;
    switch (t[1]) {
      case "translate":
        n = translate(a[0] ?? 0, a[1] ?? 0);
        break;
      case "scale":
        n = scale(a[0] ?? 1, a[1] ?? a[0] ?? 1);
        break;
      case "rotate":
        n = rotate(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
        break;
      default:
        n = [a[0] ?? 1, a[1] ?? 0, a[2] ?? 0, a[3] ?? 1, a[4] ?? 0, a[5] ?? 0];
    }
    m = mul(m, n);
  }
  return m;
}

function invert(m: Matrix): Matrix {
  const det = m[0] * m[3] - m[1] * m[2];
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}

function color(s: string): Color | null {
  if (!s || s === "none" || s.startsWith("url(")) return null;
  let h = s.replace("#", "");
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  return hex(h);
}

const refId = (s: string) => s.match(/url\(#([^)]+)\)/)?.[1] ?? null;
const num = (v: unknown, d = 0) => (v === undefined ? d : Number(v));

function bboxOf(polys: Poly[]): Rect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of polys)
    for (let i = 0; i < p.length; i += 2) {
      x0 = Math.min(x0, p[i]!);
      x1 = Math.max(x1, p[i]!);
      y0 = Math.min(y0, p[i + 1]!);
      y1 = Math.max(y1, p[i + 1]!);
    }
  return { x0, y0, x1, y1 };
}

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

/**
 * Consecutive shapes with the same paint are filled in one pass (one coverage buffer instead of
 * hundreds). Safe for plates: shapes in a batch either do not overlap or run the same direction.
 */
interface Batch {
  key: string;
  color: Color;
  alpha: number;
  mask?: (x: number, y: number) => number;
  polys: Poly[];
}
let batch: Batch | null = null;
let batchRaster: Raster | null = null;
let batchClip: Rect | null = null;

function flush() {
  if (batch && batchRaster && batch.polys.length) batchRaster.fill(batch.polys, batch.color, { clip: batchClip ?? undefined, alpha: batch.alpha, mask: batch.mask });
  batch = null;
}

const maskIds = new WeakMap<object, number>();
let nextMask = 1;
function maskKey(m?: (x: number, y: number) => number): number {
  if (!m) return 0;
  let k = maskIds.get(m);
  if (!k) maskIds.set(m, (k = nextMask++));
  return k;
}

function add(polys: Poly[], color: Color, alpha: number, mask?: (x: number, y: number) => number) {
  if (!polys.length) return;
  const key = `${color.join(",")}|${alpha}|${maskKey(mask)}`;
  if (!batch || batch.key !== key) {
    flush();
    batch = { key, color, alpha, mask, polys: [] };
  }
  for (const p of polys) batch.polys.push(p);
}

/** Draws a plate tree (viewBox 0 0 100 100) into the square at (x, y) with side `size`. */
export function drawPlate(r: Raster, tree: SvgNode, x: number, y: number, size: number) {
  batchRaster = r;
  batchClip = { x0: x, y0: y, x1: x + size, y1: y + size };
  try {
    drawTree(r, tree, x, y, size);
    flush();
  } finally {
    batch = null;
    batchRaster = null;
    batchClip = null;
  }
}

function drawTree(r: Raster, tree: SvgNode, x: number, y: number, size: number) {
  const defs: Defs = new Map();
  const collect = (n: SvgNode) => {
    if (n.a?.id !== undefined) defs.set(String(n.a.id), n);
    n.c?.forEach(collect);
  };
  collect(tree);
  const clip: Rect = { x0: x, y0: y, x1: x + size, y1: y + size };
  const base = mul(translate(x, y), scale(size / 100));
  const ctx: Ctx = { m: base, fill: "#000", stroke: "none", strokeWidth: 1, strokeOpacity: 1 };
  for (const c of tree.c ?? []) node(r, c, ctx, defs, clip, base);
}

function gradientMask(defs: Defs, maskId: string, base: Matrix): ((x: number, y: number) => number) | undefined {
  const mask = defs.get(maskId);
  const rect = mask?.c?.find((c) => c.t === "rect");
  const gid = rect ? refId(String(rect.a?.fill ?? "")) : null;
  const grad = gid ? defs.get(gid) : undefined;
  if (!rect || !grad) return undefined;
  const bw = num(rect.a?.width, 100);
  const bh = num(rect.a?.height, 100);
  const gInv = invert(parseTransform(String(grad.a?.gradientTransform ?? "")));
  const toUser = invert(base);
  const stops = (grad.c ?? []).map((s) => ({ o: num(s.a?.offset), a: num(s.a?.["stop-opacity"], 1) })).sort((p, q) => p.o - q.o);
  if (!stops.length) return undefined;
  // t is affine in device space: fold the matrices into t = A x + B y + C once.
  const ax = (gInv[0] * toUser[0]) / bw + (gInv[2] * toUser[1]) / bh;
  const ay = (gInv[0] * toUser[2]) / bw + (gInv[2] * toUser[3]) / bh;
  const ac = (gInv[0] * toUser[4]) / bw + (gInv[2] * toUser[5]) / bh + gInv[4];
  const first = stops[0]!;
  const last = stops[stops.length - 1]!;
  if (stops.length === 2) {
    const span = last.o - first.o || 1;
    return (dx, dy) => {
      const t = ax * dx + ay * dy + ac;
      if (t <= first.o) return first.a;
      if (t >= last.o) return last.a;
      return first.a + ((last.a - first.a) * (t - first.o)) / span;
    };
  }
  return (dx, dy) => {
    const t = ax * dx + ay * dy + ac;
    if (t <= first.o) return first.a;
    for (let i = 1; i < stops.length; i++) {
      const s = stops[i]!;
      if (t <= s.o) {
        const p = stops[i - 1]!;
        return p.a + ((s.a - p.a) * (t - p.o)) / (s.o - p.o || 1);
      }
    }
    return last.a;
  };
}

function node(r: Raster, n: SvgNode, parent: Ctx, defs: Defs, clip: Rect, base: Matrix) {
  if (n.t === "defs" || n.t === "pattern" || n.t === "mask" || n.t === "linearGradient") return;
  const a = n.a ?? {};
  const ctx: Ctx = { ...parent };
  if (a.transform !== undefined) ctx.m = mul(parent.m, parseTransform(String(a.transform)));
  if (a.fill !== undefined) ctx.fill = String(a.fill);
  if (a.stroke !== undefined) ctx.stroke = String(a.stroke);
  if (a["stroke-width"] !== undefined) ctx.strokeWidth = Number(a["stroke-width"]);
  if (a["stroke-opacity"] !== undefined) ctx.strokeOpacity = Number(a["stroke-opacity"]);
  if (a.mask !== undefined) {
    const id = refId(String(a.mask));
    if (id) ctx.mask = gradientMask(defs, id, base);
  }

  switch (n.t) {
    case "g":
    case "svg":
      for (const c of n.c ?? []) node(r, c, ctx, defs, clip, base);
      return;
    case "rect": {
      const x = num(a.x);
      const y = num(a.y);
      const w = num(a.width);
      const h = num(a.height);
      const pid = refId(ctx.fill);
      if (pid) {
        patternFill(r, defs, pid, { x0: x, y0: y, x1: x + w, y1: y + h }, ctx, clip, base);
        return;
      }
      paint(r, [transformPoly(clockwise(roundRectPoly(x, y, w, h, num(a.rx))), ctx.m)], null, ctx, clip);
      return;
    }
    case "circle": {
      const cx = num(a.cx);
      const cy = num(a.cy);
      const rad = num(a.r);
      const k = Math.sqrt(Math.abs(ctx.m[0] * ctx.m[3] - ctx.m[1] * ctx.m[2]));
      const segs = Math.max(16, Math.min(96, Math.ceil(rad * k * 0.9)));
      const fillP = [transformPoly(clockwise(circlePoly(cx, cy, rad, segs)), ctx.m)];
      let strokeP: Poly[] | null = null;
      if (color(ctx.stroke)) {
        const hw = ctx.strokeWidth / 2;
        const outer = transformPoly(clockwise(circlePoly(cx, cy, rad + hw, segs)), ctx.m);
        const inner = transformPoly(reverse(clockwise(circlePoly(cx, cy, Math.max(0, rad - hw), segs))), ctx.m);
        strokeP = [outer, inner];
      }
      paint(r, fillP, strokeP, ctx, clip);
      return;
    }
    case "path": {
      const d = String(a.d ?? "");
      const strokeP = color(ctx.stroke) ? pathStroke(d, ctx.m, ctx.strokeWidth) : null;
      paint(r, color(ctx.fill) ? pathFill(d, ctx.m) : [], strokeP, ctx, clip);
      return;
    }
    case "text": {
      let s = n.text ?? "";
      if (!Array.from(s).every((ch) => has(DISPLAY, ch))) s = "O";
      const size = num(a["font-size"], 16);
      let x = num(a.x);
      const w = measure(DISPLAY, s, size);
      if (a["text-anchor"] === "middle") x -= w / 2;
      else if (a["text-anchor"] === "end") x -= w;
      paint(r, textPolys(DISPLAY, s, x, num(a.y), size, 0, ctx.m), null, ctx, clip);
      return;
    }
    default:
      return;
  }
}

function paint(_r: Raster, fillP: Poly[], strokeP: Poly[] | null, ctx: Ctx, _clip: Rect) {
  const fc = color(ctx.fill);
  if (fc && fillP.length) add(fillP, fc, 1, ctx.mask);
  const sc = color(ctx.stroke);
  if (sc && strokeP && strokeP.length) add(strokeP, sc, ctx.strokeOpacity, ctx.mask);
}

function patternFill(r: Raster, defs: Defs, id: string, area: Rect, ctx: Ctx, clip: Rect, base: Matrix) {
  const pat = defs.get(id);
  if (!pat) return;
  const pw = num(pat.a?.width);
  const ph = num(pat.a?.height);
  if (pw <= 0 || ph <= 0) return;
  // Each tile is drawn as its own small shapes; tiles that miss the plate are skipped.
  const tileBox = (tx: number, ty: number) => bboxOf([transformPoly([tx, ty, tx + pw, ty, tx + pw, ty + ph, tx, ty + ph], ctx.m)]);
  const inner: Ctx = { ...ctx, fill: "#000", stroke: "none", strokeWidth: 1, strokeOpacity: 1 };
  for (let ty = Math.floor(area.y0 / ph) * ph; ty < area.y1; ty += ph) {
    for (let tx = Math.floor(area.x0 / pw) * pw; tx < area.x1; tx += pw) {
      if (!overlaps(tileBox(tx, ty), clip)) continue;
      const tctx: Ctx = { ...inner, m: mul(ctx.m, translate(tx, ty)) };
      for (const c of pat.c ?? []) node(r, c, tctx, defs, clip, base);
    }
  }
}
