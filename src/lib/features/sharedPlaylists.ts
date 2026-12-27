/** Playlists friends build together (migration 20261227230000_onus_shared_playlists.sql). */
import { supabase } from "../supabase";
import type { MyPlaylist, ProfileMini } from "../types";

/** Someone who follows you and you follow back, and where they stand with the playlist or group. */
export interface Friend extends ProfileMini {
  id: string;
  state: "asked" | "in" | "no" | "left" | null;
}

export interface AskResult {
  done: string[];
  refused: Array<{ id: string; why: string }>;
}

export const playlistFriendsKey = (id: string) => ["playlist-friends", id] as const;

export async function myPlaylists(): Promise<MyPlaylist[]> {
  const { data, error } = await supabase.rpc("my_playlists");
  if (error) throw error;
  return (data ?? []) as MyPlaylist[];
}

export async function playlistFriends(id: string): Promise<Friend[]> {
  const { data, error } = await supabase.rpc("playlist_friends", { p_playlist: id });
  if (error) throw error;
  return (data ?? []) as Friend[];
}

export async function playlistAsk(id: string, who: string[]): Promise<AskResult> {
  const { data, error } = await supabase.rpc("playlist_ask", { p_playlist: id, p_who: who });
  if (error) throw error;
  const r = data as { asked: string[]; refused: AskResult["refused"] };
  return { done: r.asked, refused: r.refused };
}

export async function playlistAnswer(id: string, yes: boolean): Promise<void> {
  const { error } = await supabase.rpc("playlist_answer", { p_playlist: id, p_yes: yes });
  if (error) throw error;
}

/** Without `who` you leave. With it, you take that person off your playlist or take the invite back. */
export async function playlistLeave(id: string, who: string | null = null): Promise<void> {
  const { error } = await supabase.rpc("playlist_leave", { p_playlist: id, p_who: who });
  if (error) throw error;
}
