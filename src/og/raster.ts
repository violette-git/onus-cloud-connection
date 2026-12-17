/**
 * A tiny anti-aliased rasterizer and PNG encoder for link preview cards, small enough and fast
 * enough to run inside a Cloudflare Worker on the free plan (no WASM, no fonts files, no canvas).
 *
 * Shapes are polygons (flat [x0, y0, x1, y1, ...] arrays, implicitly closed) filled with the
 * signed-area accumulation method (as in font-rs): exact area coverage, nonzero winding for
 * shapes whose contours do not cross, holes when a contour runs the other way (glyph counters).
 */

export type Color = readonly [number, number, number];
export type Poly = number[];
export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** 2D affine matrix [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = [number, number, number, number, number, number];

export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];

export function mul(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export const translate = (x: number, y: number): Matrix => [1, 0, 0, 1, x, y];
export const scale = (sx: number, sy = sx): Matrix => [sx, 0, 0, sy, 0, 0];
export function rotate(deg: number, cx = 0, cy = 0): Matrix {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return mul(translate(cx, cy), mul([c, s, -s, c, 0, 0], translate(-cx, -cy)));
}

export function transformPoly(p: Poly, m: Matrix): Poly {
  const out = new Array<number>(p.length);
  for (let i = 0; i < p.length; i += 2) {
    const x = p[i]!;
    const y = p[i + 1]!;
    out[i] = m[0] * x + m[2] * y + m[4];
    out[i + 1] = m[1] * x + m[3] * y + m[5];
  }
  return out;
}

export function hex(h: string): Color {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Signed area (positive = clockwise in y-down screen space). */
export function polyArea(p: Poly): number {
  let a = 0;
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length;
    a += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!;
  }
  return a / 2;
}

export function circlePoly(cx: number, cy: number, r: number, segs = Math.max(16, Math.min(96, Math.ceil(r * 0.9)))): Poly {
  const p: Poly = [];
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    p.push(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
  }
  return p;
}

export function rectPoly(x: number, y: number, w: number, h: number): Poly {
  return [x, y, x + w, y, x + w, y + h, x, y + h];
}

export function roundRectPoly(x: number, y: number, w: number, h: number, r: number): Poly {
  r = Math.min(r, w / 2, h / 2);
  if (r <= 0) return rectPoly(x, y, w, h);
  const p: Poly = [];
  const corner = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i <= 6; i++) {
      const t = a0 + (i / 6) * (Math.PI / 2);
      p.push(cx + Math.cos(t) * r, cy + Math.sin(t) * r);
    }
  };
  corner(x + w - r, y + r, -Math.PI / 2);
  corner(x + w - r, y + h - r, 0);
  corner(x + r, y + h - r, Math.PI / 2);
  corner(x + r, y + r, Math.PI);
  return p;
}

export interface FillOptions {
  alpha?: number;
  /** Device-space clip rectangle. */
  clip?: Rect;
  /** Per-pixel opacity multiplier in device space (0..1). */
  mask?: (x: number, y: number) => number;
  /**
   * "nonzero" (default): coverage is |winding|, so contours in either direction fill.
   * "positive": only positive winding fills, so a reversed contour cuts it away (shape A minus B).
   */
  rule?: "nonzero" | "positive";
}

/** Packs a color as one word, R in the low byte (small integers stay fast in V8). */
export const pack = (c: Color) => (c[2] << 16) | (c[1] << 8) | c[0];

/** Colors are grouped by 4 bits per channel; one palette entry per group. */
const groupKey = (v: number) => ((v >>> 4) & 15) | ((v >>> 8) & 240) | ((v >>> 12) & 3840);

/**
 * An 8-bit paletted canvas. Drawing works on palette indices directly, and blends are looked up
 * in a table, so the PNG needs no per-pixel conversion at the end (much less work per card).
 * The first colors (the brand inks) are entered exactly; anti-aliased edge blends share the
 * entry of their 4-bit group, which moves them by less than one 16th of a step.
 */
export class Raster {
  readonly w: number;
  readonly h: number;
  /** One palette index per pixel, row by row. */
  readonly px: Uint8Array;
  /** Palette as packed colors. */
  readonly pal: number[] = [];
  private group = new Int16Array(4096).fill(-1);
  /** (dst * 256 + src) * 16 + coverage level -> result index, filled lazily. */
  private blend = new Int16Array(256 * 256 * 16).fill(-1);
  private acc = new Float32Array(0);

  constructor(w: number, h: number, bg: Color, exact: readonly Color[] = []) {
    this.w = w;
    this.h = h;
    const b = this.index(bg);
    for (const c of exact) this.index(c);
    this.px = new Uint8Array(w * h).fill(b);
  }

  /** Palette index for a color (its group's entry; when the palette is full, the nearest entry). */
  index(c: Color | number): number {
    const v = typeof c === "number" ? c : pack(c);
    const g = groupKey(v);
    const k = this.group[g]!;
    if (k >= 0) return k;
    if (this.pal.length < 256) {
      this.pal.push(v);
      this.group[g] = this.pal.length - 1;
      return this.pal.length - 1;
    }
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < this.pal.length; i++) {
      const p = this.pal[i]!;
      const d = ((p & 255) - (v & 255)) ** 2 + (((p >>> 8) & 255) - ((v >>> 8) & 255)) ** 2 + (((p >>> 16) & 255) - ((v >>> 16) & 255)) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    this.group[g] = best;
    return best;
  }

  private mix(dst: number, src: number, level: number): number {
    const slot = ((dst << 8) | src) * 16 + level;
    const hit = this.blend[slot]!;
    if (hit >= 0) return hit;
    const d = this.pal[dst]!;
    const s = this.pal[src]!;
    const t = level / 16;
    const ch = (sh: number) => {
      const a = (d >>> sh) & 255;
      return ((a + (((s >>> sh) & 255) - a) * t + 0.5) | 0) << sh;
    };
    const out = this.index(ch(0) | ch(8) | ch(16));
    this.blend[slot] = out;
    return out;
  }

  /** Pixel-aligned solid rectangle (no anti-aliasing; use fill() for sub-pixel edges). */
  fillRect(x: number, y: number, w: number, h: number, c: Color) {
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x + w));
    const y1 = Math.min(this.h, Math.round(y + h));
    if (x1 <= x0) return;
    const v = this.index(c);
    for (let yy = y0; yy < y1; yy++) this.px.fill(v, yy * this.w + x0, yy * this.w + x1);
  }

  /** Fills one or more polygons as a single shape. */
  fill(polys: Poly[], c: Color, opt: FillOptions = {}) {
    if (polys.length === 1 && !opt.mask && (opt.alpha ?? 1) === 1 && opt.rule !== "positive" && this.solidRect(polys[0]!, c, opt.clip)) return;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of polys) {
      for (let i = 0; i < p.length; i += 2) {
        const x = p[i]!;
        const y = p[i + 1]!;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    const clip = opt.clip;
    const bx0 = Math.max(Math.floor(minX), clip ? Math.floor(clip.x0) : 0, 0);
    const by0 = Math.max(Math.floor(minY), clip ? Math.floor(clip.y0) : 0, 0);
    const bx1 = Math.min(Math.ceil(maxX), clip ? Math.ceil(clip.x1) : this.w, this.w);
    const by1 = Math.min(Math.ceil(maxY), clip ? Math.ceil(clip.y1) : this.h, this.h);
    const bw = bx1 - bx0;
    const bh = by1 - by0;
    if (bw <= 0 || bh <= 0) return;
    const stride = bw + 2;
    const need = stride * bh;
    if (this.acc.length < need) this.acc = new Float32Array(Math.max(need, this.acc.length * 2));
    const a = this.acc;
    a.fill(0, 0, need);
    for (const p of polys) {
      const n = p.length;
      for (let i = 0; i < n; i += 2) {
        const j = i + 2 < n ? i + 2 : 0;
        this.segment(p[i]! - bx0, p[i + 1]! - by0, p[j]! - bx0, p[j + 1]! - by0, bw, bh, stride);
      }
    }
    const alpha = opt.alpha ?? 1;
    const mask = opt.mask;
    const positive = opt.rule === "positive";
    const px = this.px;
    const src = this.index(c);
    const W = this.w;
    for (let y = 0; y < bh; y++) {
      let sum = 0;
      const row = y * stride;
      let o = (by0 + y) * W + bx0;
      for (let x = 0; x < bw; x++, o++) {
        sum += a[row + x]!;
        // Clockwise contours (positive polyArea, y down) accumulate negative winding here.
        let cov = positive ? -sum : sum < 0 ? -sum : sum;
        if (cov < 0.03) continue;
        if (cov > 1) cov = 1;
        if (alpha !== 1) cov *= alpha;
        if (mask) cov *= mask(bx0 + x + 0.5, by0 + y + 0.5);
        const level = (cov * 16 + 0.5) | 0;
        if (level >= 16) px[o] = src;
        else if (level > 0 && px[o] !== src) px[o] = this.mix(px[o]!, src, level);
      }
    }
  }

  /** Fast path: an axis-aligned rectangle with whole-pixel edges (after clipping) is a plain fill. */
  private solidRect(p: Poly, c: Color, clip?: Rect): boolean {
    if (p.length !== 8) return false;
    const xs = [p[0]!, p[2]!, p[4]!, p[6]!];
    const ys = [p[1]!, p[3]!, p[5]!, p[7]!];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (xs[i] !== xs[j] && ys[i] !== ys[j]) return false;
    }
    let x0 = Math.min(...xs);
    let x1 = Math.max(...xs);
    let y0 = Math.min(...ys);
    let y1 = Math.max(...ys);
    if (clip) {
      x0 = Math.max(x0, clip.x0);
      y0 = Math.max(y0, clip.y0);
      x1 = Math.min(x1, clip.x1);
      y1 = Math.min(y1, clip.y1);
    }
    if (x1 <= x0 || y1 <= y0) return true;
    if (![x0, x1, y0, y1].every(Number.isInteger)) return false;
    this.fillRect(x0, y0, x1 - x0, y1 - y0, c);
    return true;
  }

  /** Adds one edge to the accumulation buffer, after clipping it to 0 <= x <= bw. */
  private segment(x0: number, y0: number, x1: number, y1: number, bw: number, bh: number, stride: number) {
    if (y0 === y1) return;
    // Split where the edge crosses x = 0 or x = bw; parts outside are moved onto the border.
    const cuts: number[] = [0, 1];
    if ((x0 < 0) !== (x1 < 0)) cuts.push(-x0 / (x1 - x0));
    if ((x0 > bw) !== (x1 > bw)) cuts.push((bw - x0) / (x1 - x0));
    if (cuts.length > 2) cuts.sort((p, q) => p - q);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const t0 = cuts[k]!;
      const t1 = cuts[k + 1]!;
      const ax = Math.min(bw, Math.max(0, x0 + (x1 - x0) * t0));
      const ay = y0 + (y1 - y0) * t0;
      const bx = Math.min(bw, Math.max(0, x0 + (x1 - x0) * t1));
      const by = y0 + (y1 - y0) * t1;
      this.line(ax, ay, bx, by, bh, stride);
    }
  }

  private line(px0: number, py0: number, px1: number, py1: number, h: number, stride: number) {
    if (Math.abs(py0 - py1) <= 1e-6) return;
    let dir: number;
    let ax: number, ay: number, bx: number, by: number;
    if (py0 < py1) {
      dir = 1;
      ax = px0; ay = py0; bx = px1; by = py1;
    } else {
      dir = -1;
      ax = px1; ay = py1; bx = px0; by = py0;
    }
    const a = this.acc;
    const dxdy = (bx - ax) / (by - ay);
    let x = ax;
    if (ay < 0) x -= ay * dxdy;
    const yStart = Math.max(0, Math.floor(ay));
    const yEnd = Math.min(h, Math.ceil(by));
    for (let y = yStart; y < yEnd; y++) {
      const ls = y * stride;
      const dy = Math.min(y + 1, by) - Math.max(y, ay);
      const xnext = x + dxdy * dy;
      const d = dy * dir;
      const xa = x < xnext ? x : xnext;
      const xb = x < xnext ? xnext : x;
      const xaf = Math.floor(xa);
      const xai = xaf;
      const xbc = Math.ceil(xb);
      const xbi = xbc;
      if (xbi <= xai + 1) {
        const xmf = 0.5 * (x + xnext) - xaf;
        a[ls + xai] = a[ls + xai]! + (d - d * xmf);
        a[ls + xai + 1] = a[ls + xai + 1]! + d * xmf;
      } else {
        const s = 1 / (xb - xa);
        const x0f = xa - xaf;
        const a0 = 0.5 * s * (1 - x0f) * (1 - x0f);
        const x1f = xb - xbc + 1;
        const am = 0.5 * s * x1f * x1f;
        a[ls + xai] = a[ls + xai]! + d * a0;
        if (xbi === xai + 2) {
          a[ls + xai + 1] = a[ls + xai + 1]! + d * (1 - a0 - am);
        } else {
          const a1 = s * (1.5 - x0f);
          a[ls + xai + 1] = a[ls + xai + 1]! + d * (a1 - a0);
          for (let xi = xai + 2; xi < xbi - 1; xi++) a[ls + xi] = a[ls + xi]! + d * s;
          const a2 = a1 + (xbi - xai - 3) * s;
          a[ls + xbi - 1] = a[ls + xbi - 1]! + d * (1 - a2 - am);
        }
        a[ls + xbi] = a[ls + xbi]! + d * am;
      }
      x = xnext;
    }
  }
}

/* ------------------------------------------------------------------ */
/* PNG                                                                 */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

/** zlib-format compression (CompressionStream("deflate") in Workers, zlib.deflateSync in Node). */
export type Deflate = (data: Uint8Array) => Promise<Uint8Array> | Uint8Array;

export async function deflateWithStream(data: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream("deflate");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(cs);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Encodes the raster as an 8-bit paletted PNG (filter 0 on every row). */
export async function encodePng(r: Raster, deflate: Deflate): Promise<Uint8Array> {
  const { w, h, px, pal } = r;
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = 8;
  ihdr[9] = 3;
  const plte = new Uint8Array(pal.length * 3);
  pal.forEach((v, i) => {
    plte[i * 3] = v & 255;
    plte[i * 3 + 1] = (v >>> 8) & 255;
    plte[i * 3 + 2] = (v >>> 16) & 255;
  });
  const raw = new Uint8Array((w + 1) * h);
  for (let y = 0; y < h; y++) raw.set(px.subarray(y * w, (y + 1) * w), y * (w + 1) + 1);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("PLTE", plte), chunk("IDAT", await deflate(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}
