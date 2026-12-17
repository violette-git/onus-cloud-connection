/** 3. Take Lineup: listeners pick the keeper from 2 to 4 takes. */
import { supabase } from "../supabase";
import { LINEUP_SELECT, LINEUP_VOTE_SELECT } from "../selects";
import type { BallotTake, Lineup, LineupStatus, LineupTake, LineupTally, LineupVote } from "../types";
import { check, one, rows } from "./shared";

export const lineupKeys = {
  all: ["lineups"] as const,
  list: (filter: { status?: LineupStatus; creatorId?: string } = {}) => ["lineups", "list", filter] as const,
  detail: (id: string) => ["lineups", "detail", id] as const,
  ballot: (id: string, viewer: string) => ["lineups", "ballot", id, viewer] as const,
  takes: (id: string) => ["lineups", "takes", id] as const,
  myVote: (id: string, userId: string | undefined) => ["lineups", "my-vote", id, userId] as const,
  tallies: (id: string) => ["lineups", "tallies", id] as const,
  votes: (id: string) => ["lineups", "votes", id] as const,
};

const SEED_KEY = "onus-ballot-seed";

/** A random seed kept in this browser, so a signed-out listener hears the takes in the same order each visit. */
export function ballotSeed(): string {
  if (typeof window === "undefined") return "server";
  try {
    let seed = window.localStorage.getItem(SEED_KEY);
    if (!seed) {
      seed = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      window.localStorage.setItem(SEED_KEY, seed);
    }
    return seed;
  } catch {
    return "no-storage";
  }
}

export async function listLineups(filter: { status?: LineupStatus; creatorId?: string; limit?: number } = {}): Promise<Lineup[]> {
  let q = supabase.from("lineups").select(LINEUP_SELECT).order("created_at", { ascending: false }).limit(filter.limit ?? 30);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.creatorId) q = q.eq("creator_id", filter.creatorId);
  return rows<Lineup>(await q);
}

export async function getLineup(id: string): Promise<Lineup | null> {
  return check<Lineup>(await supabase.from("lineups").select(LINEUP_SELECT).eq("id", id).maybeSingle());
}

/** The takes as this listener hears them: shuffled for them, lettered A to D, no labels. Works signed out. */
export async function fetchBallot(lineupId: string, seed: string | null = null): Promise<BallotTake[]> {
  return rows<BallotTake>(await supabase.rpc("lineup_ballot", { p_lineup: lineupId, p_seed: seed }));
}

/** Full takes with labels and order. The creator always; everyone else once the lineup closes. */
export async function listTakes(lineupId: string): Promise<LineupTake[]> {
  return rows<LineupTake>(await supabase.from("lineup_takes").select("*").eq("lineup_id", lineupId).order("position"));
}

export async function getMyVote(lineupId: string, userId: string): Promise<LineupVote | null> {
  return check<LineupVote>(
    await supabase.from("lineup_votes").select("*").eq("lineup_id", lineupId).eq("voter_id", userId).maybeSingle(),
  );
}

/** Votes per take. Empty until the lineup closes. */
export async function getTallies(lineupId: string): Promise<LineupTally[]> {
  return rows<LineupTally>(await supabase.from("lineup_tallies").select("*").eq("lineup_id", lineupId).order("position"));
}

/** Every vote with its reason. Only your own until the lineup closes. */
export async function listVotes(lineupId: string): Promise<LineupVote[]> {
  return rows<LineupVote>(
    await supabase.from("lineup_votes").select(LINEUP_VOTE_SELECT).eq("lineup_id", lineupId).order("created_at"),
  );
}

export interface TakeInput {
  sunoUrl: string;
  label?: string | null;
}

export interface LineupInput {
  title: string;
  prompt: string;
  closesAt?: string | null;
  /** 2 to 4 takes, in the creator's own order. */
  takes: TakeInput[];
}

/** Create the lineup and its takes. If the takes cannot be saved, the lineup is removed again. */
export async function createLineup(userId: string, input: LineupInput): Promise<Lineup> {
  if (input.takes.length < 2 || input.takes.length > 4) throw new Error("Add 2 to 4 takes.");
  const lineup = one<Lineup>(
    await supabase
      .from("lineups")
      .insert({ creator_id: userId, title: input.title.trim(), prompt: input.prompt.trim(), closes_at: input.closesAt ?? null })
      .select(LINEUP_SELECT)
      .single(),
    "lineup",
  );
  const { error } = await supabase.from("lineup_takes").insert(
    input.takes.map((t, i) => ({ lineup_id: lineup.id, suno_url: t.sunoUrl.trim(), label: t.label?.trim() || null, position: i + 1 })),
  );
  if (error) {
    await supabase.from("lineups").delete().eq("id", lineup.id);
    throw error;
  }
  return lineup;
}

export async function updateLineup(id: string, patch: { title?: string; prompt?: string; closesAt?: string | null }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if (patch.prompt !== undefined) row.prompt = patch.prompt.trim();
  if (patch.closesAt !== undefined) row.closes_at = patch.closesAt;
  const { error } = await supabase.from("lineups").update(row).eq("id", id);
  if (error) throw error;
}

export async function deleteLineup(id: string): Promise<void> {
  const { error } = await supabase.from("lineups").delete().eq("id", id);
  if (error) throw error;
}

/** Takes can change only while nobody has voted. */
export async function addTake(lineupId: string, position: number, take: TakeInput): Promise<void> {
  const { error } = await supabase
    .from("lineup_takes")
    .insert({ lineup_id: lineupId, suno_url: take.sunoUrl.trim(), label: take.label?.trim() || null, position });
  if (error) throw error;
}

export async function removeTake(takeId: string): Promise<void> {
  const { error } = await supabase.from("lineup_takes").delete().eq("id", takeId);
  if (error) throw error;
}

/** Vote for a take, or change your vote. The creator cannot vote. */
export async function castVote(userId: string, lineupId: string, takeId: string, reason?: string | null): Promise<void> {
  const { error } = await supabase
    .from("lineup_votes")
    .upsert(
      { lineup_id: lineupId, voter_id: userId, take_id: takeId, reason: reason?.trim() || null },
      { onConflict: "lineup_id,voter_id" },
    );
  if (error) throw error;
}

export async function withdrawVote(userId: string, lineupId: string): Promise<void> {
  const { error } = await supabase.from("lineup_votes").delete().eq("lineup_id", lineupId).eq("voter_id", userId);
  if (error) throw error;
}

/**
 * Close the lineup. The winner is the take with most votes, or `winnerTakeId` if the creator overrides.
 * With `attachSong` the winner is added to the creator's songs. Returns the winning take id.
 */
export async function closeLineup(lineupId: string, opts: { winnerTakeId?: string | null; attachSong?: boolean } = {}): Promise<string> {
  const { data, error } = await supabase.rpc("close_lineup", {
    p_lineup: lineupId,
    p_winner: opts.winnerTakeId ?? null,
    p_attach_song: opts.attachSong ?? false,
  });
  if (error) throw error;
  return data as string;
}
