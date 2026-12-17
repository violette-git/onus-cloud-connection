import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { PROFILE_CARD, SONG_SELECT } from "../lib/selects";
import type { Song } from "../lib/types";
import type { PersonCardData } from "../components/People";

export interface TrendingSong {
  song: Song;
  recentLikes: number;
}

/**
 * Songs with the most likes in the last few days, from the trending_songs RPC.
 * `fallback` is true when nothing is trending and the newest songs are shown instead.
 */
export function useTrendingSongs(limit = 12, days = 7) {
  return useQuery({
    queryKey: ["explore", "trending", limit, days],
    queryFn: async (): Promise<{ items: TrendingSong[]; fallback: boolean }> => {
      const rpc = await supabase.rpc("trending_songs", { p_days: days, p_limit: limit });
      if (rpc.error) throw rpc.error;
      const ranked = ((rpc.data ?? []) as Array<{ song_id: string; recent_likes: number }>).filter((r) => r.song_id);
      if (ranked.length) {
        const { data, error } = await supabase
          .from("songs")
          .select(SONG_SELECT)
          .in(
            "id",
            ranked.map((r) => r.song_id),
          );
        if (error) throw error;
        const byId = new Map(((data ?? []) as Song[]).map((s) => [s.id, s]));
        const items = ranked.flatMap((r) => {
          const song = byId.get(r.song_id);
          return song ? [{ song, recentLikes: Number(r.recent_likes) || 0 }] : [];
        });
        if (items.length) return { items, fallback: false };
      }
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return { items: ((data ?? []) as Song[]).map((song) => ({ song, recentLikes: 0 })), fallback: true };
    },
  });
}

/** Newest profiles the signed-in person does not follow yet. */
export function useWhoToFollow(limit = 5) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["who-to-follow", user?.id, limit],
    enabled: Boolean(user),
    queryFn: async () => {
      const [follows, profiles] = await Promise.all([
        supabase.from("follows").select("followee_id").eq("follower_id", user!.id).limit(1000),
        supabase.from("profiles").select(PROFILE_CARD).neq("id", user!.id).order("created_at", { ascending: false }).limit(limit + 40),
      ]);
      if (follows.error) throw follows.error;
      if (profiles.error) throw profiles.error;
      const followed = new Set(((follows.data ?? []) as Array<{ followee_id: string }>).map((f) => f.followee_id));
      return ((profiles.data ?? []) as PersonCardData[]).filter((p) => !followed.has(p.id)).slice(0, limit);
    },
  });
}
