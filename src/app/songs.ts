/** What the app's song lists need: which songs have a file that may play, Liked songs, and what was played lately. */
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { fileCleared } from "../components/SongMedia";
import { idsKey } from "../hooks/useSocial";
import { safeCoverUrl } from "../lib/cover";
import { audioUrl } from "../lib/features/radio";
import { SONG_SELECT } from "../lib/selects";
import { supabase } from "../lib/supabase";
import type { Song } from "../lib/types";
import type { QueueTrack } from "./queue";

export interface Playable {
  audio: string;
  explicit: boolean;
  duration_ms: number;
}

interface FileRow {
  song_id: string;
  r2_key: string;
  car_r2_key: string | null;
  content_type: string;
  explicit: boolean | null;
  duration_ms: number | null;
  paid_download_confirmed_at: string | null;
  radio_grace_until: string | null;
  stream_license_at: string | null;
  stream_license_grace_until: string | null;
}

const FILE_SELECT =
  "song_id, r2_key, car_r2_key, content_type, explicit, duration_ms, paid_download_confirmed_at, radio_grace_until, stream_license_at, stream_license_grace_until";

/** The songs of these that have a confirmed file, newest file first (the same rule as the website's player). */
export async function fetchPlayables(ids: string[]): Promise<Map<string, Playable>> {
  const out = new Map<string, Playable>();
  const list = [...new Set(ids)];
  for (let i = 0; i < list.length; i += 80) {
    const { data, error } = await supabase
      .from("radio_tracks")
      .select(FILE_SELECT)
      .in("song_id", list.slice(i, i + 80))
      .eq("status", "active")
      .order("created_at", { ascending: false });
    if (error) throw error;
    for (const f of (data ?? []) as FileRow[]) {
      if (out.has(f.song_id) || !fileCleared(f)) continue;
      // The smaller copy when there is one: phones are often on mobile data.
      const path = audioUrl(f.car_r2_key ?? f.r2_key);
      out.set(f.song_id, {
        audio: typeof window === "undefined" ? path : new URL(path, window.location.origin).href,
        explicit: f.explicit === true,
        duration_ms: f.duration_ms ?? 0,
      });
    }
  }
  return out;
}

export function usePlayables(ids: string[]) {
  return useQuery({
    queryKey: ["app-playable", idsKey(ids)],
    queryFn: () => fetchPlayables(ids),
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
  });
}

export function toTrack(song: Song, file: Playable): QueueTrack {
  return {
    id: song.id,
    title: song.title,
    handle: song.owner?.handle ?? null,
    cover_url: safeCoverUrl(song.cover_url),
    audio: file.audio,
    explicit: file.explicit,
    duration_ms: file.duration_ms,
    made_with: song.made_with ?? null,
    model_version: song.model_version ?? null,
    ai_level: song.ai_level ?? null,
  };
}

/** The picture the lock screen and the car show: the song's cover, else ONUS's own card for the song. */
export const lockArt = (t: Pick<QueueTrack, "id" | "cover_url">): string => t.cover_url ?? `https://onus-2rv.pages.dev/og/song/${t.id}.png`;

export async function fetchSongsByIds(ids: string[]): Promise<Song[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("songs").select(SONG_SELECT).in("id", ids.slice(0, 100));
  if (error) throw error;
  const byId = new Map(((data ?? []) as Song[]).map((s) => [s.id, s]));
  return ids.map((id) => byId.get(id)).filter((s): s is Song => Boolean(s));
}

export function useSongById(id: string | null | undefined) {
  return useQuery({
    queryKey: ["song", id ?? ""],
    enabled: Boolean(id),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("id", id!).maybeSingle();
      if (error) throw error;
      return data as Song | null;
    },
  });
}

/** Every song this person likes, newest like first: the permanent Liked songs playlist. */
export function useLikedSongs() {
  const { user } = useAuth();
  return useQuery({
    // Under "liked","song", so every Like button on any screen refreshes it.
    queryKey: ["liked", "song", "list", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("song_likes")
        .select(`created_at, song:songs!song_likes_song_id_fkey(${SONG_SELECT})`)
        .eq("user_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return ((data ?? []) as unknown as Array<{ song: Song | null }>).map((r) => r.song).filter((s): s is Song => Boolean(s));
    },
  });
}

/* ---------- played lately: ids only, on this phone only ---------- */
const PLAYED = "onus:app-played";
export function readPlayed(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(PLAYED) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 60) : [];
  } catch {
    return [];
  }
}
export function notePlayed(id: string) {
  try {
    window.localStorage.setItem(PLAYED, JSON.stringify([id, ...readPlayed().filter((x) => x !== id)].slice(0, 60)));
  } catch {
    /* private mode: the list just stays empty */
  }
}
