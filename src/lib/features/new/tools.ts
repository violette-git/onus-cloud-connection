/** Words and sums for the artist pages (albums, press kit, two versions, numbers). No imports, so tools.test.mjs loads this file directly. */

/** The database answers -1 for 1 to 4 listens: a number that small could point at one person. */
export const FEW = -1;
export const countText = (n: number): string => (n === FEW ? "a few" : n.toLocaleString("en-US"));

export interface DayCount {
  d: string;
  n: number;
}
export interface Bar {
  label: string;
  /** What is said for it: "12 plays", "a few plays". */
  text: string;
  /** 0 to 1 of the tallest bar. */
  height: number;
}
/** Bars for the chart: every day up to 30, whole weeks above that. A "few" day draws as a low bar. */
export function dayBars(days: DayCount[], locale?: string): Bar[] {
  const size = days.length > 31 ? 7 : 1;
  const name = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(locale, { month: "short", day: "numeric" });
  const groups: DayCount[][] = [];
  // Counted from today back, so the last bar is always a whole one.
  for (let end = days.length; end > 0; end -= size) groups.unshift(days.slice(Math.max(0, end - size), end));
  const sums = groups.map((g) => ({ first: g[0]!.d, last: g[g.length - 1]!.d, n: g.reduce((a, x) => a + Math.max(0, x.n), 0), few: g.some((x) => x.n === FEW) }));
  const top = Math.max(5, ...sums.map((s) => s.n));
  return sums.map((s) => {
    const n = s.n === 0 && s.few ? FEW : s.n;
    return {
      label: size === 1 ? name(s.first) : `${name(s.first)} to ${name(s.last)}`,
      text: `${countText(n)}${s.few && s.n > 0 ? " or more" : ""} ${n === 1 ? "play" : "plays"}`,
      height: n === FEW ? 0.06 : s.n / top,
    };
  });
}

/** "3 songs, 12 min" for an album. Songs with no known length are left out of the time. */
export function albumLine(songs: number, ms: number): string {
  const min = Math.round(ms / 60_000);
  return `${songs} ${songs === 1 ? "song" : "songs"}${min > 0 ? `, ${min} min` : ""}`;
}
/** "Dec 1, 2026", or "Out Dec 30, 2026" while the day is still to come. */
export function releaseText(day: string, today: string, locale?: string): string {
  const text = new Date(`${day}T12:00:00`).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
  return day > today ? `Out ${text}` : text;
}

export const WHY = [
  { id: "voice", label: "The voice" },
  { id: "beat", label: "The beat" },
  { id: "melody", label: "The melody" },
  { id: "words", label: "The words" },
  { id: "energy", label: "The energy" },
  { id: "mix", label: "How it sounds" },
  { id: "ending", label: "The ending" },
] as const;

/** Whole percents that always add up to 100. */
export function shares(a: number, b: number): { a: number; b: number } {
  if (a + b === 0) return { a: 0, b: 0 };
  const pa = Math.round((100 * a) / (a + b));
  return { a: pa, b: 100 - pa };
}
/** Is the result worth trusting yet? Said to the artist only. */
export function verdict(a: number, b: number): string {
  const n = a + b;
  if (n === 0) return "No picks yet. Share the link to get some.";
  if (n < 5) return "Too few picks to say yet.";
  const lead = Math.abs(a - b);
  // About two standard deviations of a coin toss.
  return lead >= 2 * Math.sqrt(n) ? "A clear winner." : "Close. It could still go either way.";
}
/** "Ends in 3 days", "Ends today". */
export function endsText(at: string, now: number): string {
  const days = Math.ceil((new Date(at).getTime() - now) / 86_400_000);
  return days <= 0 ? "Over" : days === 1 ? "Ends today" : `Ends in ${days} days`;
}
/** A contact is a mail address, a web address, or just words. */
export function contactHref(v: string): string | null {
  const t = v.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return `mailto:${t}`;
  if (/^https:\/\/[^\s]+$/i.test(t)) return t;
  return null;
}
