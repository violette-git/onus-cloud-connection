/**
 * Song lyrics (public.song_lyrics, migration 20261219180000_onus_song_lyrics.sql).
 * Sharing is on by default on song posts (songs.share_lyrics), and always on for radio songs.
 * The lyrics box fills itself from the song's public Suno page through GET /radio/lyrics.
 */
import { supabase } from "../supabase";

export const LYRICS_MAX = 6000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const lyricsKeys = {
  song: (songId: string) => ["song-lyrics", songId] as const,
};

/** The Suno clip id of a song: its suno_song_id, or the id in a https://suno.com/song/<uuid> link. */
export function sunoClipId(song: { suno_song_id?: string | null; suno_url?: string | null }): string | null {
  const direct = song.suno_song_id?.trim();
  if (direct && UUID.test(direct)) return direct.toLowerCase();
  const m = /suno\.com\/song\/([0-9a-f-]{36})/i.exec(song.suno_url ?? "");
  return m?.[1] && UUID.test(m[1]) ? m[1].toLowerCase() : null;
}

export const STYLE_MAX = 1000;

export interface SunoInfo {
  lyrics: string;
  /** The Suno style prompt (comma separated style words), empty when the page has none. */
  style: string;
}

// One request per clip id per page load: the lyrics box and the style box ask at the same time.
const infoCache = new Map<string, Promise<SunoInfo | null>>();

/** Lyrics and style from the song's public Suno page (GET /radio/lyrics), or null when Suno did not answer. */
export function fetchSunoInfo(clipId: string): Promise<SunoInfo | null> {
  const id = clipId.toLowerCase();
  if (!UUID.test(id)) return Promise.resolve(null);
  const hit = infoCache.get(id);
  if (hit) return hit;
  const p = (async (): Promise<SunoInfo | null> => {
    try {
      const res = await fetch(`/radio/lyrics?suno=${encodeURIComponent(id)}`);
      if (!res.ok) return null;
      const body = (await res.json()) as { lyrics?: unknown; style?: unknown };
      return {
        lyrics: typeof body.lyrics === "string" ? body.lyrics : "",
        style: typeof body.style === "string" ? body.style.slice(0, STYLE_MAX) : "",
      };
    } catch {
      return null;
    }
  })();
  infoCache.set(id, p);
  // A failed read may work later: forget it so Fill again from Suno asks again.
  void p.then((v) => {
    if (v === null) infoCache.delete(id);
  });
  return p;
}

/** Forget a cached read, so a Refill button asks Suno again. */
export function forgetSunoInfo(clipId: string): void {
  infoCache.delete(clipId.toLowerCase());
}

/** Lyrics from the song's public Suno page, or null when Suno has none we can read. */
export async function fetchSunoLyrics(clipId: string, signal?: AbortSignal): Promise<string | null> {
  const info = await fetchSunoInfo(clipId);
  if (signal?.aborted) return null;
  return info ? info.lyrics : null;
}

/** Style from the song's public Suno page, or null when Suno did not answer. */
export async function fetchSunoStyle(clipId: string): Promise<string | null> {
  const info = await fetchSunoInfo(clipId);
  return info ? info.style : null;
}

/** Lyrics of an ONUS song, as the database lets this visitor see them (null when hidden or not set). */
export async function getSongLyrics(songId: string): Promise<{ lyrics: string } | null> {
  const { data, error } = await supabase.from("song_lyrics").select("lyrics").eq("song_id", songId).maybeSingle();
  if (error) throw error;
  return (data as { lyrics: string } | null) ?? null;
}

/** Save the owner's lyrics and sharing choice. Empty lyrics are kept as an instrumental. */
export async function saveSongLyrics(songId: string, lyrics: string, share: boolean): Promise<void> {
  const text = lyrics.trim().slice(0, LYRICS_MAX);
  const { error } = await supabase.from("song_lyrics").upsert({ song_id: songId, lyrics: text }, { onConflict: "song_id" });
  if (error) throw error;
  const { error: e2 } = await supabase.from("songs").update({ share_lyrics: share }).eq("id", songId);
  if (e2) throw e2;
}
