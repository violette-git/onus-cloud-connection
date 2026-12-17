/** SVG path data to polygons: M L H V C Q Z (absolute and relative), with implicit repeats. */
import type { Matrix, Poly } from "./raster";
import { polyArea } from "./raster";

/** A subpath as a flat list of device-space points, plus whether it was closed with Z. */
export interface Sub {
  pts: number[];
  closed: boolean;
}

function tokenize(d: string): (string | number)[] {
  const out: (string | number)[] = [];
  const re = /([MmLlHhVvCcQqZz])|(-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) out.push(m[1] ? m[1] : parseFloat(m[2]!));
  return out;
}

/**
 * Parses and flattens a path. Control points are transformed first (affine maps keep curves),
 * then curves are cut into segments by their device-space length.
 */
export function flattenPath(d: string, m: Matrix): Sub[] {
  const t = tokenize(d);
  const subs: Sub[] = [];
  let cur: Sub | null = null;
  let cmd = "";
  let i = 0;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  const X = (px: number, py: number) => m[0] * px + m[2] * py + m[4];
  const Y = (px: number, py: number) => m[1] * px + m[3] * py + m[5];
  const num = () => {
    const v = t[i++];
    return typeof v === "number" ? v : 0;
  };
  const start = (nx: number, ny: number) => {
    cur = { pts: [X(nx, ny), Y(nx, ny)], closed: false };
    subs.push(cur);
    sx = nx;
    sy = ny;
  };
  const lineTo = (nx: number, ny: number) => {
    if (!cur) start(x, y);
    cur!.pts.push(X(nx, ny), Y(nx, ny));
  };
  const curve = (pts: number[]) => {
    // pts: control points in user space including the current point first.
    if (!cur) start(x, y);
    const dev: number[] = [];
    for (let k = 0; k < pts.length; k += 2) dev.push(X(pts[k]!, pts[k + 1]!), Y(pts[k]!, pts[k + 1]!));
    let len = 0;
    for (let k = 2; k < dev.length; k += 2) len += Math.hypot(dev[k]! - dev[k - 2]!, dev[k + 1]! - dev[k - 1]!);
    const n = Math.max(2, Math.min(32, Math.ceil(Math.sqrt(len) * 1.2)));
    for (let s = 1; s <= n; s++) {
      const u = s / n;
      const v = 1 - u;
      let px: number;
      let py: number;
      if (dev.length === 6) {
        px = v * v * dev[0]! + 2 * v * u * dev[2]! + u * u * dev[4]!;
        py = v * v * dev[1]! + 2 * v * u * dev[3]! + u * u * dev[5]!;
      } else {
        px = v * v * v * dev[0]! + 3 * v * v * u * dev[2]! + 3 * v * u * u * dev[4]! + u * u * u * dev[6]!;
        py = v * v * v * dev[1]! + 3 * v * v * u * dev[3]! + 3 * v * u * u * dev[5]! + u * u * u * dev[7]!;
      }
      cur!.pts.push(px, py);
    }
  };
  while (i < t.length) {
    const tok = t[i];
    if (typeof tok === "string") {
      cmd = tok;
      i++;
      if (cmd === "Z" || cmd === "z") {
        if (cur) (cur as Sub).closed = true;
        cur = null;
        x = sx;
        y = sy;
        continue;
      }
    } else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    switch (cmd.toUpperCase()) {
      case "M": {
        x = ox + num();
        y = oy + num();
        start(x, y);
        cmd = rel ? "l" : "L";
        break;
      }
      case "L":
        x = ox + num();
        y = oy + num();
        lineTo(x, y);
        break;
      case "H":
        x = ox + num();
        lineTo(x, y);
        break;
      case "V":
        y = oy + num();
        lineTo(x, y);
        break;
      case "Q": {
        const c1x = ox + num();
        const c1y = oy + num();
        const ex = ox + num();
        const ey = oy + num();
        curve([x, y, c1x, c1y, ex, ey]);
        x = ex;
        y = ey;
        break;
      }
      case "C": {
        const c1x = ox + num();
        const c1y = oy + num();
        const c2x = ox + num();
        const c2y = oy + num();
        const ex = ox + num();
        const ey = oy + num();
        curve([x, y, c1x, c1y, c2x, c2y, ex, ey]);
        x = ex;
        y = ey;
        break;
      }
      default:
        i++;
    }
  }
  return subs;
}

/** Fill polygons for a path (every subpath closed). */
export function pathFill(d: string, m: Matrix): Poly[] {
  return flattenPath(d, m)
    .map((s) => s.pts)
    .filter((p) => p.length >= 6);
}

/** Stroke polygons: one quad per segment, butt caps. Each quad runs clockwise so overlaps add up. */
export function pathStroke(d: string, m: Matrix, width: number): Poly[] {
  const w = (width * Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]))) / 2;
  const out: Poly[] = [];
  for (const s of flattenPath(d, m)) {
    const p = s.closed ? [...s.pts, s.pts[0]!, s.pts[1]!] : s.pts;
    for (let k = 0; k + 3 < p.length; k += 2) {
      const ax = p[k]!;
      const ay = p[k + 1]!;
      const bx = p[k + 2]!;
      const by = p[k + 3]!;
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 1e-6) continue;
      const nx = (-(by - ay) / len) * w;
      const ny = ((bx - ax) / len) * w;
      const q = [ax + nx, ay + ny, bx + nx, by + ny, bx - nx, by - ny, ax - nx, ay - ny];
      out.push(polyArea(q) < 0 ? reverse(q) : q);
    }
  }
  return out;
}

export function reverse(p: Poly): Poly {
  const out: Poly = [];
  for (let i = p.length - 2; i >= 0; i -= 2) out.push(p[i]!, p[i + 1]!);
  return out;
}

/** Makes a polygon run clockwise (positive area), so separate shapes in one fill add up. */
export function clockwise(p: Poly): Poly {
  return polyArea(p) < 0 ? reverse(p) : p;
}
