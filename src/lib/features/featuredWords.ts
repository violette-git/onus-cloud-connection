/**
 * ONUS Featured, the pure part: reading featured_mine() and saying it in words.
 * No runtime imports, so the node test (featuredWords.test.mjs) loads this file directly.
 */

/** The radio channel artists fill themselves, one song each per calendar month (radio_channels row, pool 'featured'). */
export const FEATURED_CHANNEL_ID = "featured";

export interface FeaturedSong {
  song_id: string;
  title: string;
  cover_url: string | null;
}

export interface FeaturedOnStation extends FeaturedSong {
  /** First day of the month it was added in, "2026-12-01". */
  month: string;
  /** False while its file is off the radio or the song is hidden. */
  playing: boolean;
}

/** Where the signed-in artist stands. Months are the station's (Central Time), as the database counts them. */
export interface FeaturedMine {
  month: string;
  next_month: string;
  /** This month's add is spent, even if that song was taken off or deleted since. */
  used: boolean;
  this_month: { song_id: string | null; title: string | null; on: boolean } | null;
  on_station: FeaturedOnStation[];
  can_add: FeaturedSong[];
}

const DAY = /^(\d{4})-(\d{2})-01$/;
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj).filter((x): x is Record<string, unknown> => x !== null && str(x.song_id) !== null) : []);
const song = (x: Record<string, unknown>): FeaturedSong => ({ song_id: str(x.song_id)!, title: str(x.title) ?? "Untitled", cover_url: str(x.cover_url) });

/** Reads featured_mine() (featured_add and featured_remove answer the same). Null when it is not that shape. */
export function parseFeaturedMine(raw: unknown): FeaturedMine | null {
  const r = obj(raw);
  if (!r) return null;
  const month = str(r.month);
  const next = str(r.next_month);
  if (!month || !next || !DAY.test(month) || !DAY.test(next)) return null;
  const t = obj(r.this_month);
  return {
    month,
    next_month: next,
    used: r.used === true,
    this_month: t ? { song_id: str(t.song_id), title: str(t.title), on: t.on === true } : null,
    on_station: list(r.on_station).map((x) => ({ ...song(x), month: str(x.month) ?? month, playing: x.playing === true })),
    can_add: list(r.can_add).map(song),
  };
}

/** "December" from "2026-12-01". The date is a name for the month, so no time zone may move it. */
export function monthName(day: string, style: "long" | "short" = "long"): string {
  const m = DAY.exec(day);
  if (!m) return "this month";
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15)).toLocaleString("en-US", { month: style, timeZone: "UTC" });
}

/** "January 1" from "2027-01-01". */
export const opensOn = (day: string): string => `${monthName(day)} 1`;

/** The one line under the month: what this month's add is doing. */
export function monthLine(m: FeaturedMine): string {
  const month = monthName(m.month);
  if (!m.used) return `Your ${month} song is open.`;
  const t = m.this_month;
  if (t?.title && t.on) return `"${t.title}" is your ${month} song.`;
  if (t?.title) return `You took "${t.title}" off, and it still counts as your ${month} song.`;
  return `Your ${month} song was deleted, and it still counts.`;
}
