/**
 * Song lyrics (public.song_lyrics, migration 20261219180000_onus_song_lyrics.sql).
 * Sharing is on by default on song posts (songs.share_lyrics), and always on for radio songs.
 * Artists type or paste their lyrics and style themselves: ONUS doesn't read them from Suno (since Dec 21 2026).
 * The ONUS Radio hosts may read lyrics only when the owner opts in (songs.hosts_may_use_lyrics).
 */
import { supabase } from "../supabase";

export const LYRICS_MAX = 6000;

export const lyricsKeys = {
  song: (songId: string) => ["song-lyrics", songId] as const,
};

export const STYLE_MAX = 1000;

/** Lyrics of an ONUS song, as the database lets this visitor see them (null when hidden or not set). */
export async function getSongLyrics(songId: string): Promise<{ lyrics: string } | null> {
  const { data, error } = await supabase.from("song_lyrics").select("lyrics").eq("song_id", songId).maybeSingle();
  if (error) throw error;
  return (data as { lyrics: string } | null) ?? null;
}

/**
 * Save the owner's lyrics and sharing choice. Empty lyrics are kept as an instrumental.
 * hostsMayUse (left out: unchanged) says the owner wrote the lyrics and lets the radio hosts read them.
 */
export async function saveSongLyrics(songId: string, lyrics: string, share: boolean, hostsMayUse?: boolean): Promise<void> {
  const text = lyrics.trim().slice(0, LYRICS_MAX);
  const { error } = await supabase.from("song_lyrics").upsert({ song_id: songId, lyrics: text }, { onConflict: "song_id" });
  if (error) throw error;
  const patch: { share_lyrics: boolean; hosts_may_use_lyrics?: boolean } = { share_lyrics: share };
  if (hostsMayUse !== undefined) patch.hosts_may_use_lyrics = hostsMayUse;
  const { error: e2 } = await supabase.from("songs").update(patch).eq("id", songId);
  if (e2) throw e2;
}

/** Save only the owner's choice about the radio hosts reading the lyrics. */
export async function setHostsMayUseLyrics(songId: string, allow: boolean): Promise<void> {
  const { error } = await supabase.from("songs").update({ hosts_may_use_lyrics: allow }).eq("id", songId);
  if (error) throw error;
}
