import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

/** Genres the signed-in person follows. */
export function useGenreFollows() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["genre-follows", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("genre_follows").select("genre").eq("user_id", user!.id).limit(200);
      if (error) throw error;
      return ((data ?? []) as Array<{ genre: string }>).map((r) => r.genre);
    },
  });
}

/** Follow or unfollow a genre with an optimistic cache update. Returns an error or null. */
export function useToggleGenre() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return async (genre: string, follow: boolean) => {
    if (!user) return new Error("Sign in first.");
    const key = ["genre-follows", user.id];
    const prev = qc.getQueryData<string[]>(key) ?? [];
    qc.setQueryData<string[]>(key, follow ? [...prev.filter((g) => g !== genre), genre] : prev.filter((g) => g !== genre));
    const res = follow
      ? await supabase.from("genre_follows").insert({ user_id: user.id, genre })
      : await supabase.from("genre_follows").delete().eq("user_id", user.id).eq("genre", genre);
    if (res.error && res.error.code !== "23505") {
      qc.setQueryData(key, prev);
      return res.error;
    }
    void qc.invalidateQueries({ queryKey: key });
    return null;
  };
}
