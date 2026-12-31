/**
 * Where a weekly challenge stands, from its stored status and its dates. Pure: no runtime imports, so
 * challengePhase.test.mjs loads this file directly.
 *
 * Stored status (challenges.status): draft, open, judging, closed. An open challenge before starts_at is
 * "upcoming"; after ends_at it is "judging" in the UI even before the judges move it (entries are closed
 * by the database at ends_at either way).
 */

export type ChallengeStatus = "draft" | "open" | "judging" | "closed";
export type ChallengePhase = "draft" | "upcoming" | "open" | "judging" | "closed";

export interface ChallengeTimes {
  status: ChallengeStatus;
  starts_at: string;
  ends_at: string;
}

export const CHALLENGE_MAX_WINNERS = 3;

export function challengePhase(c: ChallengeTimes, now: number = Date.now()): ChallengePhase {
  if (c.status === "draft" || c.status === "closed" || c.status === "judging") return c.status;
  const start = Date.parse(c.starts_at);
  const end = Date.parse(c.ends_at);
  if (now < start) return "upcoming";
  if (now >= end) return "judging";
  return "open";
}

/** True when the database will take an entry right now. */
export function canEnterNow(c: ChallengeTimes, now: number = Date.now()): boolean {
  return challengePhase(c, now) === "open";
}

/** True when the judges may pick winners (the database's rule in challenge_pick_winners). */
export function canPickWinners(c: ChallengeTimes, now: number = Date.now()): boolean {
  return c.status === "judging" || (c.status === "open" && now >= Date.parse(c.ends_at));
}

export const PHASE_LABEL: Record<ChallengePhase, string> = {
  draft: "Draft",
  upcoming: "Starts soon",
  open: "Open for entries",
  judging: "Judging",
  closed: "Winners picked",
};

/** "3 days left", "5 hours left", "Less than an hour left", or null once it has ended. */
export function timeLeftText(endsAt: string, now: number = Date.now()): string | null {
  const ms = Date.parse(endsAt) - now;
  if (!(ms > 0)) return null;
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `${Math.floor(hours / 24)} days left`;
  if (hours >= 24) return "1 day left";
  if (hours >= 2) return `${hours} hours left`;
  if (hours === 1) return "1 hour left";
  return "Less than an hour left";
}

/** The same time left as a big number and its word: { n: "17", of: "days left" }. Null once it has ended. */
export function countdown(endsAt: string, now: number = Date.now()): { n: string; of: string } | null {
  const ms = Date.parse(endsAt) - now;
  if (!(ms > 0)) return null;
  const hours = Math.floor(ms / 3_600_000);
  const [n, word] = hours >= 24 ? [Math.floor(hours / 24), "day"] : hours >= 1 ? [hours, "hour"] : [Math.max(1, Math.floor(ms / 60_000)), "minute"];
  return { n: String(n), of: `${word}${n === 1 ? "" : "s"} left` };
}

export function placeLabel(rank: number): string {
  return rank === 1 ? "Winner" : rank === 2 ? "2nd place" : rank === 3 ? "3rd place" : `#${rank}`;
}

/**
 * Winners in the order the judge picked them, checked like the database does: 1 to 3, all different,
 * all from this challenge's entries. Returns an error sentence, or null when the list is fine.
 */
export function winnersError(picked: string[], entryIds: string[]): string | null {
  if (picked.length < 1) return "Pick at least one winner.";
  if (picked.length > CHALLENGE_MAX_WINNERS) return "Pick up to 3 winners.";
  if (new Set(picked).size !== picked.length) return "Each winner must be a different entry.";
  const known = new Set(entryIds);
  if (picked.some((id) => !known.has(id))) return "Winners must be entries in this challenge.";
  return null;
}

/* ------------------------------------------------------------------ Central time (the station's clock) */

export const CHALLENGE_TZ = "America/Chicago";

const centralDay = new Intl.DateTimeFormat("en-CA", { timeZone: CHALLENGE_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

export interface DayTab {
  /** Day of the month. */
  n: number;
  state: "gone" | "today" | "left" | "last";
}

/**
 * Every day a challenge runs (Central), as the tear-off tabs of its flyer: the days gone by are torn off.
 * Empty when it runs too long to draw one tab a day.
 */
export function dayTabs(c: Pick<ChallengeTimes, "starts_at" | "ends_at">, now: number = Date.now(), most = 24): DayTab[] {
  const day = (ms: number) => Date.parse(`${centralDay.format(ms)}T00:00:00Z`);
  const start = Date.parse(c.starts_at);
  const end = Date.parse(c.ends_at);
  if (!(end > start)) return [];
  // An end at midnight belongs to the day before it.
  const first = day(start), last = day(end - 1), today = day(now);
  const count = Math.round((last - first) / 86_400_000) + 1;
  if (count > most) return [];
  return Array.from({ length: count }, (_, i) => {
    const at = first + i * 86_400_000;
    return { n: new Date(at).getUTCDate(), state: at < today ? "gone" : at === last ? "last" : at === today ? "today" : "left" };
  });
}

/** "Jan 17": the last day to enter, Central. */
export function lastDayText(endsAt: string): string {
  const ms = Date.parse(endsAt) - 1;
  return Number.isFinite(ms) ? new Intl.DateTimeFormat("en-US", { timeZone: CHALLENGE_TZ, month: "short", day: "numeric" }).format(ms) : "";
}

const centralFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: CHALLENGE_TZ,
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** "Mon, Dec 28, 12:00 AM Central". Challenges run on Central time, like ONUS Radio. */
export function centralTimeText(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return `${centralFmt.format(ms).replace(/\u202f/g, " ")} Central`;
}

/** "Mon, Dec 28, 12:00 AM to Mon, Jan 4, 12:00 AM Central". */
export function centralRangeText(startsAt: string, endsAt: string): string {
  const a = centralTimeText(startsAt).replace(/ Central$/, "");
  const b = centralTimeText(endsAt);
  return a && b ? `${a} to ${b}` : "";
}

function centralOffsetMs(ms: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CHALLENGE_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(ms);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return asUtc - (ms - (ms % 1000));
}

/**
 * A date and time typed as Central time ("2026-12-28", "00:00") as an ISO instant, for the admin form.
 * Null when either part is not a real date or time.
 */
export function centralToIso(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, m, day] = [Number(d[1]), Number(d[2]), Number(d[3])];
  const [hh, mm] = [Number(t[1]), Number(t[2])];
  if (m < 1 || m > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) return null;
  const guess = Date.UTC(y, m - 1, day, hh, mm);
  let ms = guess - centralOffsetMs(guess);
  ms = guess - centralOffsetMs(ms);
  const check = new Date(ms + centralOffsetMs(ms));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== day) return null;
  return new Date(ms).toISOString();
}

/** The next Monday at 12 AM Central after now, and a week later: the usual challenge week. */
export function nextCentralWeek(now: number = Date.now()): { startsAt: string; endsAt: string } {
  const local = new Date(now + centralOffsetMs(now));
  const dow = local.getUTCDay();
  const add = ((8 - dow) % 7) || 7;
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + add));
  const ymd = (x: Date) => x.toISOString().slice(0, 10);
  const end = new Date(start.getTime() + 7 * 86_400_000);
  return { startsAt: centralToIso(ymd(start), "00:00")!, endsAt: centralToIso(ymd(end), "00:00")! };
}

/** The winners chosen in the three place slots (1st, 2nd, 3rd), in order, empties dropped. */
export function winnersFromSlots(slots: ReadonlyArray<string | null | undefined>): string[] {
  return slots.filter((x): x is string => typeof x === "string" && x.length > 0);
}

/** An instant as Central date and time strings ("2026-12-28", "00:00"), for filling the admin form. */
export function centralParts(iso: string): { date: string; time: string } {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return { date: "", time: "" };
  const local = new Date(ms + centralOffsetMs(ms));
  return { date: local.toISOString().slice(0, 10), time: local.toISOString().slice(11, 16) };
}
