// Pure helpers for the trending list: reading rpc rows, merging them with song rows, and wording.
// No React and no Supabase here, so they are easy to check on their own.

import type { Song } from "./types";

/** Where a trending list came from: the hot_songs score, the older likes-only ranking, or newest songs. */
export type TrendingSource = "hot" | "likes" | "new";

/** How many songs each chart shows. Home's are the first of Explore's: it is one chart. */
export const HOME_TOP = 20;
export const EXPLORE_TOP = 100;
/** What each signal is worth in hot_songs (migrations 20261226220000 and 20261230150000). A comment is 1 to 3, by its length and answers. */
export const TRENDING_WEIGHTS = { like: 1, dislike: -1, comment: 2, reaction: 0.5, heat: 10, playlist: 3, share: 1, follow: 2, play: 0.25, finish: 0.5, playsMax: 1.5 } as const;
/** Every signal loses half its weight after this many days. */
export const TRENDING_HALF_LIFE_DAYS = 3;
/** How far back trending looks. */
export const TRENDING_WINDOW_DAYS = 14;
/** Seconds of a song that count as hearing it out: nearly all of it, or three minutes of a long one. */
export const finishAt = (length: number): number | null => (Number.isFinite(length) && length > 0 ? Math.min(length * 0.9, 180) : null);

/** One ranked song with its signal counts. Counts are null when the source does not report them. */
export interface TrendingSong {
  song: Song;
  /** hot_songs score; null for the older ranking and for newest songs. */
  score: number | null;
  likes: number | null;
  dislikes: number | null;
  comments: number | null;
  heat: number | null;
  /** How many different people played it lately. Only ever a number. */
  listeners: number | null;
  /** Likes in the last few days (the older ranking). Kept for callers that used it. */
  recentLikes: number;
  /** Its place in yesterday's last chart, 0 when it was not in it, null when there is nothing to compare with. */
  was?: number | null;
  /** What brings it the most right now, and with how many people (hot_songs why and why_n). */
  why?: string | null;
  whyN?: number | null;
  /** 'split' and 'back' (see tagWords), the radio host whose pick it is this week, and the other artists on a collab. */
  tags?: string[];
  host?: string | null;
  crew?: string[];
}

export interface RankedRow {
  song_id: string;
  score: number | null;
  likes: number | null;
  dislikes: number | null;
  comments: number | null;
  heat: number | null;
  listeners: number | null;
  recentLikes: number;
  was?: number | null;
  why?: string | null;
  whyN?: number | null;
  /** 'split' and 'back' (see tagWords), the radio host whose pick it is this week, and the other artists on a collab. */
  tags?: string[];
  host?: string | null;
  crew?: string[];
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const words = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : []);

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
        listeners: num(row.play_count),
        recentLikes: num(row.like_count) ?? 0,
        was: num(row.was),
        why: typeof row.why === "string" ? row.why : null,
        whyN: num(row.why_n),
        tags: words(row.tags),
        host: typeof row.host === "string" && row.host ? row.host : null,
        crew: words(row.crew),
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
    return [{ song_id: row.song_id, score: null, likes: null, dislikes: null, comments: null, heat: null, listeners: null, recentLikes: num(row.recent_likes) ?? 0 }];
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
    out.push({ song, score: r.score, likes: r.likes, dislikes: r.dislikes, comments: r.comments, heat: r.heat, listeners: r.listeners, recentLikes: r.recentLikes, was: r.was ?? null, why: r.why ?? null, whyN: r.whyN ?? null, tags: r.tags ?? [], host: r.host ?? null, crew: r.crew ?? [] });
  }
  return out;
}

/** Which of these songs is a radio host's pick this week: song id to the host's name. */
export function readHosts(data: unknown): Map<string, string> {
  return new Map((Array.isArray(data) ? data : []).flatMap((r: { song_id?: unknown; host?: unknown } | null) => (typeof r?.song_id === "string" && typeof r.host === "string" && r.host ? [[r.song_id, r.host] as [string, string]] : [])));
}
/** Puts the host's name on the songs that are a pick, for lists that only hold songs. */
export const withHosts = (songs: Song[], hosts: Map<string, string>): Song[] => songs.map((s) => (hosts.has(s.id) ? { ...s, host_pick: hosts.get(s.id) } : s));

/** The songs with these ids, in this order, without the ones already in `taken` or gone. */
export function pickSongs(ids: string[], songs: Song[], taken: TrendingSong[]): Song[] {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const seen = new Set(taken.map((t) => t.song.id));
  return ids.flatMap((id) => {
    const song = byId.get(id);
    if (!song || seen.has(id)) return [];
    seen.add(id);
    return [song];
  });
}

/** Song ids out of rpc chart_next. */
export const readIds = (data: unknown): string[] => (Array.isArray(data) ? data.flatMap((r) => (typeof (r as { song_id?: unknown })?.song_id === "string" ? [(r as { song_id: string }).song_id] : [])) : []);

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
export function signalsLabel(item: Pick<TrendingSong, "likes" | "comments" | "heat" | "dislikes"> & { listeners?: number | null }): string {
  const parts: string[] = [];
  if (item.heat !== null && item.heat > 0) parts.push(plural(item.heat, "heat", "heat"));
  if (item.listeners) parts.push(plural(item.listeners, "person listened", "people listened"));
  if (item.likes !== null) parts.push(plural(item.likes, "like", "likes"));
  if (item.comments !== null) parts.push(plural(item.comments, "comment", "comments"));
  if (item.dislikes !== null && item.dislikes > 0) parts.push(plural(item.dislikes, "dislike", "dislikes"));
  return parts.join(", ");
}

export interface Move {
  way: "up" | "down" | "same" | "new";
  by: number;
  /** For screen readers and the tip on the arrow. */
  label: string;
}
/** How far a song moved since yesterday's chart. Null when no chart was kept yesterday. */
export function moveOf(rank: number, was: number | null | undefined): Move | null {
  if (was === null || was === undefined) return null;
  if (was <= 0) return { way: "new", by: 0, label: "New on the chart since yesterday" };
  const by = Math.abs(was - rank);
  if (!by) return { way: "same", by, label: "Same place as yesterday" };
  return { way: rank < was ? "up" : "down", by, label: `${rank < was ? "Up" : "Down"} ${plural(by, "place", "places")} since yesterday` };
}

/** Why a song is on the chart, in one line, from the thing that brings it the most. Empty when there is nothing to say. */
export function whyWords(item: Pick<TrendingSong, "why" | "whyN">): string {
  const n = item.whyN ?? 0;
  if (!item.why || n < 1) return "";
  const people = plural(n, "person", "people");
  switch (item.why) {
    case "finish":
      return `${people} finished it lately`;
    case "back":
      return `${people} came back to it`;
    case "like":
      return `${people} liked it`;
    case "comment":
      return `${people} ${n === 1 ? "is" : "are"} talking about it`;
    case "reaction":
      return `${people} reacted to it`;
    case "heat":
      return `${people} gave it heat`;
    case "playlist":
      return `${people} put it in a playlist`;
    case "share":
      return `${people} came from a shared link`;
    case "follow":
      return `${people} followed the artist after it`;
    case "again":
      return n >= 12 ? `Found again after ${n >= 24 ? `${Math.floor(n / 12)} years` : "a year"}` : `Found again after ${n} months`;
    default:
      return "";
  }
}

export interface TrendTag {
  key: string;
  label: string;
  title: string;
}
/** The tags on a song, in words. A tag this version does not know is left out. */
export function tagWords(tags: string[] | null | undefined, host?: string | null): TrendTag[] {
  const out: TrendTag[] = [];
  if (host) out.push({ key: "host", label: `${host}${/s$/i.test(host) ? "'" : "'s"} pick`, title: `${host} hosts on ONUS Radio and lifts one song a week` });
  if (tags?.includes("back")) out.push({ key: "back", label: "Back on the rise", title: "An older song people are finding again" });
  if (tags?.includes("split")) out.push({ key: "split", label: "Split the room", title: "Many likes and many dislikes" });
  return out;
}

/** What brings a song its points, for the artist's own page. */
const PART: Record<string, string> = {
  like: "Likes",
  comment: "Comments",
  reaction: "Emoji reactions",
  heat: "Heat",
  playlist: "Added to playlists",
  play: "Listening",
  share: "Shared links",
  follow: "New followers from it",
  deep: "People who went on to another song of yours",
  host: "A host's pick",
  new: "A fresh start",
  dislike: "Dislikes",
};
const LIFT: Record<string, string> = { small: "a lift for smaller artists", growing: "a lift for growing faster than usual", tired: "a little less after weeks at number 1" };
export interface MyChartSong {
  id: string;
  title: string;
  cover_url: string | null;
  rank: number | null;
  was: number;
  best: number | null;
  days_on: number;
  /** Has points, and needs more different people before it can chart. */
  waits: boolean;
  by_day: Array<{ d: string; rank: number }>;
  parts: Array<{ k: string; share: number }>;
  lifts: string[];
  tags: string[];
  host: string | null;
  crew: string[];
}
export const partWord = (k: string): string => PART[k] ?? "";
export function liftLine(lifts: string[]): string {
  const known = lifts.flatMap((l) => (LIFT[l] ? [LIFT[l]!] : []));
  return known.length ? `Also counted: ${known.join(", ")}.` : "";
}
/** One plain line on where a song stands. */
export function standLine(s: Pick<MyChartSong, "rank" | "was" | "waits" | "best" | "days_on">, need: number): string {
  if (s.rank === null) return s.waits ? `Not on the chart yet. It takes ${need} different people.` : "Not on the chart right now.";
  const move = s.was <= 0 ? "New since yesterday" : s.was === s.rank ? "Same place as yesterday" : `${s.rank < s.was ? "Up" : "Down"} from ${s.was} yesterday`;
  return `${move}. Best place ${s.best ?? s.rank}${s.days_on > 1 ? `, on the chart ${s.days_on} days` : ""}.`;
}

/** Score shown to people: whole numbers once it is 10 or more, one decimal below that. */
export function formatScore(score: number | null): string {
  if (score === null) return "";
  return score >= 10 ? String(Math.round(score)) : (Math.round(score * 10) / 10).toString();
}

/** The chart's name on a list. A play from a list with this name counts as the chart's. */
export const CHART = "Trending";
/** The name of a list that shows another chart, like "Trending: Rising now". */
export const chartFrom = (title: string): string => `${CHART}: ${title}`;
export const isChartFrom = (from: string | null | undefined): boolean => from === CHART || Boolean(from?.startsWith(`${CHART}: `));
/** The words over the songs that follow the ranked ones. */
export const NEXT_TITLE = "Give these a listen";
export const NEXT_LINE = "New songs and ones hardly anyone has heard yet, however old they are. The list changes every day.";

/** The plain-words explanation used in the "How trending works" panel. One sentence each. */
export const HOW_TRENDING_WORKS: string[] = [
  "Likes, comments, emoji reactions and playlists push a song up, and so does listening, most of all to the end. Dislikes pull it down.",
  "It also helps when a shared link brings someone in, when a song wins its artist a follower, and when people like it while it's on the radio.",
  `Everyone gets one heat to give. It is worth ${TRENDING_WEIGHTS.heat} likes, and you can move it to another song once a day.`,
  "A thoughtful comment beats a single word. Hearing a second song by the same artist lifts the first one.",
  "Many listeners count for more than one person playing a song over and over, and nobody can push up their own song.",
  "A like counts a bit more from someone who loves that kind of music or finds songs early, and less from someone who likes everything.",
  `Only what happens now counts. Everything fades to half its weight after about ${TRENDING_HALF_LIFE_DAYS} days, so a song that sat quiet for a year has the same chance as one from today.`,
  "Smaller artists get a lift, and so does a song that is growing faster than usual. A song people love for weeks fades slower, and weeks at number 1 slowly make room for others.",
  "Each radio host lifts one song a week that few people have heard. It says whose pick it is.",
  "An artist can have 2 songs in the top 20 and 10 in the top 100: their most popular ones. More only fit while there aren't enough artists to fill the chart. A collab counts for everyone on it.",
  "The arrows compare with yesterday's last chart, and the line under a song says what brings it the most right now.",
  "The other charts use the same votes. Rising looks at the last 24 hours, and the monthly and all time charts never fade.",
  "Listening counts when you are signed in. Nobody can see who played what.",
];
