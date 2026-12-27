/**
 * Review swaps (migration 20261226221000_onus_bring_people_in.sql): get a song reviewed by three artists, and review
 * three back. ONUS picks which song you review, and reviews are read only by the two people in them, so there is no
 * table to select from: every call here is a database function.
 */
import { supabase } from "../supabase";
import type { Song } from "../types";

export * from "./new/swap";

export type SwapSong = Pick<Song, "id" | "title" | "suno_url" | "suno_song_id" | "owner_id" | "genres" | "made_with" | "model_version" | "ai_level" | "source_url" | "cover_url">;

export interface SwapReview {
  id: string;
  works: string;
  change: string;
  at_ms: number | null;
  sent_at: string;
  helpful: boolean;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
}

/** One of your songs, in line or done, with the reviews that came in. */
export interface SwapEntry {
  id: string;
  song: SwapSong;
  ask: string | null;
  wanted: number;
  created_at: string;
  closed_at: string | null;
  reviews: SwapReview[];
}

export interface SwapMine {
  given: number;
  owed: number;
  /** Songs in line this person has not reviewed yet. */
  waiting: number;
  songs: SwapEntry[];
  can_add: Array<{ id: string; title: string }>;
}

/** The song you were handed, held for you for 30 minutes. */
export interface SwapTurn {
  id: string;
  ask: string | null;
  song: SwapSong;
  claimed_at: string;
}

export const swapKeys = {
  mine: (uid: string) => ["swap", "mine", uid] as const,
  /** The song in hand. Never fetched by itself: asking for one takes it out of reach for others. */
  turn: (uid: string) => ["swap", "turn", uid] as const,
};

function mine(res: { data: unknown; error: unknown }): SwapMine {
  if (res.error) throw res.error;
  const d = res.data as Partial<SwapMine> | null;
  if (!d || typeof d.owed !== "number") throw new Error("Review swap gave an answer this page can't read. Refresh the page and try again.");
  return { given: d.given ?? 0, owed: d.owed, waiting: d.waiting ?? 0, songs: (d.songs ?? []).filter((s) => s.song), can_add: d.can_add ?? [] };
}

export const fetchSwapMine = async (): Promise<SwapMine> => mine(await supabase.rpc("swap_mine"));
export const addToSwap = async (song: string, ask: string): Promise<SwapMine> => mine(await supabase.rpc("swap_add", { p_song: song, p_ask: ask.trim() || null }));
export const closeSwap = async (id: string): Promise<SwapMine> => mine(await supabase.rpc("swap_close", { p_swap: id }));
export const reportSwapReview = async (id: string, reason: string): Promise<SwapMine> => mine(await supabase.rpc("swap_report", { p_review: id, p_reason: reason }));
export const sendSwapReview = async (id: string, works: string, change: string, atMs: number | null): Promise<SwapMine> =>
  mine(await supabase.rpc("swap_send", { p_swap: id, p_works: works.trim(), p_change: change.trim(), p_at_ms: atMs }));

/** Asks for the next song. "none": nothing is waiting. "rest": 12 reviews in a day is the most. */
export async function nextSwap(skip: string[]): Promise<SwapTurn | "none" | "rest"> {
  const { data, error } = await supabase.rpc("swap_next", { p_skip: skip });
  if (error) throw error;
  const d = data as (Partial<SwapTurn> & { rest?: boolean }) | null;
  if (d?.rest) return "rest";
  return d?.id && d.song && d.claimed_at ? { id: d.id, ask: d.ask ?? null, song: d.song, claimed_at: d.claimed_at } : "none";
}

export async function markSwapHelpful(id: string, on: boolean): Promise<void> {
  const { error } = await supabase.rpc("swap_helpful", { p_review: id, p_on: on });
  if (error) throw error;
}
