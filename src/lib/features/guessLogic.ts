/**
 * ONUS Guess: pure rules (no network). Tested by guessLogic.test.mjs (npm run test:guess).
 * The database (migration 20261222140000_onus_guess_game.sql) is the source of truth for points
 * and answers; these mirror it for words, the share card and the calibration view.
 */
export type GuessClass = "ai" | "mixed" | "human";
export type Confidence = 1 | 2 | 3;

/**
 * The three answers. ONUS never defines them: what counts as AI, AI and human, or human is each artist's
 * own call (they may have written the lyrics, sung over an AI track, or only mastered it), so the answer
 * key is simply how the artist labels their own song.
 */
export const GUESS_CHOICES: { id: GuessClass; label: string }[] = [
  { id: "ai", label: "AI" },
  { id: "mixed", label: "AI and human" },
  { id: "human", label: "Human" },
];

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
  if (level === "ai_generated") return "ai";
  if (level === "ai_core" || level === "ai_production") return "mixed";
  if (level === "no_ai") return "human";
  return null;
}

/** Mirrors game_private.points(). Exact, close (one side is AI and human) or wrong. */
export function guessPoints(guess: GuessClass, truth: GuessClass, confidence: Confidence): number {
  const i = confidence - 1;
  if (guess === truth) return [50, 75, 100][i]!;
  if (guess === "mixed" || truth === "mixed") return [20, 10, 0][i]!;
  return [0, -25, -50][i]!;
}

export type Outcome = "right" | "close" | "wrong";
export function outcomeOf(guess: GuessClass, truth: GuessClass): Outcome {
  if (guess === truth) return "right";
  if (guess === "mixed" || truth === "mixed") return "close";
  return "wrong";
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
  streak: number;
  origin: string;
}): string {
  const right = opts.items.filter((i) => i.guess && i.guess === i.truth).length;
  const points = opts.items.reduce((n, i) => n + (i.points ?? 0), 0);
  const lines = [
    `ONUS Guess ${opts.day}: ${right}/${opts.items.length}, ${points} points`,
    shareSquares(opts.items),
    opts.streak > 1 ? `${opts.streak} day streak` : null,
    "AI, AI and human, or human? Can you tell?",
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
