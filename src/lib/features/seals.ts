/** 6. Sealed Song: a gift song that only the recipient's link opens, with an optional unlock date. */
import { supabase } from "../supabase";
import type { Seal, SealReaction, SealStage, SealView } from "../types";
import { check, one, rows } from "./shared";

export const sealKeys = {
  all: ["seals"] as const,
  mine: (userId: string | undefined) => ["seals", "mine", userId] as const,
  detail: (id: string) => ["seals", "detail", id] as const,
  open: (token: string, stage: SealStage) => ["seals", "open", token, stage] as const,
  reactions: (creatorId: string) => ["seals", "reactions", creatorId] as const,
};

/** App path of the recipient page for a token. */
export function sealPath(token: string): string {
  return `/sealed/${encodeURIComponent(token)}`;
}

/** The creator's own seals, newest first (includes each token for sharing). */
export async function listMySeals(userId: string): Promise<Seal[]> {
  return rows<Seal>(await supabase.from("seals").select("*").eq("creator_id", userId).order("created_at", { ascending: false }));
}

export async function getSeal(id: string): Promise<Seal | null> {
  return check<Seal>(await supabase.from("seals").select("*").eq("id", id).maybeSingle());
}

/**
 * What the recipient's link may show right now (works signed out). Before the unlock date only the
 * names and the date come back. Stage 1 = title and message, 2 = plus a lyric line, 3 = plus the song.
 * Null when the link does not match a seal.
 */
export async function openSeal(token: string, stage: SealStage = 1): Promise<SealView | null> {
  const data = rows<SealView>(await supabase.rpc("open_seal", { p_token: token, p_stage: stage }));
  return data[0] ?? null;
}

/** The recipient's one-tap reaction. They choose whether the creator may show it on their profile. */
export async function reactToSeal(token: string, reaction: string, opts: { fromName?: string | null; showOnProfile?: boolean } = {}): Promise<void> {
  const { error } = await supabase.rpc("react_to_seal", {
    p_token: token,
    p_reaction: reaction.trim(),
    p_from_name: opts.fromName?.trim() || null,
    p_show_on_profile: opts.showOnProfile ?? false,
  });
  if (error) throw error;
}

export interface SealInput {
  recipientName: string;
  title: string;
  sunoUrl: string;
  lyricLine?: string | null;
  message?: string | null;
  unlockAt?: string | null;
  /** A request you are the creator on. */
  requestId?: string | null;
}

function sealRow(input: Partial<SealInput>) {
  const row: Record<string, unknown> = {};
  if (input.recipientName !== undefined) row.recipient_name = input.recipientName.trim();
  if (input.title !== undefined) row.title = input.title.trim();
  if (input.sunoUrl !== undefined) row.suno_url = input.sunoUrl.trim();
  if (input.lyricLine !== undefined) row.lyric_line = input.lyricLine?.trim() || null;
  if (input.message !== undefined) row.message = input.message?.trim() || null;
  if (input.unlockAt !== undefined) row.unlock_at = input.unlockAt;
  if (input.requestId !== undefined) row.request_id = input.requestId;
  return row;
}

/** The server makes the secret link token; it comes back on the returned seal. */
export async function createSeal(userId: string, input: SealInput): Promise<Seal> {
  return one<Seal>(await supabase.from("seals").insert({ ...sealRow(input), creator_id: userId }).select("*").single(), "seal");
}

export async function updateSeal(id: string, patch: Partial<SealInput>): Promise<Seal> {
  return one<Seal>(await supabase.from("seals").update(sealRow(patch)).eq("id", id).select("*").single(), "seal");
}

export async function deleteSeal(id: string): Promise<void> {
  const { error } = await supabase.from("seals").delete().eq("id", id);
  if (error) throw error;
}

/** Make a new secret link; the old one stops working. Returns the new token. */
export async function rotateSealLink(id: string): Promise<string> {
  const { data, error } = await supabase.rpc("rotate_seal_link", { p_seal: id });
  if (error) throw error;
  return data as string;
}

/** Reactions for a creator: all of them for the creator, only the permitted ones for everyone else. */
export async function listSealReactions(creatorId: string): Promise<SealReaction[]> {
  return rows<SealReaction>(
    await supabase.from("seal_reactions").select("*").eq("creator_id", creatorId).order("created_at", { ascending: false }),
  );
}

/** The creator can take a reaction off their profile (but cannot put one on). */
export async function hideSealReaction(sealId: string): Promise<void> {
  const { error } = await supabase.from("seal_reactions").update({ show_on_profile: false }).eq("seal_id", sealId);
  if (error) throw error;
}
