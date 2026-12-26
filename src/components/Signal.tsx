/**
 * The radio's visualizer, in two parts that follow the same measured sound (lib/levels/levels.ts).
 *
 * Signal: halftone dots over the time bar. The place in the song is the transmitter: every sound leaves it in
 * both directions, bass on the row by the bar and treble on the far row. At rest the strip shows the song's own
 * shape, printed faintly, so nothing on the page moves when it starts.
 * PrintCover: the cover's two inks slip out from behind it, flare on bass and acid on treble.
 *
 * Both are decoration: hidden from screen readers and in Simpler look, still when less motion is asked for,
 * and they draw nothing while paused, off the screen or in a hidden tab.
 */
import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from "react";
import type { Sound } from "../lib/levels/levels";
import { cx } from "./ui";

const FLARE = "#ff5aa8";
const PAPER = "#f3eee2";
/** Shortest time between two drawings (ms): about 40 a second. */
const FRAME_MS = 24;

/** How each station moves: how fast a sound travels (px a second) and how far it carries (share of the width). */
const FEEL: Record<string, { speed: number; reach: number }> = {
  drift: { speed: 150, reach: 0.62 },
  indie: { speed: 180, reach: 0.55 },
  country: { speed: 190, reach: 0.5 },
  beats: { speed: 250, reach: 0.5 },
  experimental: { speed: 320, reach: 0.6 },
  heavy: { speed: 430, reach: 0.42 },
  rush: { speed: 520, reach: 0.5 },
};
const ANY_STATION = { speed: 240, reach: 0.5 };

const stillAsked = () => document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Moment extends Sound {
  /** 0 at rest, 1 fully awake. */
  wake: number;
  still: boolean;
}

/** Calls draw while something sounds, and once more whenever the page changes at rest. */
function useMoving(box: RefObject<HTMLElement | null>, get: () => Sound | null, draw: (m: Moment | null) => void) {
  const latest = useRef({ get, draw });
  latest.current = { get, draw };
  const loop = useRef({ frame: 0, last: 0, wake: 0, seen: true, base: 0, stamp: 0, of: null as object | null });

  const run = useCallback((ts: number) => {
    const l = loop.current;
    l.frame = 0;
    const s = latest.current.get();
    const still = stillAsked();
    const dt = l.last ? Math.min(0.1, (ts - l.last) / 1000) : 0;
    if (s?.on && !still && l.last && ts - l.last < FRAME_MS) {
      l.frame = requestAnimationFrame(run);
      return;
    }
    l.last = ts;
    if (!s) l.wake = 0;
    else if (still) l.wake = s.on ? 1 : 0;
    else l.wake = Math.max(0, Math.min(1, l.wake + (s.on ? dt * 3.2 : -dt * 2.6)));
    if (s) {
      // Players say where they are now and then; the clock fills in between, so the dots glide.
      const guess = l.base + (ts - l.stamp) / 1000;
      if (!s.on || l.of !== s.levels || Math.abs(guess - s.t) > 0.12) {
        l.base = s.t;
        l.stamp = ts;
      } else s.t = guess;
      l.of = s.levels;
    }
    latest.current.draw(s ? { ...s, wake: l.wake * l.wake * (3 - 2 * l.wake), still } : null);
    if (s && l.seen && !still && (s.on || l.wake > 0)) l.frame = requestAnimationFrame(run);
    else l.last = 0;
  }, []);
  const kick = useCallback(() => {
    const l = loop.current;
    if (!l.frame && l.seen) l.frame = requestAnimationFrame(run);
  }, [run]);

  // Every render may be news (a pause, another song, the clock): look once.
  useEffect(kick);
  useEffect(() => {
    const el = box.current;
    const l = loop.current;
    if (!el) return;
    const seen = new IntersectionObserver(([e]) => {
      l.seen = e?.isIntersecting ?? true;
      kick();
    });
    const size = new ResizeObserver(kick);
    seen.observe(el);
    size.observe(el);
    return () => {
      seen.disconnect();
      size.disconnect();
      cancelAnimationFrame(l.frame);
      l.frame = 0;
      l.last = 0;
    };
  }, [box, kick]);
}

function sheet(canvas: HTMLCanvasElement): { x: CanvasRenderingContext2D; w: number; h: number } | null {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const x = canvas.getContext("2d");
  if (!w || !h || !x) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, w, h);
  return { x, w, h };
}

export interface SignalInk {
  /** The part already played, and the part to come. */
  played?: string;
  ahead?: string;
  /** The shape at rest. */
  rest?: string;
}

function drawSignal(canvas: HTMLCanvasElement, m: Moment | null, pitch: number, hang: boolean, line: number, ink: Required<SignalInk>) {
  const s = sheet(canvas);
  if (!s || !m) return;
  const { x, w } = s;
  const h = s.h - line;
  const rows = Math.max(1, Math.floor(h / pitch));
  const cols = Math.floor(w / pitch);
  const left = (w - cols * pitch) / 2 + pitch / 2;
  const at = Math.max(0, Math.min(1, m.p)) * w;
  const most = pitch * 0.53;
  const { speed, reach } = FEEL[m.station ?? ""] ?? ANY_STATION;
  const far = Math.max(150, w * reach);
  const y = (fromBar: number) => (hang ? line + fromBar : h - fromBar);
  const band = (r: number) => (rows > 1 ? (r / (rows - 1)) * 10.4 : 1);

  /** One side of the place in the song. size() gives a dot's radius. */
  const print = (color: string, alpha: number, side: 0 | 1 | null, size: (cx: number, r: number) => number) => {
    x.beginPath();
    for (let i = 0; i < cols; i++) {
      const cx = left + i * pitch;
      if (side !== null && (cx > at ? 1 : 0) !== side) continue;
      for (let r = 0; r < rows; r++) {
        const rad = Math.min(most, size(cx, r));
        if (rad < 0.5) continue;
        const cy = y(r * pitch + pitch / 2);
        x.moveTo(cx + rad, cy);
        x.arc(cx, cy, rad, 0, 7);
      }
    }
    x.globalAlpha = alpha;
    x.fillStyle = color;
    x.fill();
    x.globalAlpha = 1;
  };
  /** The song's own shape, first second on the left and last on the right. */
  const shape = (cx: number, r: number) => {
    const t = (cx / w) * m.levels.seconds;
    const step = m.levels.seconds / cols / 4;
    let v = 0;
    for (let k = 0; k < 4; k++) v += m.levels.at(band(r), t + k * step);
    return Math.pow(v / 4, 1.7) * (1.1 - (r / rows) * 0.36) * pitch * 0.62;
  };
  const travelling = (cx: number, r: number) => {
    const d = Math.abs(cx - at);
    const fall = Math.exp(-d / far) * m.wake;
    return fall < 0.04 ? 0 : Math.pow(m.levels.at(band(r), m.t - d / speed), 1.7) * fall * (1.12 - (r / rows) * 0.36) * pitch * 0.69;
  };

  if (m.still) {
    print(m.wake ? ink.played : ink.rest, 1, m.wake ? 0 : null, shape);
    if (m.wake) print(ink.ahead, 1, 1, shape);
  } else {
    if (m.wake < 1) print(ink.rest, 1 - m.wake, null, shape);
    if (m.wake > 0) {
      print(ink.played, 1, 0, travelling);
      print(ink.ahead, 1, 1, travelling);
    }
  }
  if (line) {
    x.fillStyle = ink.rest;
    x.fillRect(0, hang ? 0 : h, w, line);
    x.fillStyle = ink.played;
    x.fillRect(0, hang ? 0 : h, at, line);
  }
  const mast = m.wake * Math.min(h, 10 + (m.still ? 0 : m.levels.hit(m.t)) * (h - 12));
  if (mast > 1) {
    x.fillStyle = PAPER;
    x.fillRect(Math.max(0, Math.min(w - 3, at - 1.5)), hang ? line : h - mast, 3, mast);
  }
}

/**
 * The strip of dots. It fills its box; give that a height (rows are `pitch` px apart). `line` prints the time bar
 * itself, for places that have none, and `hang` turns the strip over, to hang from the top edge of a player bar.
 */
export function Signal({ get, className, pitch = 6, hang = false, line = 0, ink }: { get: () => Sound | null; className?: string; pitch?: number; hang?: boolean; line?: number; ink?: SignalInk }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useMoving(canvas, get, (m) => {
    if (canvas.current) drawSignal(canvas.current, m, pitch, hang, line, { played: FLARE, ahead: "#9a927f", rest: "#3b382e", ...ink });
  });
  return <canvas ref={canvas} aria-hidden className={cx("signal block w-full", className)} />;
}

/** Wraps a cover (which fills it) and slips its two inks out from behind. `className` sets the size. */
export function PrintCover({ get, className, children }: { get: () => Sound | null; className?: string; children: ReactNode }) {
  const box = useRef<HTMLSpanElement | null>(null);
  const flare = useRef<HTMLSpanElement | null>(null);
  const acid = useRef<HTMLSpanElement | null>(null);
  useMoving(box, get, (m) => {
    if (!box.current || !flare.current || !acid.current) return;
    const wake = m?.wake ?? 0;
    const unit = Math.min(1, box.current.clientWidth / 340) * wake;
    const low = m && !m.still ? Math.pow(m.levels.low(m.t), 1.5) : 0.2;
    const high = m && !m.still ? Math.pow(m.levels.high(m.t), 1.5) : 0.2;
    const down = (3 + low * 15) * unit;
    flare.current.style.opacity = acid.current.style.opacity = wake ? "1" : "0";
    flare.current.style.transform = `translate(${down}px, ${down}px) rotate(${m && !m.still ? m.levels.hit(m.t) * 1.6 * wake : 0}deg)`;
    acid.current.style.transform = `translate(${-(2 + high * 13) * unit}px, ${(high * 9 - 2) * unit}px)`;
  });
  const slip = "print-slip absolute inset-0 rounded-cut opacity-0";
  return (
    <span ref={box} className={cx("relative isolate block shrink-0", className)}>
      <span ref={flare} aria-hidden className={cx(slip, "bg-flare")} />
      <span ref={acid} aria-hidden className={cx(slip, "bg-accent")} />
      <span className="relative block">{children}</span>
    </span>
  );
}
