/**
 * Press plates: deterministic two-ink "riso" cover art for a song, made from its id (and title).
 * No images are fetched; ONUS never hotlinks Suno art. The same id always gives the same plate.
 *
 * The plate is described as a small node tree, so the same art renders as React (CoverPlate)
 * and as an SVG string (the share flyer draws it on canvas). Coordinates are a 100 x 100 box.
 *
 * Contrast: any text on a plate (the giant glyph) is ink #0E0D0B on a bright riso ink,
 * 6.7:1 or better (ink on flare is the lowest pair).
 */
import { cyrb53, seededRandom } from "./hash";
import { MARK_A, MARK_B } from "./mark";

export type SvgNode = { t: string; a?: Record<string, string | number>; c?: SvgNode[]; text?: string };

const NIGHT = "#0E0D0B";
/** Bright riso inks (section 3 of the art direction). Ink text on each is 6.7:1 or better. */
export const PLATE_INKS = ["#D7FF3F", "#FF5AA8", "#7CC8FF", "#FF8A3D", "#C9A7FF", "#F3EEE2"] as const;
export const PLATE_PATTERNS = ["halftone", "roll", "grooves", "interlock", "wave", "glyph"] as const;
export type PlatePattern = (typeof PLATE_PATTERNS)[number];

export interface PlateInput {
  /** The song id (or take id, or any fixed seed for decoration). */
  seed: string;
  /** Used by the piano-roll and glyph patterns. Never shown as readable text except one glyph. */
  title?: string;
}

/** "both" draws the art and the flat version, and CSS shows one (Simpler look shows flat). */
export type PlateMode = "both" | "art" | "flat";

export interface PlateSpec {
  seed: number;
  ink: string;
  pattern: PlatePattern;
}

export function plateSpec(seed: string): PlateSpec {
  const n = cyrb53(seed);
  return { seed: n, ink: PLATE_INKS[n % 6]!, pattern: PLATE_PATTERNS[Math.floor(n / 6) % 6]! };
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** First letter or digit of the title, as typed (never uppercased). */
function firstGlyph(title: string | undefined): string {
  const m = (title ?? "").match(/[\p{L}\p{N}]/u);
  return m ? m[0] : "O";
}

function patternNodes(spec: PlateSpec, input: PlateInput, id: string): { bg: string; defs: SvgNode[]; art: SvgNode[] } {
  const rnd = seededRandom(spec.seed);
  const k = spec.ink;
  const rot = r1(rnd() * 50 - 25);
  const dx = r1(rnd() * 16 - 8);
  const dy = r1(rnd() * 16 - 8);
  const moved = (c: SvgNode[]): SvgNode => ({ t: "g", a: { transform: `rotate(${rot} 50 50) translate(${dx} ${dy})` }, c });
  const big = { x: -40, y: -40, width: 180, height: 180 };

  switch (spec.pattern) {
    case "halftone": {
      const ang = Math.round(rnd() * 360);
      return {
        bg: k,
        defs: [
          {
            t: "pattern",
            a: { id: `${id}d`, width: 5, height: 5, patternUnits: "userSpaceOnUse" },
            c: [{ t: "circle", a: { cx: 2.5, cy: 2.5, r: 1.8, fill: NIGHT } }],
          },
          {
            t: "linearGradient",
            a: { id: `${id}g`, gradientTransform: `rotate(${ang} .5 .5)` },
            c: [
              { t: "stop", a: { offset: 0.1, "stop-color": "#fff", "stop-opacity": 0 } },
              { t: "stop", a: { offset: 0.9, "stop-color": "#fff" } },
            ],
          },
          { t: "mask", a: { id: `${id}m` }, c: [{ t: "rect", a: { width: 100, height: 100, fill: `url(#${id}g)` } }] },
        ],
        art: [
          { t: "g", a: { mask: `url(#${id}m)` }, c: [moved([{ t: "rect", a: { ...big, fill: `url(#${id}d)` } }])] },
          { t: "circle", a: { cx: r1(30 + rnd() * 40), cy: r1(30 + rnd() * 40), r: r1(10 + rnd() * 8), fill: NIGHT } },
        ],
      };
    }
    case "roll": {
      // Piano-roll bars: each bar's pitch row and length come from the title's characters.
      const chars = Array.from(input.title || input.seed).slice(0, 10);
      const bars: SvgNode[] = chars.map((ch, i) => {
        const code = ch.codePointAt(0) ?? 0;
        return { t: "rect", a: { x: r1(4 + i * 9.2), y: 6 + (code % 9) * 10, width: 6 + ((code * 7) % 13), height: 7, rx: 1 } };
      });
      return {
        bg: NIGHT,
        defs: [],
        art: [
          { t: "path", a: { d: "M0 10H100M0 30H100M0 50H100M0 70H100M0 90H100", stroke: k, "stroke-opacity": 0.3, "stroke-width": 0.5 } },
          { t: "g", a: { fill: k, transform: `translate(${dx / 2} 0)` }, c: bars },
        ],
      };
    }
    case "grooves": {
      const cx = r1(50 + dx * 2);
      const cy = r1(50 + dy * 2);
      const rings: SvgNode[] = [];
      for (let r = 17; r <= 69; r += 4) rings.push({ t: "circle", a: { r } });
      return {
        bg: NIGHT,
        defs: [],
        art: [
          { t: "g", a: { transform: `translate(${cx} ${cy})`, fill: "none", stroke: k, "stroke-width": 0.9 }, c: rings },
          { t: "circle", a: { cx, cy, r: 13, fill: k } },
          { t: "circle", a: { cx, cy, r: 1.8, fill: NIGHT } },
        ],
      };
    }
    case "interlock": {
      return {
        bg: k,
        defs: [
          {
            t: "pattern",
            a: { id: `${id}t`, width: 30, height: 32, patternUnits: "userSpaceOnUse" },
            c: [{ t: "path", a: { d: `${MARK_A}${MARK_B}`, transform: "translate(2 2) scale(.034)", fill: NIGHT } }],
          },
        ],
        art: [moved([{ t: "rect", a: { ...big, fill: `url(#${id}t)` } }])],
      };
    }
    case "wave": {
      // Waveform stripes: one vertical stroke per column, heights from the seed.
      let d = "";
      for (let i = 0; i < 24; i++) {
        const h = r1(8 + rnd() * 60 * Math.sin((Math.PI * (i + 1)) / 25));
        d += `M${r1(4 + i * 4)} ${r1(50 - h / 2)}v${h}`;
      }
      return {
        bg: k,
        defs: [],
        art: [
          { t: "path", a: { d: "M0 50H100", stroke: NIGHT, "stroke-width": 0.6 } },
          { t: "path", a: { d, stroke: NIGHT, "stroke-width": 2.4, transform: `rotate(${r1(rot / 3)} 50 50)` } },
        ],
      };
    }
    case "glyph":
    default: {
      return {
        bg: k,
        defs: [],
        art: [
          { t: "path", a: { d: "M0 8H100M0 14H100M0 20H100", stroke: NIGHT, "stroke-width": 2, transform: `translate(0 ${r1(dy + 70)})` } },
          {
            t: "text",
            a: {
              x: r1(52 + dx),
              y: 86,
              "text-anchor": "middle",
              "font-family": "Archivo Variable,Archivo,Arial Narrow,sans-serif",
              "font-size": 112,
              "font-weight": 800,
              "font-stretch": "extra-condensed",
              fill: NIGHT,
            },
            text: firstGlyph(input.title),
          },
        ],
      };
    }
  }
}

/** The plate as a node tree (an <svg> root). */
export function plateTree(input: PlateInput, mode: PlateMode = "both"): SvgNode {
  const spec = plateSpec(input.seed);
  const id = `cp${spec.seed.toString(36)}`;
  const { bg, defs, art } = patternNodes(spec, input, id);
  const rnd = seededRandom(spec.seed ^ 0x5bd1e995);
  // Simpler look: one shape, two colors, no pattern.
  const flat: SvgNode = {
    t: "g",
    a: { class: "cp-flat" },
    c: [
      { t: "rect", a: { width: 100, height: 100, fill: spec.ink } },
      { t: "circle", a: { cx: r1(35 + rnd() * 30), cy: r1(35 + rnd() * 30), r: 24, fill: NIGHT } },
    ],
  };
  const bold: SvgNode = { t: "g", a: { class: "cp-art" }, c: [{ t: "rect", a: { width: 100, height: 100, fill: bg } }, ...art] };
  const children: SvgNode[] = [];
  if (mode !== "flat" && defs.length) children.push({ t: "defs", c: defs });
  if (mode !== "flat") children.push(bold);
  if (mode !== "art") children.push(flat);
  return {
    t: "svg",
    a: { viewBox: "0 0 100 100", preserveAspectRatio: "xMidYMid slice", "data-pattern": spec.pattern },
    c: children,
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function svgToString(node: SvgNode, root = true): string {
  const attrs = { ...(root ? { xmlns: "http://www.w3.org/2000/svg" } : {}), ...(node.a ?? {}) };
  const a = Object.entries(attrs)
    .map(([k, v]) => ` ${k}="${esc(String(v))}"`)
    .join("");
  const inner = (node.text !== undefined ? esc(node.text) : "") + (node.c ?? []).map((c) => svgToString(c, false)).join("");
  return `<${node.t}${a}>${inner}</${node.t}>`;
}

/** The plate as a standalone SVG document string (for canvas drawing and size checks). */
export function plateSvg(input: PlateInput, mode: Exclude<PlateMode, "both"> = "art", size?: number): string {
  const tree = plateTree(input, mode);
  if (size) tree.a = { ...tree.a, width: size, height: size };
  return svgToString(tree);
}
