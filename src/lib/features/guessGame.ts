/**
 * ONUS Guess data layer (migration 20261222140000_onus_guess_game.sql). Every call is an RPC:
 * the clip-to-song table is private, so the page only ever holds opaque clip ids until a guess is in.
 */
import { supabase } from "../supabase";
import type { Confidence, GuessClass } from "./guessLogic";

export interface GuessSong {
  id: string;
  title: string;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
  handle: string;
  display_name: string | null;
  /** The artist's own words on who made what (optional), when the song has them. */
  credits?: string | null;
}
export interface GuessItem {
  id: string;
  mode: "daily" | "endless";
  slot: number;
  clip_ms: number;
  guess: GuessClass | null;
  confidence: Confidence | null;
  truth: GuessClass | null;
  points: number | null;
  /** null until the guess is in */
  song: GuessSong | null;
  song_guesses?: number;
  song_fooled?: number;
}
export interface GuessDaily {
  day: string;
  items: GuessItem[];
  pool: number;
}
export interface GuessMe {
  played: number;
  right: number;
  points: number;
  by_confidence: Array<{ confidence: number; n: number; right: number }>;
}
export interface GuessLeader {
  handle: string;
  display_name: string | null;
  points: number;
  played: number;
}
export interface SongGuessStats {
  guesses: number;
  fooled: number;
  said_ai: number;
  said_ai_human: number;
  said_human_ai: number;
  said_human: number;
}
export interface SongGameStatus {
  in_game: boolean;
  has_label: boolean;
  has_file: boolean;
  opt_out: boolean;
  hook_start_ms: number | null;
  hook_len_ms: number | null;
  duration_ms: number | null;
}

export const guessKeys = {
  all: ["guess"] as const,
  daily: (uid: string) => ["guess", "daily", uid] as const,
  me: (uid: string) => ["guess", "me", uid] as const,
  leaders: ["guess", "leaders"] as const,
  open: ["guess", "open"] as const,
  songStats: (songId: string) => ["guess", "song-stats", songId] as const,
  songStatus: (songId: string) => ["guess", "song-status", songId] as const,
};

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const res = await supabase.rpc(name, args ?? {});
  if (res.error) throw res.error;
  return res.data as T;
}

export const fetchDaily = () => call<GuessDaily>("game_daily");
export const fetchNext = () => call<{ item: GuessItem | null; reason?: "limit" | "heard_all" }>("game_next");
export const fetchMe = () => call<GuessMe>("game_me");
export const fetchLeaders = () => call<GuessLeader[]>("game_leaderboard");
export const sendGuess = (item: string, guess: GuessClass, confidence: Confidence) =>
  call<GuessItem>("game_guess", { p_item: item, p_guess: guess, p_confidence: confidence });

/** A round for people without an account: the same clips for everyone that day. Their guesses stay in their browser. */
export const fetchOpenRound = () => call<{ day: string; items: GuessItem[] }>("game_open_round");
export const sendOpenGuess = (item: string, guess: GuessClass, confidence: Confidence) =>
  call<GuessItem>("game_open_guess", { p_item: item, p_guess: guess, p_confidence: confidence });

export async function fetchSongGuessStats(songId: string): Promise<SongGuessStats | null> {
  const res = await supabase.rpc("game_song_stats", { p_song: songId });
  if (res.error) return null; // the game is optional: a missing function just hides the line
  return (res.data as SongGuessStats | null) ?? null;
}
export const fetchSongGameStatus = (songId: string) => call<SongGameStatus | null>("song_game_status", { p_song: songId });
export const saveSongGame = (songId: string, startMs: number | null, lenMs: number | null, optOut: boolean) =>
  call<{ in_game: boolean }>("song_game_set", { p_song: songId, p_hook_start_ms: startMs, p_hook_len_ms: lenMs, p_opt_out: optOut });

/** The worker route that sends only the clip's bytes (src/game/routes.ts). */
export function clipUrl(itemId: string): string {
  // The throwaway demo preview (scripts/mock-boot.mjs, never production) plays a made-up tone instead.
  const demo = (globalThis as { __ONUS_DEMO_CLIP__?: string }).__ONUS_DEMO_CLIP__;
  if (typeof demo === "string" && demo.startsWith("blob:")) return demo;
  return `/api/game/clip/${itemId}.mp3`;
}

export interface AdminGameOverview {
  pool: number;
  labelled_with_file_missing_label: number;
  players_7d: number;
  guesses_7d: number;
  flags: Array<{
    song_id: string;
    title: string;
    handle: string;
    ai_level: string | null;
    guesses: number;
    confident_wrong: number;
    said_ai: number;
    said_ai_human: number;
    said_human_ai: number;
    said_human: number;
    doubt: number;
  }>;
}
export const fetchAdminGame = () => call<AdminGameOverview>("admin_game_overview");
