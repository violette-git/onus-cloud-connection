/**
 * The free curator queue (migration 20261221063000_onus_challenges_curators_videos.sql).
 *
 * Anyone can turn on curating for themselves (a curators row). Artists send one of their own songs
 * that can play on ONUS Radio (an active, confirmed song file and a radio-ok tool), up to 3 a week,
 * free. Curators listen and pick or pass. Picked songs, plus challenge winners, play on the Curator
 * Picks radio channel (radio_channels row 'picks', pool 'curator_picks') on the shared clock.
 * Sends, verdicts and withdrawals are RPCs; curators rows are the person's own to add or remove.
 */
import { supabase } from "../supabase";
import type { Curator, CuratorPick, CuratorQueueItem, CuratorVerdict } from "../types";
import { check, one, rows } from "./shared";

export const CURATOR_WEEKLY_SENDS = 3;
/** The radio channel fed by curator picks and challenge winners. */
export const CURATOR_CHANNEL_ID = "picks";

const P = "id,handle,display_name,avatar_url";

export const curatorKeys = {
  all: ["curators"] as const,
  list: ["curators", "list"] as const,
  me: (uid: string) => ["curators", "me", uid] as const,
  queue: (uid: string) => ["curators", "queue", uid] as const,
  sendsLeft: (uid: string) => ["curators", "sends-left", uid] as const,
  mySends: (uid: string) => ["curators", "my-sends", uid] as const,
  songPicks: (songId: string) => ["curators", "song-picks", songId] as const,
  songStatus: (songId: string) => ["curators", "song-status", songId] as const,
  radioReady: (songId: string) => ["curators", "radio-ready", songId] as const,
};

export async function fetchCurators(limit = 100): Promise<Curator[]> {
  return rows<Curator>(
    await supabase.from("curators").select(`*, profile:profiles!curators_user_id_fkey(${P})`).order("created_at", { ascending: false }).limit(limit),
  );
}

export async function fetchMyCurator(uid: string): Promise<Curator | null> {
  return check<Curator>(await supabase.from("curators").select("*").eq("user_id", uid).maybeSingle());
}

/** Turn on curating (or update your note and genres). */
export async function becomeCurator(uid: string, note: string | null, genres: string[] = []): Promise<Curator> {
  const res = await supabase
    .from("curators")
    .upsert({ user_id: uid, note: note?.trim() || null, genres: genres.slice(0, 10) }, { onConflict: "user_id" })
    .select("*")
    .single();
  return one<Curator>(res, "curator");
}

export async function stopCurating(uid: string): Promise<void> {
  const res = await supabase.from("curators").delete().eq("user_id", uid);
  if (res.error) throw res.error;
}

/** Can this song go to the curators (and onto the radio) at all? */
export async function songRadioReady(songId: string): Promise<boolean> {
  const res = await supabase.rpc("song_radio_ready", { p_song: songId });
  if (res.error) return false;
  return Boolean(res.data);
}

export async function sendsLeft(): Promise<number> {
  const res = await supabase.rpc("curator_sends_left");
  if (res.error) throw res.error;
  return Number(res.data ?? 0);
}

export async function sendToCurators(songId: string, note?: string): Promise<CuratorQueueItem> {
  const res = await supabase.rpc("curator_send", { p_song: songId, p_note: note ?? null });
  return one<CuratorQueueItem>(res as { data: CuratorQueueItem | null; error: unknown }, "queue item");
}

/** Take a song back out of the queue (it still counts toward this week's 3). */
export async function withdrawFromCurators(itemId: string): Promise<void> {
  const res = await supabase.rpc("curator_withdraw", { p_item: itemId });
  if (res.error) throw res.error;
}

/** The songs waiting for this curator: not their own, not judged by them yet, oldest first. */
export async function fetchCuratorQueue(limit = 20): Promise<CuratorQueueItem[]> {
  const list = rows<CuratorQueueItem>(await supabase.rpc("curator_queue_next", { p_limit: limit }));
  if (list.length === 0) return list;
  const songIds = [...new Set(list.map((q) => q.song_id))];
  const songs = rows<NonNullable<CuratorQueueItem["song"]> & { owner?: CuratorQueueItem["sender"] }>(
    await supabase.from("songs").select(`*, owner:profiles!songs_owner_id_fkey(${P})`).in("id", songIds),
  );
  const byId = new Map(songs.map((s) => [s.id, s]));
  return list.map((q) => ({ ...q, song: byId.get(q.song_id) ?? null, sender: byId.get(q.song_id)?.owner ?? null }));
}

/** Pick or pass. Judging again replaces your earlier verdict. */
export async function giveVerdict(itemId: string, verdict: CuratorVerdict, note?: string): Promise<CuratorPick> {
  const res = await supabase.rpc("curator_verdict", { p_item: itemId, p_verdict: verdict, p_note: note ?? null });
  return one<CuratorPick>(res as { data: CuratorPick | null; error: unknown }, "verdict");
}

/** The artist's own sends with every verdict on them (they see passes too). */
export async function fetchMySends(uid: string, limit = 30): Promise<Array<CuratorQueueItem & { picks: CuratorPick[] }>> {
  return rows<CuratorQueueItem & { picks: CuratorPick[] }>(
    await supabase
      .from("curator_queue")
      .select(`*, song:songs!curator_queue_song_id_fkey(id,title,cover_url), picks:curator_picks(*, curator:profiles!curator_picks_curator_id_fkey(${P}))`)
      .eq("sender_id", uid)
      .order("created_at", { ascending: false })
      .limit(limit),
  );
}

/** Public picks on a song ("Picked by ..." on the song page). */
export async function fetchSongPicks(songId: string): Promise<CuratorPick[]> {
  return rows<CuratorPick>(
    await supabase
      .from("curator_picks")
      .select(`*, curator:profiles!curator_picks_curator_id_fkey(${P})`)
      .eq("song_id", songId)
      .eq("verdict", "pick")
      .order("created_at", { ascending: false })
      .limit(50),
  );
}

/** The song's open queue item, for the owner's "Send to curators" button (null when not in the queue). */
export async function fetchSongQueueItem(songId: string): Promise<CuratorQueueItem | null> {
  return check<CuratorQueueItem>(
    await supabase.from("curator_queue").select("*").eq("song_id", songId).is("withdrawn_at", null).maybeSingle(),
  );
}
