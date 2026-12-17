/**
 * Color math for custom profile colors: WCAG 2 contrast, blending and lightness changes.
 * Pure functions, no DOM, so they run in the browser, on the server and in tests.
 */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** What the database accepts: # and six lowercase hex digits. */
export const HEX_PATTERN = /^#[0-9a-f]{6}$/;

/** WCAG AA for normal text. */
export const MIN_TEXT_CONTRAST = 4.5;

/**
 * The surfaces profile accent text sits on: page, panels, cards (ink 950, 900, 850).
 * The accent badge adds its own tinted fill, checked separately in accentSurfaces().
 */
export const DARK_SURFACES = ["#0e0d0b", "#15140f", "#1b1a15"] as const;
const CARD = "#1b1a15";

/** Turn what someone typed ("abc", "#ABCDEF", " #a1b2c3 ") into "#rrggbb", or null if it is not a color. */
export function normalizeHex(input: string | null | undefined): string | null {
  if (!input) return null;
  let v = input.trim().toLowerCase();
  if (!v.startsWith("#")) v = `#${v}`;
  if (/^#[0-9a-f]{3}$/.test(v)) v = `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`;
  return HEX_PATTERN.test(v) ? v : null;
}

export function hexToRgb(hex: string): Rgb {
  const v = normalizeHex(hex);
  if (!v) throw new Error(`Not a hex color: ${hex}`);
  const n = parseInt(v.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const clamp255 = (x: number) => Math.min(255, Math.max(0, Math.round(x)));

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((c) => clamp255(c).toString(16).padStart(2, "0")).join("")}`;
}

/** WCAG 2 relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG 2 contrast ratio between two colors, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `top` painted at `alpha` over an opaque `bottom`. */
export function blend(top: string, bottom: string, alpha: number): string {
  const t = hexToRgb(top);
  const u = hexToRgb(bottom);
  return rgbToHex({ r: t.r * alpha + u.r * (1 - alpha), g: t.g * alpha + u.g * (1 - alpha), b: t.b * alpha + u.b * (1 - alpha) });
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function hexToHsl(hex: string): Hsl {
  const { r, g, b } = hexToRgb(hex);
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === R) h = ((G - B) / d + (G < B ? 6 : 0)) * 60;
    else if (max === G) h = ((B - R) / d + 2) * 60;
    else h = ((R - G) / d + 4) * 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const S = Math.min(100, Math.max(0, s)) / 100;
  const L = Math.min(100, Math.max(0, l)) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number) => L - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 });
}

/** "H S% L%" channels for CSS `hsl(var(--x))`, two decimals so the color survives the round trip. */
export function hslChannels(hex: string): string {
  const { h, s, l } = hexToHsl(hex);
  const r = (x: number) => Math.round(x * 100) / 100;
  return `${r(h)} ${r(s)}% ${r(l)}%`;
}

/** Every background accent text can land on for a given accent base color. */
export function accentSurfaces(base: string): string[] {
  // The "Taking requests" badge: accent at 14% over the card.
  return [...DARK_SURFACES, blend(base, CARD, 0.14)];
}

/** The lowest contrast `text` has against any of `surfaces`. */
export function worstContrast(text: string, surfaces: readonly string[]): number {
  return Math.min(...surfaces.map((s) => contrastRatio(text, s)));
}

/**
 * The nearest shade of `hex` (same hue and saturation, only lighter) that reaches `min` contrast on every
 * surface. All ONUS surfaces are dark, so lighter always helps; white passes on all of them.
 * Returns the color itself when it already passes.
 */
export function nearestReadable(hex: string, surfaces: readonly string[], min = MIN_TEXT_CONTRAST): string {
  const start = normalizeHex(hex);
  if (!start) throw new Error(`Not a hex color: ${hex}`);
  // A hair of headroom so rounding in CSS never drops a pass to 4.49.
  if (worstContrast(start, surfaces) >= min) return start;
  const target = min + 0.05;
  const { h, s, l } = hexToHsl(start);
  let lo = l;
  let hi = 100;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (worstContrast(hslToHex({ h, s, l: mid }), surfaces) >= target) hi = mid;
    else lo = mid;
  }
  const out = hslToHex({ h, s, l: hi });
  return worstContrast(out, surfaces) >= target ? out : "#ffffff";
}

export interface AccentCheck {
  /** The color as chosen, normalized. */
  base: string;
  /** Lowest contrast of the chosen color as text on ONUS surfaces. */
  ratio: number;
  /** True when the chosen color can be used for text as is. */
  readable: boolean;
  /** The color used for text: the chosen one, or the nearest lighter shade that is readable. */
  text: string;
}

/** Check a custom accent and work out the text shade the profile will use. */
export function checkAccent(hex: string): AccentCheck {
  const base = normalizeHex(hex);
  if (!base) throw new Error(`Not a hex color: ${hex}`);
  const surfaces = accentSurfaces(base);
  const ratio = worstContrast(base, surfaces);
  const text = nearestReadable(base, surfaces);
  return { base, ratio, readable: text === base, text };
}

/** Black or white, whichever reads better on `bg` (for a check mark on a swatch). */
export function inkOn(bg: string): "#000000" | "#ffffff" {
  return contrastRatio("#000000", bg) >= contrastRatio("#ffffff", bg) ? "#000000" : "#ffffff";
}

/** One decimal, the way contrast is usually written: 4.5:1. */
export function formatRatio(r: number): string {
  return `${(Math.floor(r * 10) / 10).toFixed(1)}:1`;
}
