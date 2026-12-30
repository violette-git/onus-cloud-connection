/** Badges on a profile, the pure part: their order and the founding artist's words. No imports, so the node test loads it directly. */

interface Row {
  kind: string;
  rank: number | null;
  awarded_at: string | null;
}

const ORDER = ["challenge_winner", "founding_artist", "first_finder", "curator"];
const place = (kind: string) => (ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length);

/** Winners first (best place, then newest), then the founding badge, then Curator. When there are too many, wins make room. */
export function badgesToShow<T extends Row>(all: T[], max = 8): T[] {
  const sorted = [...all].sort((a, b) => place(a.kind) - place(b.kind) || (a.rank ?? 9) - (b.rank ?? 9) || (b.awarded_at ?? "").localeCompare(a.awarded_at ?? ""));
  const wins = sorted.filter((b) => b.kind === "challenge_winner");
  const rest = sorted.filter((b) => b.kind !== "challenge_winner");
  return [...wins.slice(0, Math.max(0, max - rest.length)), ...rest].slice(0, max);
}

/** "No. 7", or null when the number is not one of the 100. */
export const foundingNo = (rank: number | null | undefined): string | null => (typeof rank === "number" && rank >= 1 && rank <= 100 ? `No. ${rank}` : null);

/** "93 founding artist badges left", or null when there is nothing to say. */
export function foundingLeftLine(left: number | null | undefined): string | null {
  if (typeof left !== "number" || !Number.isFinite(left) || left < 1) return null;
  return left === 1 ? "1 founding artist badge left" : `${left} founding artist badges left`;
}
