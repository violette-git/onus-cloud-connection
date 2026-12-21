/**
 * 7. Backing a request (was Chip-In): fans back a song request to show they want it made.
 * A backer can promise to stream it, share it, and add one memory or line for the artist.
 * No song tokens, no credits and no money change hands. The pledges.tokens column is forced to
 * null by the database, so never send it.
 */
import { supabase } from "../supabase";
import { PLEDGE_COLUMNS, PLEDGE_SELECT } from "../selects";
import type { Pledge, PotProgress, ProfilePoints, ReputationPoint, RequestContributor } from "../types";
import { check, rows } from "./shared";

/** Plain wording to show next to every pledge. */
export const PLEDGE_NOTE = "Backing a request shows the artist people want this song. Nobody pays anything and no Suno credits change hands. You can say you will stream it, share it, or both.";

/** Rights note shown on request pages and the request form. */
export const REQUEST_RIGHTS_NOTE =
  "Songs made from a request are for listening and sharing. They belong to the artist who made them. The requester can't use a song to make money unless the artist is on a paid Suno plan and agrees in writing.";

/** Plain explanation of reputation points. */
export const POINTS_NOTE = "Points are an ONUS-only score for filling requests. They are not money and not Suno credits, and they can't be bought, sold or traded.";

export const chipInKeys = {
  all: ["chip-in"] as const,
  progress: (requestId: string) => ["chip-in", "progress", requestId] as const,
  pledges: (requestId: string) => ["chip-in", "pledges", requestId] as const,
  myPledge: (requestId: string, userId: string | undefined) => ["chip-in", "my-pledge", requestId, userId] as const,
  contributors: (requestId: string) => ["chip-in", "contributors", requestId] as const,
  requestPoints: (requestId: string) => ["chip-in", "request-points", requestId] as const,
  profilePoints: (userId: string) => ["chip-in", "profile-points", userId] as const,
};

/** Goal, backer counts, percent and whether backing is still open. Null when the request has no backing. */
export async function getPotProgress(requestId: string): Promise<PotProgress | null> {
  return check<PotProgress>(await supabase.from("request_pot_progress").select("*").eq("request_id", requestId).maybeSingle());
}

/** Backers with memories. Visible to the requester, the request's artist and each backer (their own). */
export async function listPledges(requestId: string): Promise<Pledge[]> {
  return rows<Pledge>(
    await supabase.from("pledges").select(PLEDGE_SELECT).eq("request_id", requestId).order("created_at").overrideTypes<Pledge[], { merge: false }>(),
  );
}

export async function getMyPledge(requestId: string, userId: string): Promise<Pledge | null> {
  return check<Pledge>(
    await supabase.from("pledges").select(PLEDGE_COLUMNS).eq("request_id", requestId).eq("user_id", userId).maybeSingle().overrideTypes<Pledge, { merge: false }>(),
  );
}

/** Everyone credited on the finished song (filled when the song is delivered). */
export async function listContributors(requestId: string): Promise<RequestContributor[]> {
  return rows<RequestContributor>(
    await supabase.from("request_contributors").select("*").eq("request_id", requestId).order("created_at"),
  );
}

export interface PotInput {
  /** Whole number of backers the requester hopes for, 1 to 10000. Null or missing means no goal. */
  goalBackers?: number | null;
  deadline?: string | null;
}

export const GOAL_BACKERS_MAX = 10000;

function checkGoal(goal: number | null | undefined): void {
  if (goal === null || goal === undefined) return;
  if (!Number.isInteger(goal) || goal < 1 || goal > GOAL_BACKERS_MAX) throw new Error(`A backers goal is a whole number from 1 to ${GOAL_BACKERS_MAX.toLocaleString("en-US")}.`);
}

/** The requester opens backing on their request. */
export async function openPot(requestId: string, input: PotInput): Promise<void> {
  checkGoal(input.goalBackers);
  const { error } = await supabase.from("request_pots").insert({
    request_id: requestId,
    goal_backers: input.goalBackers ?? null,
    deadline: input.deadline ?? null,
  });
  if (error) throw error;
}

export async function updatePot(requestId: string, patch: Partial<PotInput>): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.goalBackers !== undefined) {
    checkGoal(patch.goalBackers);
    row.goal_backers = patch.goalBackers;
  }
  if (patch.deadline !== undefined) row.deadline = patch.deadline;
  const { error } = await supabase.from("request_pots").update(row).eq("request_id", requestId);
  if (error) throw error;
}

/** Stop taking backers. Cannot be reopened. */
export async function closePot(requestId: string): Promise<void> {
  const { error } = await supabase.from("request_pots").update({ closed_at: new Date().toISOString() }).eq("request_id", requestId);
  if (error) throw error;
}

/** Turn off backing while nobody has backed it yet. */
export async function deletePot(requestId: string): Promise<void> {
  const { error } = await supabase.from("request_pots").delete().eq("request_id", requestId);
  if (error) throw error;
}

export interface PledgeInput {
  willStream: boolean;
  willShare: boolean;
  memory?: string | null;
}

/** Back a request, or change how I back it, while backing is open. Signed-in people only. Never sends tokens. */
export async function savePledge(userId: string, requestId: string, input: PledgeInput): Promise<void> {
  const { error } = await supabase.from("pledges").upsert(
    {
      request_id: requestId,
      user_id: userId,
      will_stream: Boolean(input.willStream),
      will_share: Boolean(input.willShare),
      memory: input.memory?.trim() || null,
    },
    { onConflict: "request_id,user_id" },
  );
  if (error) throw error;
}

/** Stop backing while backing is open. */
export async function withdrawPledge(userId: string, requestId: string): Promise<void> {
  const { error } = await supabase.from("pledges").delete().eq("request_id", requestId).eq("user_id", userId);
  if (error) throw error;
}

/** Points the artist earned for filling this request. Empty until the request is delivered. */
export async function listRequestPoints(requestId: string): Promise<ReputationPoint[]> {
  return rows<ReputationPoint>(await supabase.from("reputation_points").select("*").eq("request_id", requestId));
}

/** A person's total points and how many requests they filled. Null when they have none yet. */
export async function getProfilePoints(userId: string): Promise<ProfilePoints | null> {
  return check<ProfilePoints>(await supabase.from("profile_points").select("*").eq("user_id", userId).maybeSingle());
}
