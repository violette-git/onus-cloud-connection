/** The home feed and reposts (migration 20261227220000_onus_feed_and_reposts.sql). */
import { supabase } from "../supabase";
import type { Playlist, Post, PostStats, ProfileMini, Song, SongStats } from "../types";

export interface FeedSong {
  song: Song;
  stats: SongStats | null;
  liked: boolean;
}

interface Entry {
  key: string;
  at: string;
  /** Songs, likes and playlists: how many in all. The entry carries the first three. */
  n: number;
  actor: ProfileMini;
}
interface FeedPost {
  post: Post;
  song: FeedSong | null;
  stats: PostStats | null;
  liked: boolean;
}
export type FeedItem = Entry &
  (
    | ({ kind: "post" } & FeedPost)
    | ({ kind: "repost" } & FeedPost)
    | { kind: "songs"; songs: FeedSong[] }
    | { kind: "likes"; songs: FeedSong[] }
    | { kind: "playlist"; playlist: Pick<Playlist, "id" | "title" | "description" | "kind" | "owner_id" | "cover_song_id">; songs: FeedSong[] }
  );

export interface FeedPage {
  items: FeedItem[];
  next: string | null;
}

export async function fetchFeed(before: string | null, limit = 20): Promise<FeedPage> {
  const { data, error } = await supabase.rpc("home_feed_items", { p_before: before, p_limit: limit });
  if (error) throw error;
  const page = data as FeedPage;
  // A post reads the same here as on its own page: with its author and its song inside.
  for (const i of page.items) if (i.kind === "post" || i.kind === "repost") i.post = { ...i.post, author: i.actor, song: i.song?.song ?? null };
  return page;
}

export interface RepostLook {
  count: number;
  mine: { id: string; body: string; created_at: string } | null;
}
export const REPOST_WORDS = 500;
export const repostKey = (songId: string) => ["repost", songId] as const;

export async function repostLook(songId: string): Promise<RepostLook> {
  const { data, error } = await supabase.rpc("repost_look", { p_song: songId });
  if (error) throw error;
  return data as RepostLook;
}

export async function repost(uid: string, songId: string, words: string): Promise<void> {
  const { error } = await supabase.from("posts").insert({ author_id: uid, song_id: songId, body: words.trim(), is_repost: true });
  if (error) throw error;
}

export async function changeRepost(id: string, words: string): Promise<void> {
  const { error } = await supabase.from("posts").update({ body: words.trim(), edited_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function takeRepostBack(id: string): Promise<void> {
  const { error } = await supabase.from("posts").delete().eq("id", id);
  if (error) throw error;
}
