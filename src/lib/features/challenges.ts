/**
 * Weekly challenges (migration 20261221063000_onus_challenges_curators_videos.sql).
 *
 * Free entry with one of your own songs, one entry per person. The prize is exposure only: a profile
 * badge (profile_badges), a spot on the home page (home_features, 14 days) and rotation on the Curator
 * Picks radio channel (when the song's file is cleared for radio). No cash, credits or tokens.
 *
 * Admins (radio_is_admin(), the same check as /admin/radio) draft challenges, usually from the open
 * request with the most backers (challenge_from_top_request). The requester of that request, or the
 * challenge's creator, judges: shortlist, then 1 to 3 winners, which closes the challenge.
 * Every write is an RPC; the tables only allow reads.
 */
import { supabase } from "../supabase";
import type { Challenge, ChallengeEntry, HomeFeature, ProfileBadge } from "../types";
import { check, one, rows } from "./shared";
export { CHALLENGE_MAX_WINNERS, CHALLENGE_TZ, PHASE_LABEL, canEnterNow, canPickWinners, centralParts, centralRangeText, centralTimeText, centralToIso, challengePhase, countdown, dayTabs, lastDayText, nextCentralWeek, placeLabel, timeLeftText, winnersError, winnersFromSlots } from "./challengePhase";
export type { ChallengePhase } from "./challengePhase";

const P = "id,handle,display_name,avatar_url";
export const CHALLENGE_SELECT = `*, request:song_requests!challenges_from_request_id_fkey(id,title,requester_id), creator:profiles!challenges_created_by_fkey(handle,display_name)`;
export const ENTRY_SELECT = `*, entrant:profiles!challenge_entries_entrant_id_fkey(${P}), song:songs!challenge_entries_song_id_fkey(*, owner:profiles!songs_owner_id_fkey(${P}))`;

export const challengeKeys = {
  all: ["challenges"] as const,
  list: (scope: "current" | "past" | "all") => ["challenges", "list", scope] as const,
  one: (id: string) => ["challenges", "one", id] as const,
  entries: (id: string) => ["challenges", "entries", id] as const,
  judge: (id: string) => ["challenges", "judge", id] as const,
  forRequest: (requestId: string) => ["challenges", "request", requestId] as const,
  mine: (id: string, userId: string) => ["challenges", "mine", id, userId] as const,
  counts: (id: string) => ["challenges", "counts", id] as const,
  badges: (profileId: string) => ["challenges", "badges", profileId] as const,
  home: ["challenges", "home"] as const,
};

/** current: open, judging and upcoming; past: closed; all: everything you may see (drafts for admins). */
export async function fetchChallenges(scope: "current" | "past" | "all" = "current", limit = 30): Promise<Challenge[]> {
  let q = supabase.from("challenges").select(CHALLENGE_SELECT);
  if (scope === "current") q = q.in("status", ["open", "judging"]).order("ends_at", { ascending: true });
  else if (scope === "past") q = q.eq("status", "closed").order("closed_at", { ascending: false });
  else q = q.order("created_at", { ascending: false });
  return rows<Challenge>(await q.limit(limit));
}

export async function fetchChallenge(id: string): Promise<Challenge | null> {
  return check<Challenge>(await supabase.from("challenges").select(CHALLENGE_SELECT).eq("id", id).maybeSingle());
}

/** The person who picks the winners can't enter: whoever asked for the song, or started the challenge (challenge_can_judge). */
export function isTheirs(c: Challenge, userId: string | undefined): boolean {
  return userId !== undefined && (c.created_by === userId || c.request?.requester_id === userId);
}

/** Whether this person is already in it (one entry each). */
export async function fetchHasEntered(challengeId: string, userId: string): Promise<boolean> {
  return rows<{ id: string }>(await supabase.from("challenge_entries").select("id").eq("challenge_id", challengeId).eq("entrant_id", userId).limit(1)).length > 0;
}

/** The challenge built from a request, if there is one (for the request page and the board). */
export async function fetchChallengeForRequest(requestId: string): Promise<Challenge | null> {
  return check<Challenge>(await supabase.from("challenges").select(CHALLENGE_SELECT).eq("from_request_id", requestId).neq("status", "draft").maybeSingle());
}

/** Entries, winners first, then the shortlist, then newest. */
export async function fetchEntries(challengeId: string): Promise<ChallengeEntry[]> {
  const list = rows<ChallengeEntry>(await supabase.from("challenge_entries").select(ENTRY_SELECT).eq("challenge_id", challengeId).limit(500));
  return sortEntries(list);
}

export function sortEntries(list: ChallengeEntry[]): ChallengeEntry[] {
  return [...list].sort((a, b) => {
    const ra = a.winner_rank ?? 99, rb = b.winner_rank ?? 99;
    if (ra !== rb) return ra - rb;
    const sa = a.shortlisted_at ? 0 : 1, sb = b.shortlisted_at ? 0 : 1;
    if (sa !== sb) return sa - sb;
    return b.created_at.localeCompare(a.created_at);
  });
}

export async function canJudge(challengeId: string): Promise<boolean> {
  const res = await supabase.rpc("challenge_can_judge", { p_challenge: challengeId });
  if (res.error) return false;
  return Boolean(res.data);
}

export async function enterChallenge(challengeId: string, songId: string, note?: string): Promise<ChallengeEntry> {
  const res = await supabase.rpc("challenge_enter", { p_challenge: challengeId, p_song: songId, p_note: note ?? null });
  return one<ChallengeEntry>(res as { data: ChallengeEntry | null; error: unknown }, "entry");
}

export async function withdrawEntry(entryId: string): Promise<void> {
  const res = await supabase.rpc("challenge_withdraw", { p_entry: entryId });
  if (res.error) throw res.error;
}

export async function shortlistEntry(entryId: string, on: boolean): Promise<ChallengeEntry> {
  const res = await supabase.rpc("challenge_shortlist", { p_entry: entryId, p_on: on });
  return one<ChallengeEntry>(res as { data: ChallengeEntry | null; error: unknown }, "entry");
}

/** Winners in order: the first id is 1st place. Closes the challenge. */
export async function pickWinners(challengeId: string, entryIds: string[]): Promise<Challenge> {
  const res = await supabase.rpc("challenge_pick_winners", { p_challenge: challengeId, p_entries: entryIds });
  return one<Challenge>(res as { data: Challenge | null; error: unknown }, "challenge");
}

/** draft to open (admins), open to judging (judges), anything to closed (admins). */
export async function setChallengeStatus(challengeId: string, status: "open" | "judging" | "closed"): Promise<Challenge> {
  const res = await supabase.rpc("challenge_set_status", { p_challenge: challengeId, p_status: status });
  return one<Challenge>(res as { data: Challenge | null; error: unknown }, "challenge");
}

/** Admins: write a challenge by hand (id null) or edit a draft. */
export async function saveChallenge(input: { id?: string | null; title: string; brief: string; startsAt: string; endsAt: string }): Promise<Challenge> {
  const res = await supabase.rpc("challenge_save", {
    p_id: input.id ?? null,
    p_title: input.title,
    p_brief: input.brief,
    p_starts: input.startsAt,
    p_ends: input.endsAt,
  });
  return one<Challenge>(res as { data: Challenge | null; error: unknown }, "challenge");
}

/** Admins: draft next week's challenge (Monday 12 AM Central, 7 days) from the most backed open request. */
export async function draftFromTopRequest(): Promise<Challenge> {
  const res = await supabase.rpc("challenge_from_top_request");
  return one<Challenge>(res as { data: Challenge | null; error: unknown }, "challenge");
}

export async function fetchProfileBadges(profileId: string): Promise<ProfileBadge[]> {
  return rows<ProfileBadge>(await supabase.from("profile_badges").select("*").eq("profile_id", profileId).limit(50));
}

/** Current winners for the home page (last 14 days), with their songs and artists. */
export async function fetchHomeFeatures(limit = 6): Promise<HomeFeature[]> {
  const list = rows<HomeFeature>(await supabase.from("home_features").select("*").order("featured_at", { ascending: false }).order("rank").limit(limit));
  if (list.length === 0) return list;
  const songIds = [...new Set(list.map((f) => f.song_id))];
  const songs = rows<NonNullable<HomeFeature["song"]> & { owner?: HomeFeature["profile"] }>(
    await supabase.from("songs").select(`*, owner:profiles!songs_owner_id_fkey(${P})`).in("id", songIds),
  );
  const byId = new Map(songs.map((s) => [s.id, s]));
  return list.map((f) => ({ ...f, song: byId.get(f.song_id) ?? null, profile: byId.get(f.song_id)?.owner ?? null }));
}

/** How many entries each challenge has (for the list cards). */
export async function fetchEntryCounts(challengeIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!challengeIds.length) return out;
  const list = rows<{ challenge_id: string }>(await supabase.from("challenge_entries").select("challenge_id").in("challenge_id", challengeIds).limit(5000));
  for (const r of list) out.set(r.challenge_id, (out.get(r.challenge_id) ?? 0) + 1);
  return out;
}

/** The plain line about prizes, used wherever challenges are offered. */
export const CHALLENGE_PRIZE_LINE =
  "Free to enter. The prize is exposure: a winner badge on your profile, a spot on the home page and plays on Curator Picks radio. No money or credits change hands.";
