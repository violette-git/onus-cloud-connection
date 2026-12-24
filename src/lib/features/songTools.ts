/**
 * Adding and editing a song for any AI music tool (Suno, Treblo, Google Flow Music, Eleven Music, Udio,
 * or another tool). The checks are in songToolRules.ts and mirror the database rules, so a refused
 * insert is rare; the database still has the last word (songs_link_by_tool and friends).
 */
import { supabase } from "../supabase";
import { track } from "../track";
import type { Song } from "../types";
import { songToolColumns, validateSongTool, type SongToolErrors, type SongToolFields } from "./songToolRules";

export * from "./songToolRules";

export interface NewSongInput extends SongToolFields {
  ownerId: string;
  title: string;
  description?: string | null;
  genres: string[];
  style?: string | null;
}

/** Thrown when the client checks refuse the fields; `errors` is keyed like the form fields. */
export class SongToolError extends Error {
  constructor(public errors: SongToolErrors) {
    super(Object.values(errors)[0] ?? "Check the song details.");
  }
}

/** The tool columns every song page and picker reads. */
export const SONG_TOOL_SELECT =
  "made_with, made_plan, model_version, ai_level, source_url, eleven_enterprise_license, radio_ok, provenance_status, provenance_source, provenance_checked_at";

/** Insert a song for any tool. Returns the new song's id. A 23505 error means the Suno link is already on ONUS. */
export async function insertSongForTool(input: NewSongInput): Promise<string> {
  const errors = validateSongTool(input);
  if (Object.keys(errors).length) throw new SongToolError(errors);
  const cols = songToolColumns(input);
  // Suno links are unique in the database; other tools' links are checked here (per artist).
  if (cols.source_url) {
    const dup = await supabase.from("songs").select("id").eq("owner_id", input.ownerId).eq("source_url", cols.source_url).limit(1);
    if (!dup.error && (dup.data ?? []).length) throw new SongToolError({ sourceUrl: "You already added this song to ONUS." });
  }
  const { data, error } = await supabase
    .from("songs")
    .insert({
      owner_id: input.ownerId,
      ...cols,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      genres: input.genres,
      style: input.style?.trim() || null,
    })
    .select("id")
    .single();
  if (error) throw error;
  const id = (data as { id: string }).id;
  track("song_add", { song_id: id, props: { tool: input.tool } });
  return id;
}

/**
 * Change the tool fields on an existing song (the owner's own; the table's rules check that).
 * Changing the tool clears the song's content credential result (the database does that).
 */
export async function updateSongTool(songId: string, fields: SongToolFields): Promise<Song> {
  const errors = validateSongTool(fields);
  if (Object.keys(errors).length) throw new SongToolError(errors);
  const { data, error } = await supabase.from("songs").update(songToolColumns(fields)).eq("id", songId).select("*").single();
  if (error) throw error;
  return data as Song;
}

/** Set only the AI label (the gentle prompt on the owner's songs that have none yet). */
export async function setSongAiLevel(songId: string, aiLevel: SongToolFields["aiLevel"]): Promise<void> {
  const { error } = await supabase.from("songs").update({ ai_level: aiLevel ?? null }).eq("id", songId);
  if (error) throw error;
}

/** The owner's songs with no AI label yet, newest first (for the prompt). */
export async function songsWithoutAiLevel(ownerId: string, limit = 20): Promise<Pick<Song, "id" | "title" | "made_with">[]> {
  const { data, error } = await supabase
    .from("songs")
    .select("id, title, made_with")
    .eq("owner_id", ownerId)
    .is("ai_level", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as Pick<Song, "id" | "title" | "made_with">[];
}

/**
 * After a song file is added: when the file carries its tool's content credential with a model
 * version (Suno downloads do) and the song has no model saved yet, save it. Read in this browser
 * from the file itself; nothing goes to the tool. Best effort: never throws.
 */
export async function fillModelFromFile(songId: string, file: Blob): Promise<string | null> {
  try {
    const { modelFromFile } = await import("../models");
    const model = await modelFromFile(file, "suno");
    if (!model) return null;
    // The credential is Suno's own, so the song was made with Suno: fix "another tool" and fill an empty model.
    await supabase.from("songs").update({ made_with: "suno" }).eq("id", songId).eq("made_with", "other");
    const { error } = await supabase.from("songs").update({ model_version: model }).eq("id", songId).is("model_version", null);
    return error ? null : model;
  } catch {
    return null;
  }
}
