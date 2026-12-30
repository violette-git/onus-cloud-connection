/**
 * ONUS Guess: pure rules (no network). Tested by guessLogic.test.mjs (npm run test:guess).
 * The database (migrations 20261222140000_onus_guess_game.sql and 20261222190000_onus_guess_four_labels.sql)
 * is the source of truth for points
 * and answers; these mirror it for words, the share card and the calibration view.
 */
export type GuessClass = "ai" | "ai_human" | "human_ai" | "human";
export type Confidence = 1 | 2 | 3;

/**
 * The four answers: the site's four AI labels, by name only (the same names as AI_LEVELS in lib/tools.ts).
 * ONUS never defines them; the answer key is simply how the artist labels their own song.
 */
export const GUESS_CHOICES: { id: GuessClass; label: string; level: string }[] = [
  { id: "ai", label: "AI", level: "ai_generated" },
  { id: "ai_human", label: "AI+Human", level: "ai_core" },
  { id: "human_ai", label: "Human+AI", level: "ai_production" },
  { id: "human", label: "Human", level: "no_ai" },
];

/** The answers in one line for the page's words: "AI, AI+Human, Human+AI or Human". */
export const CHOICES_TEXT = `${GUESS_CHOICES.slice(0, -1).map((c) => c.label).join(", ")} or ${GUESS_CHOICES[GUESS_CHOICES.length - 1]!.label}`;

export const CONFIDENCE: { id: Confidence; label: string }[] = [
  { id: 1, label: "Just a guess" },
  { id: 2, label: "Fairly sure" },
  { id: 3, label: "Certain" },
];

export function choiceLabel(c: GuessClass | null | undefined): string {
  return GUESS_CHOICES.find((x) => x.id === c)?.label ?? "";
}

/** Same classes as game_private.class_of(). */
export function classOfLevel(level: string | null | undefined): GuessClass | null {
  return GUESS_CHOICES.find((c) => c.level === level)?.id ?? null;
}

/** Place in the site's list of labels (0 to 3), like game_private.rank_of(). */
function rankOf(c: GuessClass): number {
  return GUESS_CHOICES.findIndex((x) => x.id === c);
}

export type Outcome = "right" | "close" | "wrong";
/** Right, close (the label next to it in the site's list) or wrong. */
export function outcomeOf(guess: GuessClass, truth: GuessClass): Outcome {
  if (guess === truth) return "right";
  if (Math.abs(rankOf(guess) - rankOf(truth)) === 1) return "close";
  return "wrong";
}

/** Mirrors game_private.points(). */
export function guessPoints(guess: GuessClass, truth: GuessClass, confidence: Confidence): number {
  const i = confidence - 1;
  const o = outcomeOf(guess, truth);
  if (o === "right") return [50, 75, 100][i]!;
  if (o === "close") return [20, 10, 0][i]!;
  return [0, -25, -50][i]!;
}

/** The share card's row of squares: right, close, wrong, or not played yet. */
export function shareSquares(items: Array<{ guess: GuessClass | null; truth: GuessClass | null }>): string {
  return items
    .map((i) => {
      if (!i.guess || !i.truth) return "\u2B1C";
      const o = outcomeOf(i.guess, i.truth);
      return o === "right" ? "\uD83D\uDFE9" : o === "close" ? "\uD83D\uDFE8" : "\uD83D\uDFE5";
    })
    .join("");
}

export function shareText(opts: {
  day: string;
  items: Array<{ guess: GuessClass | null; truth: GuessClass | null; points: number | null }>;
  /** Days this person has played, which only ever goes up. */
  days: number;
  origin: string;
}): string {
  const right = opts.items.filter((i) => i.guess && i.guess === i.truth).length;
  const points = opts.items.reduce((n, i) => n + (i.points ?? 0), 0);
  const lines = [
    `ONUS Guess ${opts.day}: ${right}/${opts.items.length}, ${points} points`,
    shareSquares(opts.items),
    opts.days > 1 ? `${opts.days} days played` : null,
    `${CHOICES_TEXT}? Can you tell?`,
    `${opts.origin.replace(/\/$/, "")}/guess`,
  ];
  return lines.filter(Boolean).join("\n");
}

/** One line on how well a player's confidence matches their hits (their calibration). */
export function calibrationLine(rows: Array<{ confidence: number; n: number; right: number }>): string | null {
  const certain = rows.find((r) => r.confidence === 3);
  const guess = rows.find((r) => r.confidence === 1);
  if (certain && certain.n >= 3) {
    const pct = Math.round((100 * certain.right) / certain.n);
    if (pct >= 80) return `When you say Certain, you're right ${pct}% of the time. Your gut is well tuned.`;
    if (pct < 50) return `When you say Certain, you're right ${pct}% of the time. Picking Fairly sure more often would save you points.`;
    return `When you say Certain, you're right ${pct}% of the time.`;
  }
  if (guess && guess.n >= 3) {
    const pct = Math.round((100 * guess.right) / guess.n);
    if (pct >= 70) return `Your plain guesses are right ${pct}% of the time. You can afford to be more sure.`;
  }
  return null;
}

export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((100 * part) / whole) : 0;
}

/** Fool rate words for a song page; null until enough people have guessed. */
export const FOOL_RATE_MIN_GUESSES = 5;
export function foolRateLine(stats: { guesses: number; fooled: number } | null | undefined): string | null {
  if (!stats || stats.guesses < FOOL_RATE_MIN_GUESSES) return null;
  const pct = percent(stats.fooled, stats.guesses);
  return `Fooled ${pct}% of ${stats.guesses} listeners in ONUS Guess`;
}

/** mm:ss for the hook picker. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Default hook: 35% into the song, kept inside it. Mirrors game_private.clip_window(). */
export function defaultHook(durationMs: number, lenMs = 30000): { start: number; len: number } {
  const len = Math.min(lenMs, 30000, Math.max(durationMs - 1000, 5000));
  let start = Math.round(durationMs * 0.35);
  if (start + len > durationMs) start = Math.max(durationMs - len, 0);
  return { start, len };
}
