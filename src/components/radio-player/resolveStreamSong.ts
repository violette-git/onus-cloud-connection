/**
 * The Tape Deck stream names songs by its own library id, not the ONUS song id. When the stream's
 * now playing has a title and an @handle but no ONUS id, find the ONUS song with that exact title
 * (any case) by that handle. Only a single match counts, so a wrong song is never linked.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { StreamShowing } from "../../lib/features/radioStream";

const likeExact = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function findOnusSong(title: string, handle: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("songs")
    .select("id, owner:profiles!songs_owner_id_fkey!inner(handle)")
    .ilike("title", likeExact(title.trim()))
    .eq("owner.handle", handle)
    .limit(2);
  if (error || !data || data.length !== 1) return null;
  return (data[0] as { id: string }).id;
}

/** `showing` with its ONUS song id filled in where the stream left it out and one song matches. */
export function useResolvedShowing(showing: StreamShowing | null, enabled: boolean): StreamShowing | null {
  const need = Boolean(enabled && showing && showing.kind === "song" && !showing.song_id && showing.title && showing.handle);
  const q = useQuery({
    queryKey: ["radio", "stream-song", showing?.title?.toLowerCase() ?? null, showing?.handle?.toLowerCase() ?? null],
    queryFn: () => findOnusSong(showing!.title!, showing!.handle!),
    enabled: need,
    staleTime: 10 * 60_000,
    retry: 0,
  });
  if (!showing || !need || !q.data) return showing;
  return { ...showing, song_id: q.data };
}
