/**
 * Lyric cards: which lines of a song can go on a card and how a choice of 1 to 4 neighbors grows and shrinks.
 * The picture itself is drawn in src/lib/lyricArt.ts. No imports, so lyricCard.test.mjs loads this file directly.
 */
export const CARD_LINES = 4;
export const CARD_CHARS = 240;

export type CardShape = "tall" | "story";
export type CardLook = "quote" | "ink" | "print";
export const CARD_SIZE: Record<CardShape, { w: number; h: number }> = { tall: { w: 1080, h: 1350 }, story: { w: 1080, h: 1920 } };

export type LyricRow =
  /** A line that can be picked. `at` counts only these. */
  | { kind: "line"; at: number; text: string }
  /** [Chorus], Verse 2: and the like. */
  | { kind: "tag"; text: string }
  | { kind: "gap" };

const HEAD = /^(?:(?:pre|post)[ -]?)?(?:intro|verse|chorus|hook|bridge|refrain|outro|interlude|instrumental|break|breakdown|drop|solo|ending)(?: ?\d{1,2})?(?: ?x\d{1,2})? ?:$/i;

/** The lyrics as rows. Notes in [brackets] never reach a card, also when words follow them on the same line. */
export function lyricRows(text: string): LyricRow[] {
  const rows: LyricRow[] = [];
  let at = 0;
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim();
    const words = line.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
    if (words && !HEAD.test(words) && /[\p{L}\p{N}]/u.test(words)) rows.push({ kind: "line", at: at++, text: words });
    else if (line) rows.push({ kind: "tag", text: line });
    else if (rows.length && rows[rows.length - 1]!.kind !== "gap") rows.push({ kind: "gap" });
  }
  while (rows.length && rows[rows.length - 1]!.kind === "gap") rows.pop();
  return rows;
}

/** Only the lines that can be picked. */
export const cardLines = (rows: readonly LyricRow[]): string[] => rows.flatMap((r) => (r.kind === "line" ? [r.text] : []));

/** The first and last line picked, counted among the lines that can be. */
export interface Picked {
  from: number;
  to: number;
}

const size = (s: string) => Array.from(s).length;

/** Letters on the card, a line break counting as one. */
export function cardChars(lines: readonly string[], p: Picked | null): number {
  if (!p) return 0;
  const some = lines.slice(p.from, p.to + 1);
  return some.reduce((n, l) => n + size(l), Math.max(0, some.length - 1));
}

/** Whether this choice fits. One line always does: a very long one is cut on the card. */
export function fitsCard(lines: readonly string[], p: Picked): boolean {
  if (p.from < 0 || p.to >= lines.length || p.to < p.from) return false;
  const n = p.to - p.from + 1;
  return n === 1 || (n <= CARD_LINES && cardChars(lines, p) <= CARD_CHARS);
}

/** Takes the line above or below too. The same choice back when that does not fit. */
export function growCard(lines: readonly string[], p: Picked, way: "up" | "down"): Picked {
  const next = way === "up" ? { from: p.from - 1, to: p.to } : { from: p.from, to: p.to + 1 };
  return fitsCard(lines, next) ? next : p;
}

/** A press on a line: a neighbor joins, an end leaves, any other line starts over. */
export function pressLine(lines: readonly string[], p: Picked | null, at: number): Picked | null {
  if (at < 0 || at >= lines.length) return p;
  if (!p || at < p.from - 1 || at > p.to + 1) return { from: at, to: at };
  if (at === p.from - 1) return growCard(lines, p, "up");
  if (at === p.to + 1) return growCard(lines, p, "down");
  if (p.from === p.to) return null;
  if (at === p.from) return { from: at + 1, to: p.to };
  if (at === p.to) return { from: p.from, to: at - 1 };
  return { from: at, to: at };
}

/** Why the card can't take the line above or below, or null when it can. */
export function cardLimit(lines: readonly string[], p: Picked, way: "up" | "down"): string | null {
  const at = way === "up" ? p.from - 1 : p.to + 1;
  if (at < 0) return "That is the first line.";
  if (at >= lines.length) return "That is the last line.";
  if (p.to - p.from + 1 >= CARD_LINES) return `A card holds ${CARD_LINES} lines.`;
  return growCard(lines, p, way) === p ? `A card holds ${CARD_CHARS} letters.` : null;
}

/** The words of the card, line by line. */
export function cardText(lines: readonly string[], p: Picked): string[] {
  const some = lines.slice(p.from, p.to + 1);
  if (some.length !== 1 || size(some[0]!) <= CARD_CHARS) return some;
  const cut = Array.from(some[0]!).slice(0, CARD_CHARS - 1).join("");
  const space = cut.lastIndexOf(" ");
  return [`${(space > CARD_CHARS * 0.7 ? cut.slice(0, space) : cut).trimEnd()}…`];
}
