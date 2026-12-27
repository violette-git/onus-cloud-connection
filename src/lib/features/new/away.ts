/**
 * While you were away, the pure part: how long someone has been gone from a station, and the songs that aired since.
 * No imports, so the node test (away.test.mjs) loads this file directly. src/lib/radioVisits.ts keeps the times.
 */

/** Gone this long counts as away. */
export const AWAY_MS = 3 * 3_600_000;
/** Fewer songs than this is nothing to catch up on. */
export const AWAY_SONGS = 3;
export const AWAY_SHOWN = 6;

/** When this device last had a station on, or its page open. */
export const lastKey = (channel: string): string => `onus:radio:last:${channel}`;
/** The time this visit is catching up from, until the listener says Not now. */
export const awayKey = (channel: string): string => `onus:radio:away:${channel}`;

/** A saved time, or null when there is none, or when it lies in the future (a clock that was set back). */
export function readTime(raw: string | null, now: number): number | null {
  const at = raw === null || raw === "" ? NaN : Number(raw);
  return Number.isFinite(at) && at > 0 && at <= now ? at : null;
}

/** Never here before is not away. */
export const wasAway = (last: number | null, now: number): last is number => last !== null && now - last >= AWAY_MS;

export interface MissedSong {
  id: string;
  title: string;
  handle: string | null;
  cover_url: string | null;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
  /** When it aired last. */
  at: string;
}
export interface Missed {
  /** How many songs aired in all. */
  aired: number;
  songs: MissedSong[];
}

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/** radio_missed() as the page uses it. Null when the answer can't be read, or is too little to show. */
export function readMissed(data: unknown): Missed | null {
  const d = data as { aired?: unknown; songs?: unknown } | null;
  if (!d || !Array.isArray(d.songs)) return null;
  const songs = (d.songs as Array<Record<string, unknown> | null>).flatMap((s) => {
    const id = text(s?.song_id);
    const at = text(s?.at);
    if (!s || !id || !at) return [];
    return [{ id, title: text(s.title) ?? "Untitled", handle: text(s.handle), cover_url: text(s.cover_url), made_with: text(s.made_with), model_version: text(s.model_version), ai_level: text(s.ai_level), at }];
  });
  const aired = Math.max(Number(d.aired) || 0, songs.length);
  return songs.length >= AWAY_SONGS ? { aired, songs: songs.slice(0, AWAY_SHOWN) } : null;
}

/** "Aired 2 h ago". Radio is never on a day ahead, so a clock that is off reads as just now. */
export function airedAgo(at: string, now: number): string {
  const min = Math.max(0, Math.floor((now - Date.parse(at)) / 60_000));
  if (!Number.isFinite(min) || min < 1) return "Aired just now";
  if (min < 60) return `Aired ${min} min ago`;
  const h = Math.floor(min / 60);
  return h < 24 ? `Aired ${h} h ago` : h < 48 ? "Aired yesterday" : `Aired ${Math.floor(h / 24)} days ago`;
}

/** "23 songs played on ONUS Beats. Here are 6 to catch up on." */
export function missedLine(m: Missed, station: string): string {
  return m.aired > m.songs.length ? `${m.aired} songs played on ${station}. Here are ${m.songs.length} to catch up on.` : `${m.songs.length} songs played on ${station}.`;
}
