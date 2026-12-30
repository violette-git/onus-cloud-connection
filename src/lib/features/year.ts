/** Your year in ONUS (migration 20261227100000_onus_year.sql). Only its owner can ask for it. */
import { sendHeard } from "../history";
import { supabase } from "../supabase";

export interface YearSong {
  id: string;
  title: string;
  handle: string;
  cover_url: string | null;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
  plays: number;
  minutes: number;
}
export interface Year {
  year: number;
  on_since: string | null;
  heard: {
    minutes: number;
    songs: number;
    artists: number;
    days: number;
    since: string;
    months: number[];
    best_day: { day: string; minutes: number } | null;
    channel: string | null;
    top_songs: YearSong[] | null;
    top_artists: Array<{ handle: string; name: string; avatar_url: string | null; minutes: number }> | null;
  } | null;
  made: { songs: number; likes: number; followers: number; comments: number; top: { id: string; title: string; likes: number } | null };
}
export async function fetchYear(year: number): Promise<Year> {
  await sendHeard().catch(() => undefined);
  const { data, error } = await supabase.rpc("year_mine", { p_year: year });
  if (error) throw error;
  return data as Year;
}
