/**
 * Site switches the owner flips in /admin/flags (contract: "Feature flags"). Everyone can read
 * feature_flags. A switch that is missing, still loading or failed to load counts as on, so a
 * network hiccup never hides a feature.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";

export type FlagKey = "hosts" | "discord_link" | "signups" | "song_files";

export const FLAGS_QUERY_KEY = ["feature_flags"] as const;

async function fetchFlags(): Promise<Record<string, boolean>> {
  const { data, error } = await supabase.from("feature_flags").select("key,enabled");
  if (error) throw error;
  const out: Record<string, boolean> = {};
  for (const row of (data ?? []) as Array<{ key: string; enabled: boolean }>) out[row.key] = row.enabled !== false;
  return out;
}

/** All switches as key to on/off. Unknown keys read as on. */
export function useFlags(): { flags: Record<string, boolean>; isOn: (key: FlagKey | string) => boolean; loaded: boolean } {
  const q = useQuery({ queryKey: FLAGS_QUERY_KEY, queryFn: fetchFlags, staleTime: 60_000, retry: 1 });
  const flags = q.data ?? {};
  return { flags, isOn: (key) => flags[key] !== false, loaded: q.isSuccess };
}

/** One switch: true unless the owner turned it off. */
export function useFlag(key: FlagKey | string): boolean {
  return useFlags().isOn(key);
}
