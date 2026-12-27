/** Small helpers shared by the ideas 1-8 data layer (src/lib/features/*). */

interface Result<T> {
  data: T | null;
  error: unknown;
}

/** Throw the Supabase error, or return the data (null when there is none). */
export function check<T>(res: Result<T>): T | null {
  if (res.error) throw res.error;
  return res.data ?? null;
}

/** Throw the Supabase error, or return the rows (empty list when there are none). */
export function rows<T>(res: Result<T[]>): T[] {
  if (res.error) throw res.error;
  return res.data ?? [];
}

/** Throw the Supabase error, or return the one row; a missing row is an error. */
export function one<T>(res: Result<T>, what = "item"): T {
  if (res.error) throw res.error;
  if (res.data == null) throw new Error(`The ${what} was not found.`);
  return res.data;
}

/** Stable, deduplicated id list for cache keys and .in() filters. */
export function uniqueIds(ids: Array<string | null | undefined>): string[] {
  return [...new Set(ids.filter((x): x is string => Boolean(x)))].sort();
}

/** Same pattern as songs.suno_url: https://suno.com/song/<uuid>. */
export const SUNO_SONG_URL = /^https:\/\/(www\.)?suno\.com\/song\/[0-9a-fA-F-]{36}/;

/** The same words everywhere a Suno song link is asked for. Forms turn a short link into a full one first (sunoLink.ts). */
export const SUNO_SONG_LINK_HINT = "On Suno, open the song and choose Share, then Copy link. Short links work too.";
export const SUNO_SONG_LINK_ERROR = "That isn't a link to a song on Suno. Open the song there, choose Share, then Copy link.";
