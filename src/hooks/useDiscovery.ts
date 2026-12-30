import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { PROFILE_CARD, SONG_SELECT } from "../lib/selects";
import type { Song } from "../lib/types";
import type { PersonCardData } from "../components/People";
import { readMenu, splitChart, type ChartKind, type ChartResult } from "../lib/charts";
import { HOME_TOP, mergeRanked, pickSongs, readHosts, readHotRows, readIds, readLikesRows, withHosts, type TrendingSong, type TrendingSource } from "../lib/trending";

export type { TrendingSong, TrendingSource } from "../lib/trending";

export interface TrendingResult {
  /** The chart: ranked songs, best first. */
  items: TrendingSong[];
  /** What fills the rest of the list: new songs and hardly heard ones by turns. Not ranked. */
  next: Song[];
  source: TrendingSource;
}

async function loadSongs(ids: string[]): Promise<Song[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("songs").select(SONG_SELECT).in("id", ids);
  if (error) throw error;
  return (data ?? []) as Song[];
}

/**
 * The chart, and enough songs after it to fill `limit` rows. First hot_songs with chart_next. If hot_songs is
 * missing or fails, the older likes-only trending_songs. If nothing answers, the newest songs.
 */
export function useTrendingSongs(limit = HOME_TOP) {
  return useQuery({
    queryKey: ["explore", "trending", limit],
    // The long list is a bigger read, so it looks again less often.
    refetchInterval: limit > HOME_TOP ? 5 * 60_000 : 60_000,
    queryFn: async (): Promise<TrendingResult> => {
      const [hot, more] = await Promise.all([supabase.rpc("hot_songs", { p_limit: limit }), supabase.rpc("chart_next", { p_limit: limit })]);
      let source: TrendingSource = "hot";
      let rows = hot.error ? [] : readHotRows(hot.data);
      if (hot.error) {
        source = "likes";
        const old = await supabase.rpc("trending_songs", { p_days: 7, p_limit: Math.min(limit, 50) });
        if (!old.error) rows = readLikesRows(old.data);
      }
      const ids = more.error ? [] : readIds(more.data).slice(0, Math.max(0, limit - rows.length));
      const songs = await loadSongs([...rows.map((r) => r.song_id), ...ids]);
      const items = mergeRanked(rows, songs);
      if (items.length || ids.length) return { items, next: withHosts(pickSongs(ids, songs, items), readHosts(more.data)), source };
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return { items: [], next: (data ?? []) as Song[], source: "new" };
    },
  });
}

/** One of the other charts (rpc charts). `of` is the channel, month or week for the kinds that have several. */
export function useChart(kind: ChartKind | "second_look", of = "", { limit = 100, enabled = true } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["explore", "chart", kind, of, limit, kind === "following" ? user?.id : null],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<ChartResult> => {
      const { data, error } = await supabase.rpc("charts", { p_kind: kind, p_key: of, p_limit: limit });
      if (error) throw error;
      return splitChart(data, await loadSongs(readIds(data)));
    },
  });
}

/** Which channels, months and weeks have a chart. */
export function useChartsMenu(enabled = true) {
  return useQuery({
    queryKey: ["explore", "charts-menu"],
    enabled,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("charts_menu");
      if (error) throw error;
      return readMenu(data);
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
