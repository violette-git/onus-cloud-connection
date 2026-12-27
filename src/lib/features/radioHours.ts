/** First plays, artist hours, song battles and release plans (migration 20261227040000_onus_radio_hours.sql). */
import { supabase } from "../supabase";
import type { Song } from "../types";
import type { BookingKind } from "./new/hours";

export * from "./new/hours";

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export type HourSong = Pick<Song, "id" | "title" | "made_with" | "model_version" | "ai_level" | "owner_id"> & { cover_url: string | null; handle: string; display_name: string | null; duration_ms: number | null };
export interface Booking {
  id: string;
  kind: BookingKind;
  /** The real minute once it is planned, before that the hour that was booked. */
  at: string;
  planned: boolean;
  mine: boolean;
  artist: { handle: string; display_name: string | null; avatar_url: string | null } | null;
  count: number;
  songs: HourSong[];
  reminded: boolean;
}
export interface Specials {
  now: Booking | null;
  next: Booking[];
}
export interface Booth {
  hours: string[];
  mine: Booking[];
  fresh: HourSong[];
  songs: HourSong[];
  takeover_from: string | null;
  waiting: { id: string; song: HourSong | null } | null;
}
export interface Battle {
  id: string;
  at: string;
  ends_at: string;
  state: "soon" | "open" | "over";
  mine: boolean;
  pick: string | null;
  songs: HourSong[];
  shares: [number, number] | null;
  winner: string | null;
  reminded: boolean;
}

export const hoursKeys = { all: ["radio-hours"] as const, specials: ["radio-hours", "specials"] as const, booth: ["radio-hours", "booth"] as const, battles: ["radio-hours", "battles"] as const };
export const fetchSpecials = () => call<Specials>("radio_specials");
export const fetchBooth = () => call<Booth>("radio_booth");
export const findSongs = (q: string) => call<HourSong[]>("radio_pickable", { p_q: q });
export const book = (kind: "first_play" | "takeover", songs: string[], at: string) => call<string>("radio_book", { p_kind: kind, p_songs: songs, p_at: at });
export const unbook = (id: string) => call<null>("radio_unbook", { p_id: id });
export const remind = (id: string, on: boolean) => call<boolean>("radio_remind", { p_id: id, p_on: on });
export const fetchBattles = () => call<Battle[]>("battle_list");
export const enterBattle = (song: string) => call<string | null>("battle_enter", { p_song: song });
export const leaveBattle = () => call<null>("battle_leave");
export const voteBattle = (id: string, song: string) => call<Battle>("battle_vote", { p_id: id, p_song: song });

/* ------------------------------------------------------------------ release plans */
export interface ReleasePlan {
  id: string;
  title: string;
  song_id: string | null;
  release_on: string;
  steps: Array<{ id: string; key: string | null; label: string; due_on: string; done_at: string | null }>;
}
export const plansKey = (uid: string) => ["release-plans", uid] as const;
export async function fetchPlans(): Promise<ReleasePlan[]> {
  const { data, error } = await supabase.from("release_plans").select("id, title, song_id, release_on, steps:release_steps(id, key, label, due_on, done_at)").order("release_on");
  if (error) throw error;
  return (data ?? []) as ReleasePlan[];
}
export const createPlan = (title: string, on: string, song: string | null, steps: unknown) => call<string>("release_create", { p_title: title, p_on: on, p_song: song, p_steps: steps });
export const movePlan = (plan: string, on: string) => call<null>("release_move", { p_plan: plan, p_on: on });
export const addStep = (plan: string, label: string, on: string) => call<string>("release_step_add", { p_plan: plan, p_label: label, p_on: on });
const done = ({ error }: { error: unknown }) => {
  if (error) throw error;
};
export const tickStep = async (id: string, on: boolean) => done(await supabase.from("release_steps").update({ done_at: on ? new Date().toISOString() : null }).eq("id", id));
export const dropStep = async (id: string) => done(await supabase.from("release_steps").delete().eq("id", id));
export const setPlanSong = async (id: string, song: string | null) => done(await supabase.from("release_plans").update({ song_id: song }).eq("id", id));
export const dropPlan = async (id: string) => done(await supabase.from("release_plans").delete().eq("id", id));
