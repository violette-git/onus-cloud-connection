import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { PROFILE_CARD, SONG_SELECT } from "../lib/selects";
import type { Song } from "../lib/types";
import type { PersonCardData } from "../components/People";
import { asNewest, mergeRanked, readHotRows, readLikesRows, TRENDING_WINDOW_DAYS, type TrendingSong, type TrendingSource } from "../lib/trending";

export type { TrendingSong, TrendingSource } from "../lib/trending";

export interface TrendingResult {
  items: TrendingSong[];
  /** True when nothing is trending and the newest songs are shown instead. */
  fallback: boolean;
  source: TrendingSource;
}

async function loadSongs(ids: string[]): Promise<Song[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("songs").select(SONG_SELECT).in("id", ids);
  if (error) throw error;
  return (data ?? []) as Song[];
}

/**
 * Trending songs. First the hot_songs score (likes, dislikes, comments, reactions and heat,
 * fading with a 3 day half life). If that rpc is missing or fails, the older likes-only
 * trending_songs. If nothing ranks, the newest songs with `fallback` true.
 */
export function useTrendingSongs(limit = 12, days = TRENDING_WINDOW_DAYS) {
  return useQuery({
    queryKey: ["explore", "trending", limit, days],
    refetchInterval: 60_000,
    queryFn: async (): Promise<TrendingResult> => {
      const hot = await supabase.rpc("hot_songs", { p_limit: limit, p_days: days });
      if (!hot.error) {
        const rows = readHotRows(hot.data);
        const items = mergeRanked(rows, await loadSongs(rows.map((r) => r.song_id)));
        if (items.length) return { items, fallback: false, source: "hot" };
      } else {
        // Missing (before the migration) or failing: the older likes-only ranking keeps the page working, quietly.
        const old = await supabase.rpc("trending_songs", { p_days: Math.min(days, 7), p_limit: limit });
        if (!old.error) {
          const rows = readLikesRows(old.data);
          const items = mergeRanked(rows, await loadSongs(rows.map((r) => r.song_id)));
          if (items.length) return { items, fallback: false, source: "likes" };
        }
      }
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return { items: asNewest((data ?? []) as Song[]), fallback: true, source: "new" };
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
