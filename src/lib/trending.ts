// Pure helpers for the trending list: reading rpc rows, merging them with song rows, and wording.
// No React and no Supabase here, so they are easy to check on their own.

import type { Song } from "./types";

/** Where a trending list came from: the hot_songs score, the older likes-only ranking, or newest songs. */
export type TrendingSource = "hot" | "likes" | "new";

/** What each signal is worth in hot_songs (same numbers as the migration). */
export const TRENDING_WEIGHTS = { like: 1, dislike: -1, comment: 2, reaction: 0.5, heat: 25 } as const;
/** Every signal loses half its weight after this many days. */
export const TRENDING_HALF_LIFE_DAYS = 3;
/** How far back hot_songs looks by default. */
export const TRENDING_WINDOW_DAYS = 14;

/** One ranked song with its signal counts. Counts are null when the source does not report them. */
export interface TrendingSong {
  song: Song;
  /** hot_songs score; null for the older ranking and for newest songs. */
  score: number | null;
  likes: number | null;
  dislikes: number | null;
  comments: number | null;
  heat: number | null;
  /** Likes in the last few days (the older ranking). Kept for callers that used it. */
  recentLikes: number;
}

export interface RankedRow {
  song_id: string;
  score: number | null;
  likes: number | null;
  dislikes: number | null;
  comments: number | null;
  heat: number | null;
  recentLikes: number;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Rows from rpc hot_songs (numeric comes back as a string from PostgREST, so everything is coerced). */
export function readHotRows(data: unknown): RankedRow[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((r) => {
    const row = r as Record<string, unknown>;
    if (typeof row.song_id !== "string" || !row.song_id) return [];
    return [
      {
        song_id: row.song_id,
        score: num(row.score),
        likes: num(row.like_count) ?? 0,
        dislikes: num(row.dislike_count) ?? 0,
        comments: num(row.comment_count) ?? 0,
        heat: num(row.heat_count) ?? 0,
        recentLikes: num(row.like_count) ?? 0,
      },
    ];
  });
}

/** Rows from the older rpc trending_songs (song_id, recent_likes). */
export function readLikesRows(data: unknown): RankedRow[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((r) => {
    const row = r as Record<string, unknown>;
    if (typeof row.song_id !== "string" || !row.song_id) return [];
    return [{ song_id: row.song_id, score: null, likes: null, dislikes: null, comments: null, heat: null, recentLikes: num(row.recent_likes) ?? 0 }];
  });
}

/** Keep the rpc's order, drop ranks whose song is gone or hidden, and drop repeats. */
export function mergeRanked(rows: RankedRow[], songs: Song[]): TrendingSong[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const out: TrendingSong[] = [];
  for (const r of rows) {
    const song = byId.get(r.song_id);
    if (!song || seen.has(song.id)) continue;
    seen.add(song.id);
    out.push({ song, score: r.score, likes: r.likes, dislikes: r.dislikes, comments: r.comments, heat: r.heat, recentLikes: r.recentLikes });
  }
  return out;
}

/** Newest songs shaped as trending items, for when nothing is trending yet. */
export function asNewest(songs: Song[]): TrendingSong[] {
  return songs.map((song) => ({ song, score: null, likes: null, dislikes: null, comments: null, heat: null, recentLikes: 0 }));
}

/** The error PostgREST gives when an rpc does not exist yet (or its arguments do not match). */
export function isMissingRpc(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  if (err.code === "PGRST202" || err.code === "42883" || err.code === "404") return true;
  return /could not find the function|does not exist|not found/i.test(err.message ?? "");
}

/**
 * How full each row's heat meter is, 0 to 1, against the top score in the list.
 * Rows without a score get 0, so the meter only shows for the hot_songs ranking.
 */
export function meterFill(score: number | null, top: number | null): number {
  if (score === null || top === null || top <= 0 || score <= 0) return 0;
  return Math.max(0.04, Math.min(1, score / top));
}

/** The largest score in a list, or null when no row has one. */
export function topScore(items: Array<Pick<TrendingSong, "score">>): number | null {
  let top: number | null = null;
  for (const i of items) if (i.score !== null && (top === null || i.score > top)) top = i.score;
  return top;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A short spoken line for a row's signals, for screen readers ("2 heat, 5 likes, 1 comment"). */
export function signalsLabel(item: Pick<TrendingSong, "likes" | "comments" | "heat" | "dislikes">): string {
  const parts: string[] = [];
  if (item.heat !== null && item.heat > 0) parts.push(plural(item.heat, "heat", "heat"));
  if (item.likes !== null) parts.push(plural(item.likes, "like", "likes"));
  if (item.comments !== null) parts.push(plural(item.comments, "comment", "comments"));
  if (item.dislikes !== null && item.dislikes > 0) parts.push(plural(item.dislikes, "dislike", "dislikes"));
  return parts.join(", ");
}

/** Score shown to people: whole numbers once it is 10 or more, one decimal below that. */
export function formatScore(score: number | null): string {
  if (score === null) return "";
  return score >= 10 ? String(Math.round(score)) : (Math.round(score * 10) / 10).toString();
}

/** The plain-words explanation used in the "How trending works" panel. One sentence each. */
export const HOW_TRENDING_WORKS: string[] = [
  "Likes and comments push a song up, and emoji reactions give it a small nudge. Dislikes pull it down.",
  `Everyone gets one heat to give. It is a big boost, worth ${TRENDING_WEIGHTS.heat} likes, and you can move it to another song once a day.`,
  `Newer activity counts more. Each like, comment or heat fades to half its weight after about ${TRENDING_HALF_LIFE_DAYS} days.`,
  "Your own votes on your own song do not count.",
  "Votes from brand-new accounts count half for their first day.",
  "Each person's comments on a song count once, so a long thread cannot game it.",
];
