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

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to add a take.");
  return token;
}

export interface FileTakeUpload {
  roomId: string;
  role: string;
  note?: string;
  file: File;
  durationMs: number | null;
  onProgress?: (fraction: number) => void;
}

/** Sends an audio file as a take through the worker (POST /collab/take). The take starts as waiting. */
export async function uploadFileTake(u: FileTakeUpload): Promise<CollabTake> {
  if (!isCollabRole(u.role)) throw new Error("Pick what your take is, like Vocalist or Producer.");
  const note = (u.note ?? "").trim();
  if (note.length > COLLAB_LIMITS.takeNote) throw new Error("Keep the note under 600 characters.");
  const token = await accessToken();
  const params = new URLSearchParams({ room: u.roomId, role: u.role });
  if (u.durationMs) params.set("duration_ms", String(Math.round(u.durationMs)));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/collab/take?${params.toString()}`);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.setRequestHeader("accept", "application/json");
    if (note) xhr.setRequestHeader("x-take-note", encodeURIComponent(note));
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) u.onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new Error("The upload stopped. Check your connection and try again."));
    xhr.onload = () => {
      let res: { error?: string; take?: CollabTake } = {};
      try {
        res = JSON.parse(xhr.responseText) as typeof res;
      } catch {
        res = {};
      }
      if (xhr.status >= 200 && xhr.status < 300 && res.take) resolve(res.take);
      else reject(new Error(res.error ?? (xhr.status === 404 ? "File takes are not switched on yet. Add your take as a link." : "ONUS could not add your take just now. Try again in a minute.")));
    };
    xhr.send(u.file);
  });
}

/** The author removes a waiting take that has a file (the worker deletes the file too). */
export async function removeFileTake(takeId: string): Promise<void> {
  const token = await accessToken();
  const res = await fetch(`/collab/take-remove?take=${encodeURIComponent(takeId)}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, accept: "application/json" },
  });
  if (!res.ok) {
    let msg = "ONUS could not remove your take just now. Try again in a minute.";
    try {
      msg = ((await res.json()) as { error?: string }).error ?? msg;
    } catch {
      /* keep the plain message */
    }
    throw new Error(msg);
  }
}

/** Remove a waiting take of yours, link or file. */
export async function withdrawTake(take: Pick<CollabTake, "id" | "r2_key">): Promise<void> {
  if (take.r2_key) await removeFileTake(take.id);
  else await withdrawLinkTake(take.id);
}

/**
 * A waiting or archived take file plays only for its author and the room owner, so the browser fetches it
 * with the sign-in and plays a local copy. Returns an object URL; revoke it when done.
 */
export async function loadPrivateTakeAudio(take: Pick<CollabTake, "r2_key">): Promise<string> {
  const url = takeAudioUrl({ link_url: null, r2_key: take.r2_key });
  if (!url) throw new Error("This take has no file.");
  const token = await accessToken();
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error("This take could not be loaded just now.");
  return URL.createObjectURL(await res.blob());
}
