/** Radio hours, song battles and the release planner: the parts without a network. */

export type BookingKind = "first_play" | "takeover" | "battle" | "countdown";
export const KIND_LABEL: Record<BookingKind, string> = { first_play: "First play", takeover: "Artist hour", battle: "Song battle", countdown: "Countdown" };

/** An hour holds this much music and talk (the database checks the same). */
export const HOUR = { minSongs: 5, maxSongs: 25, minMs: 30 * 60_000, maxMs: 64 * 60_000, talkMs: 9_000 };
export const hourLength = (songs: Array<{ duration_ms: number | null }>): number => songs.reduce((n, s) => n + (s.duration_ms ?? 0) + HOUR.talkMs, 0);
/** What still stands in the way of booking these songs, or null. */
export function hourProblem(songs: Array<{ duration_ms: number | null }>): string | null {
  const ms = hourLength(songs);
  if (songs.length < HOUR.minSongs) return `Pick at least ${HOUR.minSongs} songs.`;
  if (songs.length > HOUR.maxSongs) return `${HOUR.maxSongs} songs is the most.`;
  if (ms < HOUR.minMs) return "Fill at least half an hour.";
  if (ms > HOUR.maxMs) return "That is more than an hour. Take a song out.";
  return null;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
/** "Today", "Tomorrow", "Sat, Jan 3", in the reader's own time. */
export function dayText(at: string, now: number): string {
  const d = new Date(at);
  if (sameDay(d, new Date(now))) return "Today";
  if (sameDay(d, new Date(now + 86_400_000))) return "Tomorrow";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
export const timeText = (at: string): string => new Date(at).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
export const whenText = (at: string, now: number): string => `${dayText(at, now)} at ${timeText(at)}`;
/** The free hours, by the reader's own days. */
export function byDay(hours: string[], now: number): Array<{ day: string; hours: string[] }> {
  const out: Array<{ day: string; hours: string[] }> = [];
  for (const h of hours) {
    const day = dayText(h, now);
    const last = out[out.length - 1];
    if (last?.day === day) last.hours.push(h);
    else out.push({ day, hours: [h] });
  }
  return out;
}

/** "Voting ends in 5 hours". */
export function voteEnds(at: string, now: number): string {
  const min = Math.ceil((new Date(at).getTime() - now) / 60_000);
  if (min <= 0) return "Voting is over";
  if (min < 60) return `Voting ends in ${min} ${min === 1 ? "minute" : "minutes"}`;
  const h = Math.round(min / 60);
  return `Voting ends in ${h} ${h === 1 ? "hour" : "hours"}`;
}

/* ---------------------------------------------------------------- release planner */

export interface StepPlan {
  key: string;
  label: string;
  /** Days from the release: -7 is a week before. */
  days: number;
  to?: string;
  cta?: string;
}
export const RELEASE_STEPS: StepPlan[] = [
  { key: "finish", label: "Finish the song and its cover", days: -14 },
  { key: "versions", label: "Can't decide? Let people pick between two versions", days: -12, to: "/versions", cta: "Two versions" },
  { key: "press", label: "Bring your press kit up to date", days: -7, to: "press", cta: "Press kit" },
  { key: "add", label: "Add the song to ONUS, with its audio file and lyrics", days: -2, to: "/songs/new", cta: "Add a song" },
  { key: "first_play", label: "Book its first play on ONUS Radio", days: -2, to: "/radio-hours", cta: "Book it" },
  { key: "clip", label: "Make a video clip and a lyric card", days: -1, to: "song", cta: "Open the song" },
  { key: "share", label: "Release day: share the song, the clip and the time of its first play", days: 0, to: "song", cta: "Open the song" },
  { key: "reply", label: "Answer the people who commented", days: 1, to: "song", cta: "Open the song" },
  { key: "swap", label: "Get three reviews", days: 3, to: "/swap", cta: "Review swap" },
  { key: "numbers", label: "Look at how it did", days: 7, to: "/stats", cta: "Your numbers" },
];
export const dayOf = (iso: string): Date => new Date(`${iso}T12:00:00`);
export const isoDay = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const daysUntil = (iso: string, now: number): number => Math.round((dayOf(iso).getTime() - dayOf(isoDay(new Date(now))).getTime()) / 86_400_000);
/** Steps that would already be behind are due today, in the same order. */
export function planSteps(releaseOn: string, now: number): Array<{ key: string; label: string; days: number }> {
  const left = daysUntil(releaseOn, now);
  return RELEASE_STEPS.map(({ key, label, days }) => ({ key, label, days: Math.max(days, Math.min(0, -left)) + 0 }));
}
/** "in 12 days", "today", "3 days ago". */
export function awayText(iso: string, now: number): string {
  const n = daysUntil(iso, now);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
/** Where a step's button leads. Steps about the song need the song. */
export function stepLink(key: string | null, song: string | null, handle: string): { to: string; cta: string } | null {
  const s = RELEASE_STEPS.find((x) => x.key === key);
  if (!s?.to || !s.cta) return null;
  if (s.to === "song") return song ? { to: `/songs/${song}`, cta: s.cta } : null;
  if (s.to === "press") return { to: `/u/${handle}/press`, cta: s.cta };
  if (key === "add" && song) return null;
  return { to: s.to, cta: s.cta };
}
