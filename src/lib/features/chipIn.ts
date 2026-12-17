/**
 * 7. Chip-In Requests: a group pot on a song request.
 * ONUS moves no money. A pledge records the amount someone promises to put in, settled between
 * people outside ONUS, plus one memory or line for the creator.
 */
import { supabase } from "../supabase";
import { PLEDGE_SELECT } from "../selects";
import type { Pledge, PotProgress, RequestContributor } from "../types";
import { check, rows } from "./shared";

/** Plain wording to show next to every pledge amount. */
export const PLEDGE_NOTE = "A pledge is a promise. ONUS does not take, hold or send money. You settle up with each other outside ONUS.";

export const chipInKeys = {
  all: ["chip-in"] as const,
  progress: (requestId: string) => ["chip-in", "progress", requestId] as const,
  pledges: (requestId: string) => ["chip-in", "pledges", requestId] as const,
  myPledge: (requestId: string, userId: string | undefined) => ["chip-in", "my-pledge", requestId, userId] as const,
  contributors: (requestId: string) => ["chip-in", "contributors", requestId] as const,
};

/** Goal, total promised, percent and whether the pot still takes pledges. Null when the request has no pot. */
export async function getPotProgress(requestId: string): Promise<PotProgress | null> {
  return check<PotProgress>(await supabase.from("request_pot_progress").select("*").eq("request_id", requestId).maybeSingle());
}

/** Pledges with memories. Visible to the requester, the request's creator and each pledger (their own). */
export async function listPledges(requestId: string): Promise<Pledge[]> {
  return rows<Pledge>(await supabase.from("pledges").select(PLEDGE_SELECT).eq("request_id", requestId).order("created_at"));
}

export async function getMyPledge(requestId: string, userId: string): Promise<Pledge | null> {
  return check<Pledge>(await supabase.from("pledges").select("*").eq("request_id", requestId).eq("user_id", userId).maybeSingle());
}

/** Everyone credited on the finished song (filled when the song is delivered). */
export async function listContributors(requestId: string): Promise<RequestContributor[]> {
  return rows<RequestContributor>(
    await supabase.from("request_contributors").select("*").eq("request_id", requestId).order("created_at"),
  );
}

export interface PotInput {
  goalAmount: number;
  currency?: string;
  deadline?: string | null;
}

/** The requester turns their open request into a group pot. */
export async function openPot(requestId: string, input: PotInput): Promise<void> {
  const { error } = await supabase.from("request_pots").insert({
    request_id: requestId,
    goal_amount: input.goalAmount,
    currency: (input.currency ?? "USD").toUpperCase(),
    deadline: input.deadline ?? null,
  });
  if (error) throw error;
}

export async function updatePot(requestId: string, patch: Partial<PotInput>): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.goalAmount !== undefined) row.goal_amount = patch.goalAmount;
  if (patch.currency !== undefined) row.currency = patch.currency.toUpperCase();
  if (patch.deadline !== undefined) row.deadline = patch.deadline;
  const { error } = await supabase.from("request_pots").update(row).eq("request_id", requestId);
  if (error) throw error;
}

/** Stop taking pledges. Cannot be reopened. */
export async function closePot(requestId: string): Promise<void> {
  const { error } = await supabase.from("request_pots").update({ closed_at: new Date().toISOString() }).eq("request_id", requestId);
  if (error) throw error;
}

/** Remove a pot nobody has pledged to yet. */
export async function deletePot(requestId: string): Promise<void> {
  const { error } = await supabase.from("request_pots").delete().eq("request_id", requestId);
  if (error) throw error;
}

/** Add or change my pledge while the pot is open. Signed-in people only. */
export async function savePledge(userId: string, requestId: string, amount: number, memory?: string | null): Promise<void> {
  if (!(amount > 0)) throw new Error("Enter an amount above zero.");
  const { error } = await supabase
    .from("pledges")
    .upsert({ request_id: requestId, user_id: userId, amount, memory: memory?.trim() || null }, { onConflict: "request_id,user_id" });
  if (error) throw error;
}

/** Take my pledge back while the pot is open. */
export async function withdrawPledge(userId: string, requestId: string): Promise<void> {
  const { error } = await supabase.from("pledges").delete().eq("request_id", requestId).eq("user_id", userId);
  if (error) throw error;
}
