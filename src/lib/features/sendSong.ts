/** Sending a song to a friend, and who may send songs or tag (migration 20261227210000_onus_send_songs_and_tags.sql). */
import { supabase } from "../supabase";
import type { ProfileMini, Song } from "../types";

export const MOST_PEOPLE = 10;
export const MOST_WORDS = 500;

export interface SongFriend extends ProfileMini {
  id: string;
  /** You follow each other. Someone who only wrote to you is on the list too. */
  friend: boolean;
  /** They got this song from you in the last day. */
  sent: boolean;
}

export const sendKeys = {
  friends: (uid: string, songId: string) => ["song-friends", uid, songId] as const,
  prefs: (uid: string) => ["social-prefs", uid] as const,
};

export async function songFriends(songId: string): Promise<SongFriend[]> {
  const { data, error } = await supabase.rpc("song_friends", { p_song: songId });
  if (error) throw error;
  return (data ?? []) as SongFriend[];
}

export interface SendResult {
  sent: string[];
  refused: Array<{ id: string; why: string }>;
}

export async function sendSong(songId: string, to: string[], note: string): Promise<SendResult> {
  const { data, error } = await supabase.rpc("send_song", { p_song: songId, p_to: to, p_note: note.trim() || null });
  if (error) throw error;
  return data as SendResult;
}

/** Songs by title, for the picker in a conversation. */
export async function findSongsByTitle(text: string): Promise<Song[]> {
  const { data, error } = await supabase
    .from("songs")
    .select("id,owner_id,title,cover_url,cover_checked_at,made_with,model_version,ai_level, owner:profiles!songs_owner_id_fkey(id,handle,display_name,avatar_url)")
    .ilike("title", `%${text.replace(/[\\%_]/g, "\\$&")}%`)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as unknown as Song[];
}

export interface SocialPrefs {
  songs_from: "friends" | "off";
  tags_from: "anyone" | "following" | "off";
  /** Your likes show in your followers' feeds. */
  likes_in_feed: boolean;
  /** Who may add you to groups and ask you into playlists. */
  together_from: "friends" | "off";
  /** People see when you read their messages, and you see when they read yours. */
  read_receipts: boolean;
}

export async function fetchSocialPrefs(uid: string): Promise<SocialPrefs> {
  const { data, error } = await supabase.from("social_prefs").select("songs_from,tags_from,likes_in_feed,together_from,read_receipts").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  return (data as SocialPrefs | null) ?? { songs_from: "friends", tags_from: "anyone", likes_in_feed: true, together_from: "friends", read_receipts: true };
}

export async function saveSocialPrefs(uid: string, prefs: SocialPrefs): Promise<void> {
  const { error } = await supabase.from("social_prefs").upsert({ user_id: uid, ...prefs, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw error;
}

/** "Ann", "Ann and Bob", "Ann, Bob and 3 more". */
export function nameList(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return names.length === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}
