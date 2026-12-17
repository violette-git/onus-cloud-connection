import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { SONG_SELECT } from "../lib/selects";
import type { PostStats, ProfileStats, Song, SongStats } from "../lib/types";

export type LikeKind = "song" | "post";

/** Stable cache key part for a list of ids. */
export function idsKey(ids: string[]): string {
  return [...new Set(ids)].sort().join(",");
}

function unique(ids: Array<string | null | undefined>): string[] {
  return [...new Set(ids.filter((x): x is string => Boolean(x)))];
}

/** Like and comment counts for songs, read from the song_stats view. */
export function useSongStats(ids: Array<string | null | undefined>) {
  const list = unique(ids);
  return useQuery({
    queryKey: ["stats", "song", idsKey(list)],
    enabled: list.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("song_stats").select("*").in("song_id", list);
      if (error) throw error;
      return new Map(((data ?? []) as SongStats[]).map((s) => [s.song_id, s]));
    },
  });
}

/** Like and comment counts for posts, read from the post_stats view. */
export function usePostStats(ids: Array<string | null | undefined>) {
  const list = unique(ids);
  return useQuery({
    queryKey: ["stats", "post", idsKey(list)],
    enabled: list.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("post_stats").select("*").in("post_id", list);
      if (error) throw error;
      return new Map(((data ?? []) as PostStats[]).map((s) => [s.post_id, s]));
    },
  });
}

export function useProfileStats(profileId: string | null | undefined) {
  return useQuery({
    queryKey: ["profile-stats", profileId],
    enabled: Boolean(profileId),
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_stats").select("*").eq("profile_id", profileId!).maybeSingle();
      if (error) throw error;
      return (data as ProfileStats | null) ?? null;
    },
  });
}

/** Which of these songs or posts the signed-in person has liked. */
export function useLikedSet(kind: LikeKind, ids: Array<string | null | undefined>) {
  const { user } = useAuth();
  const list = unique(ids);
  return useQuery({
    queryKey: ["liked", kind, user?.id, idsKey(list)],
    enabled: Boolean(user) && list.length > 0,
    queryFn: async () => {
      const table = kind === "song" ? "song_likes" : "post_likes";
      const col = kind === "song" ? "song_id" : "post_id";
      const { data, error } = await supabase.from(table).select(col).eq("user_id", user!.id).in(col, list);
      if (error) throw error;
      return new Set(((data ?? []) as Array<Record<string, string>>).map((r) => r[col]!));
    },
  });
}

/** Which of these people the signed-in person follows. */
export function useFollowingSet(ids: Array<string | null | undefined>) {
  const { user } = useAuth();
  const list = unique(ids).filter((id) => id !== user?.id);
  return useQuery({
    queryKey: ["following-set", user?.id, idsKey(list)],
    enabled: Boolean(user) && list.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("follows").select("followee_id").eq("follower_id", user!.id).in("followee_id", list);
      if (error) throw error;
      return new Set(((data ?? []) as Array<{ followee_id: string }>).map((r) => r.followee_id));
    },
  });
}

/** The signed-in person's own songs, for pickers. */
export function useMySongs() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-songs", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("owner_id", user!.id).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as Song[];
    },
  });
}

/** Count of unread notifications. Polls every 30s like the inbox dot. */
export function useNotificationCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["notif-count", user?.id],
    enabled: Boolean(user),
    refetchInterval: 30000,
    retry: 0,
    queryFn: async () => {
      const { count, error } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", user!.id).is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
  });
}

/** Returns a function that sends a signed-out person to sign in, then back here. */
export function useSignInRedirect() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    navigate(`/auth?next=${encodeURIComponent(location.pathname + location.search)}`);
  }, [navigate, location.pathname, location.search]);
}
