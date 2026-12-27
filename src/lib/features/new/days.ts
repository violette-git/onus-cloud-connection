/**
 * Your days, the pure part: the marks along the way and the words. The count only goes up, so nothing here ever
 * says that something was missed. No imports, so the node test (days.test.mjs) loads this file directly.
 */

/** The same marks as my_days() in the database. */
export const DAY_MARKS = [3, 7, 14, 30, 50, 75, 100, 150, 200, 300, 365, 500, 730, 1000] as const;

export interface DaysMine {
  total: number;
  /** Days with a guess in ONUS Guess. */
  guess_days: number;
  /** Something they did today already counts. */
  today: boolean;
  month: number;
  /** The last seven days, today last. */
  week: Array<{ day: string; on: boolean }>;
  /** The next mark, or null after the last one. */
  next: number | null;
}

const whole = (v: unknown): number => Math.max(0, Math.floor(Number(v) || 0));

/** my_days() as the page uses it, or null when the answer can't be read. */
export function readDays(data: unknown): DaysMine | null {
  const d = data as Partial<Record<keyof DaysMine, unknown>> | null;
  if (!d || typeof d.total !== "number" || !Array.isArray(d.week)) return null;
  const week = (d.week as Array<{ day?: unknown; on?: unknown } | null>).flatMap((x) => (typeof x?.day === "string" ? [{ day: x.day, on: x.on === true }] : []));
  return { total: whole(d.total), guess_days: whole(d.guess_days), today: d.today === true, month: whole(d.month), week: week.slice(-7), next: typeof d.next === "number" ? d.next : null };
}

export const daysWord = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;

/** The highest mark reached so far, 0 before the first. */
export const markOf = (total: number): number => DAY_MARKS.reduce<number>((best, m) => (m <= total ? m : best), 0);

/** "4 days to 14". Nothing after the last mark. */
export const nextLine = (d: Pick<DaysMine, "total" | "next">): string | null => (d.next !== null && d.next > d.total ? `${daysWord(d.next - d.total)} to ${d.next}` : null);

/** One friendly sentence. It never asks anyone to come back. */
export function warmLine(d: Pick<DaysMine, "total" | "today">): string {
  if (d.total === 0) return "Guess a clip, like a song or say something, and your first day lands here.";
  return d.today ? "Today counts." : "They all stay counted, however long you're gone.";
}

/**
 * The mark to celebrate now, or null. seen is the last mark this device celebrated. A device that never kept one
 * celebrates only the mark reached today, so an old account does not get a party for a mark from last year.
 */
export function celebrate(d: Pick<DaysMine, "total" | "today">, seen: number | null): number | null {
  const mark = markOf(d.total);
  if (!mark) return null;
  if (seen === null) return d.today && d.total === mark ? mark : null;
  return mark > seen ? mark : null;
}

/** "2026-12-26" to "Saturday". A calendar date, so no time zone may move it. */
export function weekday(day: string, style: "long" | "narrow" = "long"): string {
  const at = Date.parse(`${day}T12:00:00Z`);
  return Number.isFinite(at) ? new Date(at).toLocaleDateString("en-US", { weekday: style, timeZone: "UTC" }) : "";
}
