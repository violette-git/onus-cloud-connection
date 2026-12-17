/** 5. Prompt Detective: guess the hidden style prompt. */
import { supabase } from "../supabase";
import { CASE_SELECT } from "../selects";
import type { CaseStatus, DetectiveCase, DetectiveGuess, DetectiveScore, DetectiveSecret } from "../types";
import { check, rows } from "./shared";

export const detectiveKeys = {
  all: ["detective"] as const,
  list: (filter: { status?: CaseStatus; creatorId?: string } = {}) => ["detective", "list", filter] as const,
  detail: (id: string) => ["detective", "detail", id] as const,
  secret: (id: string) => ["detective", "secret", id] as const,
  myGuess: (id: string, userId: string | undefined) => ["detective", "my-guess", id, userId] as const,
  scores: (id: string) => ["detective", "scores", id] as const,
};

/** True once the reveal time has passed (the server may not have flipped the status yet). */
export function isRevealDue(c: Pick<DetectiveCase, "status" | "reveal_at">, now = Date.now()): boolean {
  return c.status === "revealed" || new Date(c.reveal_at).getTime() <= now;
}

/** Tags as the server compares them: trimmed, lower case, no blanks or repeats. */
export function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].sort();
}

export async function listCases(filter: { status?: CaseStatus; creatorId?: string; limit?: number } = {}): Promise<DetectiveCase[]> {
  let q = supabase.from("detective_cases").select(CASE_SELECT).order("created_at", { ascending: false }).limit(filter.limit ?? 30);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.creatorId) q = q.eq("creator_id", filter.creatorId);
  return rows<DetectiveCase>(await q);
}

export async function getCase(id: string): Promise<DetectiveCase | null> {
  return check<DetectiveCase>(await supabase.from("detective_cases").select(CASE_SELECT).eq("id", id).maybeSingle());
}

/** The true prompt. Null for everyone but the creator until the reveal time. */
export async function getCaseSecret(caseId: string): Promise<DetectiveSecret | null> {
  return check<DetectiveSecret>(await supabase.from("detective_case_secrets").select("*").eq("case_id", caseId).maybeSingle());
}

export async function getMyGuess(caseId: string, userId: string): Promise<DetectiveGuess | null> {
  return check<DetectiveGuess>(
    await supabase.from("detective_guesses").select("*").eq("case_id", caseId).eq("guesser_id", userId).maybeSingle(),
  );
}

/** Top detectives first. Empty until the reveal. */
export async function listScores(caseId: string): Promise<DetectiveScore[]> {
  return rows<DetectiveScore>(
    await supabase
      .from("detective_scores")
      .select("*")
      .eq("case_id", caseId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true }),
  );
}

export interface CaseInput {
  title: string;
  revealAt: string;
  trueTags: string[];
  trueStylePrompt?: string | null;
  /** One of your songs, or ... */
  songId?: string | null;
  /** ... a suno.com/song link. */
  sunoUrl?: string | null;
}

/** Open a case with its hidden prompt in one step. Returns the case id. */
export async function createCase(input: CaseInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_detective_case", {
    p_title: input.title.trim(),
    p_reveal_at: input.revealAt,
    p_true_tags: input.trueTags,
    p_suno_url: input.songId ? null : input.sunoUrl?.trim() || null,
    p_song_id: input.songId ?? null,
    p_true_prompt: input.trueStylePrompt?.trim() || null,
  });
  if (error) throw error;
  return data as string;
}

/** Change the title or push the reveal later (before the reveal only). */
export async function updateCase(id: string, patch: { title?: string; revealAt?: string }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if (patch.revealAt !== undefined) row.reveal_at = patch.revealAt;
  const { error } = await supabase.from("detective_cases").update(row).eq("id", id);
  if (error) throw error;
}

/** Fix the true prompt; allowed only before anyone has guessed. */
export async function updateCaseSecret(caseId: string, trueTags: string[], trueStylePrompt?: string | null): Promise<void> {
  const { error } = await supabase
    .from("detective_case_secrets")
    .update({ true_tags: normalizeTags(trueTags), true_prompt: trueStylePrompt?.trim() || null })
    .eq("case_id", caseId);
  if (error) throw error;
}

export async function deleteCase(id: string): Promise<void> {
  const { error } = await supabase.from("detective_cases").delete().eq("id", id);
  if (error) throw error;
}

/** Make or change your guess before the reveal. The creator cannot guess. */
export async function submitGuess(userId: string, caseId: string, tags: string[]): Promise<void> {
  const { error } = await supabase
    .from("detective_guesses")
    .upsert({ case_id: caseId, guesser_id: userId, tags: normalizeTags(tags) }, { onConflict: "case_id,guesser_id" });
  if (error) throw error;
}

export async function withdrawGuess(userId: string, caseId: string): Promise<void> {
  const { error } = await supabase.from("detective_guesses").delete().eq("case_id", caseId).eq("guesser_id", userId);
  if (error) throw error;
}

/** After the reveal time anyone signed in can flip the case (sends the notifications); the creator can reveal early. */
export async function revealCase(caseId: string): Promise<void> {
  const { error } = await supabase.rpc("reveal_detective_case", { p_case: caseId });
  if (error) throw error;
}
