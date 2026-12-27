/** Your days (my_days): the days someone took part, which only ever add up. Only they can see them. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../supabase";
import { readDays, type DaysMine } from "./new/days";

export * from "./new/days";

export const daysKeys = { mine: (uid: string) => ["days", uid] as const };

export async function fetchMyDays(): Promise<DaysMine> {
  const { data, error } = await supabase.rpc("my_days");
  if (error) throw error;
  const days = readDays(data);
  if (!days) throw new Error("ONUS could not read your days. Refresh the page and try again.");
  return days;
}

export function useMyDays(uid: string | null | undefined) {
  return useQuery({ queryKey: daysKeys.mine(uid ?? ""), queryFn: fetchMyDays, enabled: Boolean(uid), staleTime: 30_000, retry: false });
}

/* The last mark this person celebrated on this device. */
const seenKey = (uid: string) => `onus:days:mark:${uid}`;
export function readMark(uid: string): number | null {
  try {
    const raw = window.localStorage.getItem(seenKey(uid));
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
export function saveMark(uid: string, mark: number) {
  try {
    window.localStorage.setItem(seenKey(uid), String(mark));
  } catch {
    /* private mode */
  }
}
