/** The best songs that aired on a station while this listener was gone (radio_missed). The time comes from this device. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../supabase";
import { hideAway, useAwaySince } from "../radioVisits";
import { AWAY_SHOWN, readMissed, type Missed } from "./new/away";

export * from "./new/away";

export const awayKeys = { missed: (channel: string, since: number) => ["radio-missed", channel, since] as const };

export async function fetchMissed(channel: string, since: number): Promise<Missed | null> {
  const { data, error } = await supabase.rpc("radio_missed", { p_channel: channel, p_since: new Date(since).toISOString(), p_limit: AWAY_SHOWN });
  if (error) throw error;
  return readMissed(data);
}

export interface Away {
  /** They were away, and the songs are on their way. */
  loading: boolean;
  missed: Missed | null;
  /** Not now: hidden until the next time away. */
  hide: () => void;
}

export function useAway(channel: string): Away {
  const since = useAwaySince(channel);
  const q = useQuery({
    queryKey: awayKeys.missed(channel, since ?? 0),
    queryFn: () => fetchMissed(channel, since!),
    enabled: since !== null,
    // The list belongs to one gap. It does not change under someone reading it.
    staleTime: Infinity,
    retry: 1,
  });
  return { loading: since !== null && q.isLoading, missed: since === null ? null : (q.data ?? null), hide: () => hideAway(channel) };
}
