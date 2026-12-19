/**
 * Reads for song conversations: the comment thread with votes and reactions, and a song's
 * likes, dislikes, reactions and heat. Every new table is optional: when one is not in the
 * database yet, its controls switch off instead of breaking the page.
 */
import { useEffect, useRef } from "react";
import { supabase } from "../../lib/supabase";
import { COMMENT_SELECT } from "../../lib/selects";
import type { Comment, CommentScore, CommentVote, HeatVote, Reaction, ReactionCount, SongConversationStats } from "../../lib/types";
import { isMissingFeature, isReactionEmoji, type ReactionEmoji, type Score } from "../../lib/conversation";

export const convoKeys = {
  /** Every conversation query (thread and song) for one song. */
  all: (songId: string) => ["convo", songId] as const,
  thread: (songId: string, userId: string | null | undefined) => ["convo", songId, "thread", userId ?? "anon"] as const,
  song: (songId: string, userId: string | null | undefined) => ["convo", songId, "song", userId ?? "anon"] as const,
};

/** Poll as a fallback for realtime, so the room stays fresh even without a socket. */
export const CONVO_POLL_MS = 5000;

type Result = { data: unknown; error: unknown };

/** Run an .in() read in chunks so a long thread never makes a URL too long. */
async function inChunks<T>(ids: string[], run: (chunk: string[]) => PromiseLike<Result>, size = 100): Promise<{ rows: T[]; error: unknown }> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) chunks.push(ids.slice(i, i + size));
  const results = await Promise.all(chunks.map((c) => run(c)));
  const error = results.find((r) => r.error)?.error ?? null;
  return { rows: results.flatMap((r) => (Array.isArray(r.data) ? (r.data as T[]) : [])), error };
}

/** null when the feature is missing (switch it off); throws on any other error. */
function okOrMissing(error: unknown): boolean {
  if (!error) return true;
  if (isMissingFeature(error)) return false;
  throw error;
}

export type ReactionMap = Map<string, Map<ReactionEmoji, number>>;

export interface ThreadData {
  comments: Comment[];
  scores: Map<string, Score>;
  /** My vote on each comment: 1 or -1 (missing means none). */
  myVotes: Map<string, number>;
  /** comment id -> emoji -> count */
  reactions: ReactionMap;
  /** `${commentId}:${emoji}` for my own reactions */
  myReactions: Set<string>;
  votesOn: boolean;
  reactionsOn: boolean;
}

export const reactionKey = (targetId: string, emoji: string) => `${targetId}:${emoji}`;

export async function fetchThread(songId: string, userId: string | null | undefined): Promise<ThreadData> {
  const { data, error } = await supabase.from("comments").select(COMMENT_SELECT).eq("song_id", songId).order("created_at", { ascending: true }).limit(1000);
  if (error) throw error;
  const comments = (data ?? []) as Comment[];
  const ids = comments.map((c) => c.id);
  const out: ThreadData = { comments, scores: new Map(), myVotes: new Map(), reactions: new Map(), myReactions: new Set(), votesOn: true, reactionsOn: true };
  if (ids.length === 0) return out;

  const [scores, counts, mineV, mineR] = await Promise.all([
    inChunks<CommentScore>(ids, (c) => supabase.from("comment_scores").select("comment_id,ups,downs").in("comment_id", c)),
    inChunks<Pick<ReactionCount, "target_id" | "emoji" | "n">>(ids, (c) => supabase.from("reaction_counts").select("target_id,emoji,n").eq("target_type", "comment").in("target_id", c)),
    userId
      ? inChunks<Pick<CommentVote, "comment_id" | "value">>(ids, (c) => supabase.from("comment_votes").select("comment_id,value").eq("user_id", userId).in("comment_id", c))
      : Promise.resolve({ rows: [] as Array<Pick<CommentVote, "comment_id" | "value">>, error: null as unknown }),
    userId
      ? inChunks<Pick<Reaction, "target_id" | "emoji">>(ids, (c) => supabase.from("reactions").select("target_id,emoji").eq("user_id", userId).eq("target_type", "comment").in("target_id", c))
      : Promise.resolve({ rows: [] as Array<Pick<Reaction, "target_id" | "emoji">>, error: null as unknown }),
  ]);

  out.votesOn = okOrMissing(scores.error) && okOrMissing(mineV.error);
  out.reactionsOn = okOrMissing(counts.error) && okOrMissing(mineR.error);
  if (out.votesOn) {
    for (const s of scores.rows) out.scores.set(s.comment_id, { ups: Number(s.ups) || 0, downs: Number(s.downs) || 0 });
    for (const v of mineV.rows) if (v.value === 1 || v.value === -1) out.myVotes.set(v.comment_id, v.value);
  }
  if (out.reactionsOn) {
    for (const r of counts.rows) {
      if (!isReactionEmoji(r.emoji)) continue;
      const m = out.reactions.get(r.target_id) ?? new Map<ReactionEmoji, number>();
      m.set(r.emoji, Number(r.n) || 0);
      out.reactions.set(r.target_id, m);
    }
    for (const r of mineR.rows) out.myReactions.add(reactionKey(r.target_id, r.emoji));
  }
  return out;
}

export interface SongMeta {
  stats: SongConversationStats;
  /** False when only the older song_stats view is there: then dislikes, heat and reactions stay hidden. */
  full: boolean;
  myVote: -1 | 0 | 1;
  heatOn: boolean;
  myHeat: HeatVote | null;
  /** Title of the song that holds my heat, when it is another song. */
  myHeatTitle: string | null;
  reactionsOn: boolean;
  reactions: Map<ReactionEmoji, number>;
  myReactions: Set<ReactionEmoji>;
}

export async function fetchSongMeta(songId: string, userId: string | null | undefined): Promise<SongMeta> {
  const empty: SongConversationStats = { song_id: songId, like_count: 0, dislike_count: 0, comment_count: 0, reaction_count: 0, heat_count: 0 };
  const meta: SongMeta = { stats: empty, full: true, myVote: 0, heatOn: true, myHeat: null, myHeatTitle: null, reactionsOn: true, reactions: new Map(), myReactions: new Set() };

  const st = await supabase.from("song_conversation_stats").select("*").eq("song_id", songId).maybeSingle();
  if (okOrMissing(st.error)) {
    if (st.data) meta.stats = { ...empty, ...(st.data as SongConversationStats) };
  } else {
    // Older database: likes and comment counts only.
    meta.full = false;
    meta.heatOn = false;
    meta.reactionsOn = false;
    const old = await supabase.from("song_stats").select("*").eq("song_id", songId).maybeSingle();
    if (old.error) throw old.error;
    if (old.data) meta.stats = { ...empty, ...(old.data as Partial<SongConversationStats>) };
  }

  const tasks: Array<Promise<void>> = [];
  if (userId) {
    tasks.push(
      (async () => {
        const like = await supabase.from("song_likes").select("song_id").eq("song_id", songId).eq("user_id", userId).limit(1);
        if (like.error) throw like.error;
        if ((like.data ?? []).length) {
          meta.myVote = 1;
          return;
        }
        if (!meta.full) return;
        const dis = await supabase.from("song_dislikes").select("song_id").eq("song_id", songId).eq("user_id", userId).limit(1);
        if (okOrMissing(dis.error) && (dis.data ?? []).length) meta.myVote = -1;
      })(),
    );
  }
  if (meta.heatOn && userId) {
    tasks.push(
      (async () => {
        const h = await supabase.from("heat_votes").select("user_id,song_id,given_at").eq("user_id", userId).maybeSingle();
        if (!okOrMissing(h.error)) {
          meta.heatOn = false;
          return;
        }
        meta.myHeat = (h.data as HeatVote | null) ?? null;
        if (meta.myHeat && meta.myHeat.song_id !== songId) {
          const s = await supabase.from("songs").select("id,title").eq("id", meta.myHeat.song_id).maybeSingle();
          meta.myHeatTitle = (s.data as { title?: string } | null)?.title ?? null;
        }
      })(),
    );
  }
  if (meta.reactionsOn) {
    tasks.push(
      (async () => {
        const [counts, mine] = await Promise.all([
          supabase.from("reaction_counts").select("emoji,n").eq("target_type", "song").eq("target_id", songId),
          userId ? supabase.from("reactions").select("emoji").eq("target_type", "song").eq("target_id", songId).eq("user_id", userId) : Promise.resolve({ data: [], error: null }),
        ]);
        if (!okOrMissing(counts.error) || !okOrMissing(mine.error)) {
          meta.reactionsOn = false;
          return;
        }
        for (const r of (counts.data ?? []) as Array<{ emoji: string; n: number }>) if (isReactionEmoji(r.emoji)) meta.reactions.set(r.emoji, Number(r.n) || 0);
        for (const r of (mine.data ?? []) as Array<{ emoji: string }>) if (isReactionEmoji(r.emoji)) meta.myReactions.add(r.emoji);
      })(),
    );
  }
  await Promise.all(tasks);
  return meta;
}

/* ---------------- live updates ---------------- */

export type LiveTable = "comments" | "comment_votes" | "reactions" | "song_likes" | "song_dislikes" | "heat_votes";
export interface LiveSub {
  table: LiveTable;
  /** A PostgREST-style filter like "song_id=eq.<id>". Realtime allows one column. */
  filter?: string;
  /** Skip events that are not about this song (for tables with no song column). */
  relevant?: (row: Record<string, unknown>) => boolean;
}

let channelSeq = 0;

/** True when the row fits a "column=eq.value" filter, or the row doesn't carry that column (a delete may not). */
export function matchesFilter(filter: string | undefined, row: Record<string, unknown>): boolean {
  if (!filter) return true;
  const m = /^([a-z_]+)=eq\.(.+)$/.exec(filter);
  if (!m) return true;
  const col = m[1] ?? "";
  const val = m[2] ?? "";
  if (!(col in row) || row[col] == null) return true;
  return String(row[col]) === val;
}

/**
 * Listen for database changes and call onChange (debounced). Quietly does nothing if realtime
 * is not available; the 5 s poll on each query covers that.
 */
export function useConversationLive(key: string | null, subs: LiveSub[], onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;
  const subsRef = useRef(subs);
  subsRef.current = subs;
  const sig = subs.map((s) => `${s.table}:${s.filter ?? ""}`).join("|");

  useEffect(() => {
    if (!key || typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        cb.current();
      }, 350);
    };
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase.channel(`convo-${key}-${++channelSeq}`);
      subsRef.current.forEach((s, i) => {
        const handler = (payload: { eventType?: string; new?: Record<string, unknown>; old?: Record<string, unknown> }) => {
          const sub = subsRef.current[i];
          const row = payload.new && Object.keys(payload.new).length ? payload.new : (payload.old ?? {});
          if (sub && !matchesFilter(sub.filter, row)) return;
          if (sub?.relevant && Object.keys(row).length && !sub.relevant(row)) return;
          schedule();
        };
        // Realtime cannot filter DELETE events, so inserts and updates are filtered on the server
        // and deletes (an unlike, a removed reaction, a deleted comment) are checked here.
        if (s.filter) {
          channel!.on("postgres_changes" as never, { event: "INSERT", schema: "public", table: s.table, filter: s.filter } as never, handler as never);
          channel!.on("postgres_changes" as never, { event: "UPDATE", schema: "public", table: s.table, filter: s.filter } as never, handler as never);
          channel!.on("postgres_changes" as never, { event: "DELETE", schema: "public", table: s.table } as never, handler as never);
        } else {
          channel!.on("postgres_changes" as never, { event: "*", schema: "public", table: s.table } as never, handler as never);
        }
      });
      channel.subscribe();
    } catch {
      channel = null;
    }
    return () => {
      if (timer) clearTimeout(timer);
      if (channel) void supabase.removeChannel(channel).catch(() => undefined);
    };
  }, [key, sig]);
}
