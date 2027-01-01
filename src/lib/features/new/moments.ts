/**
 * Moment comments: a comment on a song can point at a second of it (comments.at_ms). The plain rules behind the
 * chip, the box where a time is typed, the marks on the seek bar and the words that show as the song passes them.
 * No imports, so moments.test.mjs loads this file directly.
 */
/** The database takes two hours at most. */
export const MOMENT_MAX_S = 7200;
/** How long a comment shows while the song passes it. */
export const PEEK_S = 3;
/** "By moment" is a choice from this many on. */
export const ENOUGH_TO_SORT = 3;
/** Comments with a score this low start folded, so they don't show on the player either. */
const BURIED = -4;

const two = (n: number) => String(n).padStart(2, "0");

/** 83 to "1:23", 3723 to "1:02:03". */
export function momentText(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** "1:23", "1:02:03" or "83" to seconds. Null for anything else. */
export function parseMoment(text: string): number | null {
  const m = /^(?:(?:(\d{1,2}):)?(\d{1,3}):)?(\d{1,4})$/.exec(text.trim());
  if (!m) return null;
  const [, h, min, sec] = m;
  if (min !== undefined && (sec!.length !== 2 || Number(sec) > 59)) return null;
  if (h !== undefined && Number(min) > 59) return null;
  return Number(h ?? 0) * 3600 + Number(min ?? 0) * 60 + Number(sec);
}

/** One second earlier or later, inside the song when its length is known. */
export function stepMoment(seconds: number, by: number, length: number | null): number {
  const last = Math.floor(length && length > 0 ? Math.min(length, MOMENT_MAX_S) : MOMENT_MAX_S);
  return Math.max(0, Math.min(last, Math.floor(seconds) + by));
}

/**
 * The second a new comment gets by itself from a song someone picked: where it plays, or where it was paused.
 * None for a song that was never started or has run out: then the comment is about all of it.
 */
export function ownMoment(at: number | null, length: number | null, playing: boolean): number | null {
  if (at === null || !Number.isFinite(at) || at < 0 || at > MOMENT_MAX_S) return null;
  if (playing) return at;
  return at >= 1 && !(length && at >= length - 1) ? at : null;
}

/** What is wrong with a typed time, in words, or null. */
export function momentTrouble(text: string, length: number | null): string | null {
  const s = parseMoment(text);
  if (s === null) return "Write the time as minutes and seconds, like 1:23, or take it off.";
  if (length && s > Math.ceil(length)) return `The song ends at ${momentText(length)}. Pick an earlier time.`;
  return s > MOMENT_MAX_S ? "Pick a time in the first two hours." : null;
}

interface Timed {
  id: string;
  parent_id: string | null;
  /** Missing where the database does not have it yet. */
  at_ms?: number | null;
}

/** The second a comment points at, or null. Replies never have one. */
export function momentOf(c: Pick<Timed, "parent_id" | "at_ms">): number | null {
  return typeof c.at_ms === "number" && Number.isFinite(c.at_ms) && c.at_ms >= 0 && !c.parent_id ? c.at_ms / 1000 : null;
}

export const canSortByMoment = (comments: ReadonlyArray<Pick<Timed, "parent_id" | "at_ms">>): boolean => comments.filter((c) => momentOf(c) !== null).length >= ENOUGH_TO_SORT;

export interface Mark {
  id: string;
  /** Seconds into the song. */
  at: number;
  who: string;
  text: string;
  /** Upvotes minus downvotes. */
  score: number;
}

interface Said extends Timed {
  body: string;
  author?: { handle?: string | null; display_name?: string | null } | null;
}

/** A comment on one line, cut at a word. */
export function oneLine(body: string, most = 90): string {
  const flat = body.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  if (chars.length <= most) return flat;
  const cut = chars.slice(0, most - 1).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > most * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** The comments that point at the song, in its order, without the ones buried by votes. */
export function marksOf(comments: readonly Said[], scores?: ReadonlyMap<string, { ups: number; downs: number }>): Mark[] {
  const out: Mark[] = [];
  for (const c of comments) {
    const at = momentOf(c);
    if (at === null) continue;
    const s = scores?.get(c.id);
    const score = s ? s.ups - s.downs : 0;
    if (score <= BURIED) continue;
    out.push({ id: c.id, at, who: c.author?.display_name?.trim() || (c.author?.handle ? `@${c.author.handle}` : "Someone"), text: oneLine(c.body), score });
  }
  return out.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
}

/** Where the marks stand on the bar, 0 to 1. Marks closer than 1 part in 200 share one. */
export function tickPlaces(marks: readonly Mark[], length: number): number[] {
  if (!(length > 0)) return [];
  const seen = new Set<number>();
  for (const m of marks) if (m.at <= length) seen.add(Math.round((m.at / length) * 200) / 200);
  return [...seen].sort((a, b) => a - b);
}

/** A mark and the second its words start to show. */
export interface Peek extends Mark {
  from: number;
}
/** How much later than its second a comment may show when others stand in its place. */
export const PEEK_LATE_S = 6;

/** The marks whose words show, never two at once. Of marks close together the best liked one is on time, the others follow right after it while that is still near. */
export function peekPlan(marks: readonly Mark[], hold = PEEK_S, late = PEEK_LATE_S): Peek[] {
  const kept: Peek[] = [];
  for (const m of [...marks].sort((a, b) => b.score - a.score || a.at - b.at)) {
    const from = [m.at, ...kept.map((k) => k.from + hold)].filter((s) => s >= m.at && s <= m.at + late && kept.every((k) => Math.abs(k.from - s) >= hold)).sort((a, b) => a - b)[0];
    if (from !== undefined) kept.push({ ...m, from });
  }
  return kept.sort((a, b) => a.from - b.from);
}

/** The one whose words show at this second. */
export function peekAt(plan: readonly Peek[], t: number, hold = PEEK_S): Peek | null {
  return plan.find((m) => t >= m.from && t < m.from + hold) ?? null;
}
