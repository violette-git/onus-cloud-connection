/**
 * Collab rooms: an open project where people add a take (a stem or a vocal, as a link or an uploaded file),
 * the owner accepts or archives it, and accepted people get credit on the song (song_credits, no payouts).
 * Migration 20261221062000_onus_collab_finding.sql. File takes go through the worker route POST /collab/take.
 */
import { supabase } from "../supabase";
import type { CollabRoom, CollabRoomStatus, CollabTake, CollabTakeStatus, SongCredit } from "../types";
import { check, one, rows } from "./shared";
import { COLLAB_LIMITS, isCollabRole, isTakeLink } from "./collabLogic";

const P = "id,handle,display_name,avatar_url";
export const ROOM_SELECT = `*, owner:profiles!collab_rooms_owner_id_fkey(${P}), song:songs!collab_rooms_song_id_fkey(id,title)`;
export const TAKE_SELECT = `*, author:profiles!collab_takes_author_id_fkey(${P})`;
export const CREDIT_SELECT = `*, person:profiles!song_credits_person_id_fkey(${P})`;
export const CREDIT_WITH_SONG_SELECT = `*, song:songs!song_credits_song_id_fkey(id,title)`;

export const roomKeys = {
  all: ["collab-rooms"] as const,
  list: (f: { status?: CollabRoomStatus; ownerId?: string } = {}) => ["collab-rooms", "list", f] as const,
  detail: (id: string) => ["collab-rooms", "detail", id] as const,
  takes: (id: string, viewer: string | undefined) => ["collab-rooms", "takes", id, viewer] as const,
  forks: (id: string) => ["collab-rooms", "forks", id] as const,
  songCredits: (songId: string) => ["song-credits", "song", songId] as const,
  personCredits: (personId: string) => ["song-credits", "person", personId] as const,
};

export async function listRooms(f: { status?: CollabRoomStatus; ownerId?: string; limit?: number } = {}): Promise<CollabRoom[]> {
  let q = supabase.from("collab_rooms").select(ROOM_SELECT).order("updated_at", { ascending: false }).limit(f.limit ?? 30);
  if (f.status) q = q.eq("status", f.status);
  if (f.ownerId) q = q.eq("owner_id", f.ownerId);
  return rows<CollabRoom>(await q);
}

export async function getRoom(id: string): Promise<CollabRoom | null> {
  return check<CollabRoom>(await supabase.from("collab_rooms").select(ROOM_SELECT).eq("id", id).maybeSingle());
}

export async function listForks(roomId: string): Promise<CollabRoom[]> {
  return rows<CollabRoom>(
    await supabase.from("collab_rooms").select(ROOM_SELECT).eq("forked_from", roomId).order("created_at", { ascending: false }).limit(30),
  );
}

export interface RoomInput {
  title: string;
  brief: string;
  songId?: string | null;
  collabPostId?: string | null;
  allowForks: boolean;
  forkedFrom?: string | null;
}

export function roomInputError(input: RoomInput): string | null {
  const t = input.title.trim();
  const b = input.brief.trim();
  if (t.length < COLLAB_LIMITS.roomTitle.min || t.length > COLLAB_LIMITS.roomTitle.max) return "Give the room a title of 3 to 90 characters.";
  if (b.length < COLLAB_LIMITS.roomBrief.min || b.length > COLLAB_LIMITS.roomBrief.max) return "Say what you need, at least 10 characters.";
  return null;
}

export async function createRoom(ownerId: string, input: RoomInput): Promise<{ id: string }> {
  return one<{ id: string }>(
    await supabase
      .from("collab_rooms")
      .insert({
        owner_id: ownerId,
        title: input.title.trim(),
        brief: input.brief.trim(),
        song_id: input.songId || null,
        collab_post_id: input.collabPostId || null,
        allow_forks: input.allowForks,
        forked_from: input.forkedFrom || null,
      })
      .select("id")
      .single(),
    "room",
  );
}

export async function updateRoom(
  id: string,
  patch: { title?: string; brief?: string; songId?: string | null; allowForks?: boolean; status?: CollabRoomStatus },
): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if (patch.brief !== undefined) row.brief = patch.brief.trim();
  if (patch.songId !== undefined) row.song_id = patch.songId || null;
  if (patch.allowForks !== undefined) row.allow_forks = patch.allowForks;
  if (patch.status !== undefined) row.status = patch.status;
  check(await supabase.from("collab_rooms").update(row).eq("id", id));
}

export async function deleteRoom(id: string): Promise<void> {
  check(await supabase.from("collab_rooms").delete().eq("id", id));
}

/** Takes this viewer may see: accepted ones for everyone, plus their own, plus all of them for the room owner. */
export async function listTakes(roomId: string, status?: CollabTakeStatus): Promise<CollabTake[]> {
  let q = supabase.from("collab_takes").select(TAKE_SELECT).eq("room_id", roomId).order("created_at", { ascending: false }).limit(100);
  if (status) q = q.eq("status", status);
  return rows<CollabTake>(await q);
}

export function takeInputError(input: { role: string; link: string; note?: string }): string | null {
  if (!isCollabRole(input.role)) return "Pick what your take is, like Vocalist or Producer.";
  if (!isTakeLink(input.link)) return "Use a link that starts with https://";
  if ((input.note ?? "").length > COLLAB_LIMITS.takeNote) return "Keep the note under 600 characters.";
  return null;
}

export async function addLinkTake(authorId: string, roomId: string, input: { role: string; link: string; note?: string }): Promise<CollabTake> {
  return one<CollabTake>(
    await supabase
      .from("collab_takes")
      .insert({ room_id: roomId, author_id: authorId, role: input.role, link_url: input.link.trim(), note: input.note?.trim() || null })
      .select(TAKE_SELECT)
      .single(),
    "take",
  );
}

/** Room owner only. Accepting credits the take's author on the room's song (when it has one). */
export async function decideTake(takeId: string, status: "accepted" | "archived"): Promise<CollabTake> {
  return one<CollabTake>(await supabase.rpc("collab_take_decide", { p_take: takeId, p_status: status }), "take");
}

/** Take author removes a pending link take. File takes go through the worker (POST /collab/take-remove). */
export async function withdrawLinkTake(takeId: string): Promise<void> {
  check(await supabase.from("collab_takes").delete().eq("id", takeId));
}

export async function listSongCredits(songId: string): Promise<SongCredit[]> {
  return rows<SongCredit>(await supabase.from("song_credits").select(CREDIT_SELECT).eq("song_id", songId).order("created_at"));
}

export async function listPersonCredits(personId: string): Promise<SongCredit[]> {
  return rows<SongCredit>(
    await supabase.from("song_credits").select(CREDIT_WITH_SONG_SELECT).eq("person_id", personId).order("created_at", { ascending: false }).limit(100),
  );
}

/** A credited person removes their own credit. */
export async function removeMyCredit(creditId: string): Promise<void> {
  check(await supabase.from("song_credits").delete().eq("id", creditId));
}

/** Where a take's audio plays from: its link, or the worker's audio route for an uploaded file. */
export function takeAudioUrl(take: Pick<CollabTake, "link_url" | "r2_key">): string | null {
  if (take.link_url) return take.link_url;
  if (take.r2_key) return `/collab/audio/${take.r2_key.replace(/^collab\//, "")}`;
  return null;
}
