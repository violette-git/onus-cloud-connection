/**
 * The listening history of the person signed in (migration 20261226230000_onus_listener_extras.sql). Only its owner can
 * read it, through these functions. src/lib/history.ts is what notes the songs while it is on.
 */
import { supabase } from "../supabase";
import { dropHeard, noteSwitch, sendHeard } from "../history";
import { readHistory, type HistoryMine } from "./new/heard";

export { minutesText, type HistoryMine, type HistorySong } from "./new/heard";

/** The summary covers this many days. */
export const HISTORY_DAYS = 30;

export const historyKeys = { all: ["history"] as const, mine: (uid: string) => ["history", "mine", uid] as const };

export async function fetchHistory(uid: string): Promise<HistoryMine> {
  await sendHeard();
  const { data, error } = await supabase.rpc("history_mine", { p_days: HISTORY_DAYS });
  if (error) throw error;
  const mine = readHistory(data);
  if (!mine) throw new Error("ONUS could not read your listening history. Refresh the page and try again.");
  if (typeof window !== "undefined") noteSwitch(uid, mine.on_since !== null);
  return mine;
}

export async function turnHistory(uid: string, on: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc("history_set", { p_on: on });
  if (error) throw error;
  noteSwitch(uid, data === true);
  return data === true;
}

export async function deleteHistory(uid: string): Promise<void> {
  await dropHeard(uid);
  const { error } = await supabase.rpc("history_clear");
  if (error) throw error;
}
