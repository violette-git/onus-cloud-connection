/** Albums, press kits, two versions and an artist's numbers (migration 20261227020000_onus_artist_tools.sql). */
import { supabase } from "../supabase";
import type { Song } from "../types";
import type { DayCount } from "./new/tools";
import type { MyChartSong } from "../trending";

export * from "./new/tools";

export type ToolSong = Pick<Song, "id" | "title" | "suno_url" | "suno_song_id" | "owner_id" | "genres" | "made_with" | "model_version" | "ai_level" | "source_url" | "cover_url">;

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export interface Stats {
  days: number;
  plays: number;
  radio: number;
  aired: number;
  likes: number;
  comments: number;
  kept: number;
  followers: number;
  where: { onus: number; sites: number; other: number };
  by_day: DayCount[];
  songs: Array<{ id: string; title: string; cover_url: string | null; plays: number; radio: number; aired: number; likes: number; comments: number; kept: number }>;
  songs_total: number;
}
export const fetchStats = (days: number) => call<Stats>("my_stats", { p_days: days });
/** Your songs on trending and what moved them (migration 20261230150000). */
export const fetchMyChart = async () => {
  const d = await call<{ need?: number; songs?: MyChartSong[] } | null>("my_chart");
  return { need: d?.need ?? 3, songs: Array.isArray(d?.songs) ? d.songs : [] };
};

export interface PressKit {
  mine: boolean;
  live: boolean;
  one_line: string | null;
  about: string | null;
  contact: string | null;
  profile: { id: string; handle: string; display_name: string; bio: string | null; avatar_url: string | null; banner_url: string | null; genres: string[]; links: string[]; location: string | null; created_at: string };
  songs_total: number;
  aired: number | null;
  founding: number | null;
  awards: Array<{ label: string; title: string | null }>;
  songs: ToolSong[];
  picked: string[];
}
export const fetchPressKit = (handle: string) => call<PressKit | null>("press_kit", { p_handle: handle });
export const savePressKit = (k: { live: boolean; one_line: string; about: string; contact: string; songs: string[] }) =>
  call<null>("press_kit_save", { p_live: k.live, p_one_line: k.one_line, p_about: k.about, p_contact: k.contact, p_songs: k.songs });

export type Side = "a" | "b";
export interface VersionTest {
  id: string;
  mine: boolean;
  open: boolean;
  closes_at: string;
  artist: { handle: string; display_name: string };
  sides: Array<{ side: Side; file: { key: string; duration_ms: number | null } | null; song: ToolSong | null }>;
  pick: Side | null;
  votes: number | null;
  result: { a: number; b: number } | null;
  why: Record<string, number> | null;
}
export interface VersionList {
  open: Array<{ id: string; handle: string; display_name: string; closes_at: string; picked: boolean }>;
  mine: Array<{ id: string; open: boolean; closes_at: string; a: string; b: string; votes: number }>;
  can: Array<{ id: string; title: string }>;
}
export const fetchVersions = () => call<VersionList>("version_list");
export const fetchVersion = (id: string) => call<VersionTest | null>("version_get", { p_id: id });
export const startVersion = (a: string, b: string) => call<string>("version_start", { p_a: a, p_b: b });
export const pickVersion = (id: string, pick: Side, why: string[]) => call<VersionTest>("version_vote", { p_id: id, p_pick: pick, p_why: why });
export const closeVersion = (id: string) => call<VersionTest>("version_close", { p_id: id });
