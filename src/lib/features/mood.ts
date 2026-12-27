/** The songs mood radio picks from: every song with a file that may play here and with measured sound. */
import { useQuery } from "@tanstack/react-query";
import { loadFeels } from "../blend/feels";
import { SONG_SELECT } from "../selects";
import { supabase } from "../supabase";
import type { Song } from "../types";
import type { Feels } from "./new/blend";

export * from "./new/mood";

export function useMoodSongs() {
  return useQuery({
    queryKey: ["mood", "songs"],
    staleTime: 10 * 60_000,
    queryFn: async (): Promise<{ songs: Song[]; feels: Feels }> => {
      const feels = await loadFeels();
      // A few hundred are plenty for one sitting. A new pick of them every visit, so every song gets its turn.
      const ids = Object.keys(feels)
        .map((id) => [Math.random(), id] as const)
        .sort((a, b) => a[0] - b[0])
        .slice(0, 400)
        .map(([, id]) => id);
      const songs: Song[] = [];
      for (let i = 0; i < ids.length; i += 80) {
        const { data, error } = await supabase.from("songs").select(SONG_SELECT).in("id", ids.slice(i, i + 80));
        if (error) throw error;
        songs.push(...((data ?? []) as Song[]));
      }
      return { songs, feels };
    },
  });
}
