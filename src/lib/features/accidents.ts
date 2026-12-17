/** 4. Happy Accident Vault: the moments the AI did something nobody asked for. */
import { supabase } from "../supabase";
import { ACCIDENT_SELECT } from "../selects";
import type { Accident, AccidentKind, AccidentVaultRow, AccidentVerdict } from "../types";
import { one, rows, uniqueIds } from "./shared";

export const ACCIDENT_KINDS: AccidentKind[] = [
  "key_change",
  "stray_ad_lib",
  "surprise_instrument",
  "genre_swerve",
  "vocal_glitch",
  "lyric_twist",
  "other",
];

export const accidentKeys = {
  all: ["accidents"] as const,
  song: (songId: string) => ["accidents", "song", songId] as const,
  vault: (filter: { kind?: AccidentKind } = {}) => ["accidents", "vault", filter] as const,
  myMeToos: (userId: string | undefined, ids: string[]) => ["accidents", "me-too", userId, uniqueIds(ids).join(",")] as const,
};

/** "1:23" or "83" to seconds; null when it is not a time. */
export function parseTimestamp(text: string): number | null {
  const t = text.trim();
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$|^(\d+):(\d{2})$|^(\d+)$/.exec(t);
  if (!m) return null;
  if (m[6] !== undefined) return Number(m[6]);
  if (m[4] !== undefined) return Number(m[4]) * 60 + Number(m[5]);
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

/** 83 to "1:23". */
export function formatSeconds(total: number): string {
  const m = Math.floor(total / 60);
  const s = Math.floor(total % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export async function listSongAccidents(songId: string): Promise<Accident[]> {
  return rows<Accident>(await supabase.from("accidents").select(ACCIDENT_SELECT).eq("song_id", songId).order("at_seconds"));
}

/** Site-wide browse, most "me too" first. */
export async function listVault(filter: { kind?: AccidentKind; limit?: number } = {}): Promise<AccidentVaultRow[]> {
  let q = supabase
    .from("accident_vault")
    .select("*")
    .order("metoo_count", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(filter.limit ?? 40);
  if (filter.kind) q = q.eq("kind", filter.kind);
  return rows<AccidentVaultRow>(await q);
}

/** Which of these accidents I said "me too" to. */
export async function fetchMyMeToos(userId: string, accidentIds: string[]): Promise<Set<string>> {
  const list = uniqueIds(accidentIds);
  if (list.length === 0) return new Set();
  const data = rows<{ accident_id: string }>(
    await supabase.from("accident_votes").select("accident_id").eq("user_id", userId).in("accident_id", list),
  );
  return new Set(data.map((r) => r.accident_id));
}

export interface AccidentInput {
  songId: string;
  atSeconds: number;
  kind: AccidentKind;
  note?: string | null;
}

export async function markAccident(userId: string, input: AccidentInput): Promise<Accident> {
  return one<Accident>(
    await supabase
      .from("accidents")
      .insert({ song_id: input.songId, marked_by: userId, at_seconds: Math.round(input.atSeconds), kind: input.kind, note: input.note?.trim() || null })
      .select(ACCIDENT_SELECT)
      .single(),
    "accident",
  );
}

/** The person who marked it can change the time, kind and note. */
export async function updateAccident(id: string, patch: { atSeconds?: number; kind?: AccidentKind; note?: string | null }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.atSeconds !== undefined) row.at_seconds = Math.round(patch.atSeconds);
  if (patch.kind !== undefined) row.kind = patch.kind;
  if (patch.note !== undefined) row.note = patch.note?.trim() || null;
  const { error } = await supabase.from("accidents").update(row).eq("id", id);
  if (error) throw error;
}

/** The marker, or the song's creator, can remove it. */
export async function deleteAccident(id: string): Promise<void> {
  const { error } = await supabase.from("accidents").delete().eq("id", id);
  if (error) throw error;
}

export async function meToo(userId: string, accidentId: string): Promise<void> {
  const { error } = await supabase.from("accident_votes").insert({ accident_id: accidentId, user_id: userId });
  if (error) throw error;
}

export async function undoMeToo(userId: string, accidentId: string): Promise<void> {
  const { error } = await supabase.from("accident_votes").delete().eq("accident_id", accidentId).eq("user_id", userId);
  if (error) throw error;
}

/** The song's creator says whether it was on purpose, and can share the prompt behind it. Pass null to clear. */
export async function setAccidentVerdict(accidentId: string, verdict: AccidentVerdict | null, promptNote?: string | null): Promise<void> {
  const { error } = await supabase.rpc("set_accident_verdict", {
    p_accident: accidentId,
    p_verdict: verdict,
    p_prompt_note: promptNote?.trim() || null,
  });
  if (error) throw error;
}
