/**
 * The listening history, the pure part: seconds really heard, added up per song, and the summary in words.
 * No imports, so the node test (heard.test.mjs) loads this file directly. src/lib/history.ts does the rest.
 */

/** One song heard once, as history_add() takes it. */
export interface Heard {
  song: string;
  /** The radio station, or "" when the song was played on its own. */
  channel: string;
  seconds: number;
  /** When it started, by this device's clock (ms). */
  at: number;
}
/** What sounds at this moment. */
export type HeardNow = Pick<Heard, "song" | "channel">;
/** The song being heard now, with the last moment it was heard. */
export interface OpenHeard extends Heard {
  seen: number;
}

/** Shorter than this is a song passed by, not heard. The database keeps the same limit. */
export const HEARD_MIN_S = 10;
/** As many as the database takes at a time. */
export const HEARD_MOST = 200;
/** As many as wait on this device. A phone's own log can bring 500 at once. */
export const WAIT_MOST = 600;
/** A page in the background looks once a minute. A longer gap is a device that slept, and nobody listened. */
const STEP_MS = 75_000;
/** Quiet for this long ends the song. A shorter pause goes on where it was. */
const QUIET_MS = 150_000;
/** A song on repeat is handed over in pieces of an hour. */
const LONGEST_S = 3600;
const OLDEST_MS = 14 * 86_400_000;

export const sameHeard = (a: HeardNow | null | undefined, b: HeardNow | null | undefined): boolean => Boolean(a && b && a.song === b.song && a.channel === b.channel);

/** Milliseconds heard since the last look: only when the same thing sounded then and now. */
export function heardFor(last: { on: HeardNow | null; at: number } | null, on: HeardNow | null, now: number): number {
  return last && sameHeard(last.on, on) ? Math.max(0, Math.min(now - last.at, STEP_MS)) : 0;
}

const shut = (o: OpenHeard): Heard[] => (o.seconds >= HEARD_MIN_S ? [{ song: o.song, channel: o.channel, seconds: Math.round(o.seconds), at: Math.round(o.at) }] : []);

/** One look at what sounds: the song still open afterwards, and the songs that just ended. */
export function step(open: OpenHeard | null, on: HeardNow | null, ms: number, now: number): { open: OpenHeard | null; done: Heard[] } {
  const quiet = open !== null && now - open.seen > QUIET_MS;
  if (!on) return open && quiet ? { open: null, done: shut(open) } : { open, done: [] };
  if (open && !quiet && sameHeard(open, on) && open.seconds < LONGEST_S) return { open: { ...open, seconds: open.seconds + ms / 1000, seen: now }, done: [] };
  return { open: { ...on, seconds: ms / 1000, at: now - ms, seen: now }, done: open ? shut(open) : [] };
}

/** Ends the open song for good (the page is closing). */
export const finish = (open: OpenHeard | null): Heard[] => (open ? shut(open) : []);

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const row = (v: unknown): Heard | null => {
  const h = v as Partial<Record<keyof Heard, unknown>> | null;
  const seconds = Math.round(Number(h?.seconds));
  const at = Math.round(Number(h?.at));
  return h && isId(h.song) && seconds >= HEARD_MIN_S && at > 0 ? { song: h.song, channel: typeof h.channel === "string" ? h.channel : "", seconds, at } : null;
};

/** The list waiting on this device, without anything that can't be right or is too old to send. Keeps the newest. */
export function readWaiting(raw: string | null, now: number): Heard[] {
  let list: unknown = null;
  try {
    list = JSON.parse(raw ?? "null");
  } catch {
    /* a half-written list is no list */
  }
  return (Array.isArray(list) ? list : []).flatMap((x) => row(x) ?? []).filter((h) => now - h.at < OLDEST_MS).slice(-WAIT_MOST);
}
export function readOpen(raw: string | null): OpenHeard | null {
  try {
    const o = JSON.parse(raw ?? "null") as OpenHeard | null;
    return o && isId(o.song) && typeof o.channel === "string" && [o.seconds, o.at, o.seen].every(Number.isFinite) ? o : null;
  } catch {
    return null;
  }
}

/** The phone's own log, in the same shape. */
export function fromPhone(log: unknown): Heard[] {
  return (Array.isArray(log) ? (log as Array<Record<string, unknown> | null>) : []).flatMap((x) => row({ song: x?.songId, channel: x?.channel ?? "", seconds: x?.seconds, at: x?.at }) ?? []);
}

/* ---------------- the summary ---------------- */

export interface HistorySong {
  song_id: string;
  title: string;
  handle: string | null;
  cover_url: string | null;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
  plays: number;
  minutes: number;
}
export interface HistoryMine {
  /** Null while the history is off. */
  on_since: string | null;
  /** There is something to delete, on or off. */
  kept: boolean;
  minutes: number;
  songs: number;
  days: number;
  top_songs: HistorySong[];
  top_channels: Array<{ id: string; name: string; minutes: number }>;
}

/** history_mine() as the page uses it, or null when the answer can't be read. */
export function readHistory(data: unknown): HistoryMine | null {
  const d = data as Partial<HistoryMine> | null;
  if (!d || typeof d !== "object" || !("on_since" in d)) return null;
  return { on_since: d.on_since ?? null, kept: d.kept === true, minutes: Number(d.minutes) || 0, songs: Number(d.songs) || 0, days: Number(d.days) || 0, top_songs: d.top_songs ?? [], top_channels: d.top_channels ?? [] };
}

/** 134 to "2 h 14 min". */
export function minutesText(min: number): string {
  const m = Math.max(0, Math.floor(min));
  if (m < 1) return "Under a minute";
  const h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
}
