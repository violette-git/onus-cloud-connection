/** 1. Family Tree: song lineage across creators. */
import { supabase } from "../supabase";
import { SONG_LINK_SELECT } from "../selects";
import type { FamilyEdge, SongLink, SongLinkKind, SongLinkStatus } from "../types";
import { one, rows } from "./shared";

export const familyTreeKeys = {
  all: ["family-tree"] as const,
  family: (songId: string, depth = 4) => ["family-tree", "family", songId, depth] as const,
  links: (songId: string) => ["family-tree", "links", songId] as const,
  waitingOnMe: (userId: string | undefined) => ["family-tree", "waiting", userId] as const,
};

/** Ancestors (generation below 0) and descendants (above 0). Confirmed links for everyone; pending ones only for the two creators. */
export async function fetchSongFamily(songId: string, depth = 4): Promise<FamilyEdge[]> {
  return rows<FamilyEdge>(await supabase.rpc("song_family", { p_song: songId, p_depth: depth }));
}

/** Group family edges by generation, nearest first: [{ generation: -1, edges }, ...]. */
export function groupByGeneration(edges: FamilyEdge[]): Array<{ generation: number; edges: FamilyEdge[] }> {
  const map = new Map<number, FamilyEdge[]>();
  for (const e of edges) map.set(e.generation, [...(map.get(e.generation) ?? []), e]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([generation, list]) => ({ generation, edges: list }));
}

/** Direct parents and children of one song, with both songs embedded. */
export async function fetchSongLinks(songId: string): Promise<SongLink[]> {
  return rows<SongLink>(
    await supabase
      .from("song_links")
      .select(SONG_LINK_SELECT)
      .or(`child_song_id.eq.${songId},parent_song_id.eq.${songId}`)
      .neq("status", "declined")
      .order("created_at", { ascending: false }),
  );
}

/** Links other creators proposed to one of my songs that still wait for my answer. */
export async function fetchLinksWaitingOnMe(userId: string): Promise<SongLink[]> {
  return rows<SongLink>(
    await supabase
      .from("song_links")
      .select(SONG_LINK_SELECT)
      .eq("status", "pending")
      .neq("created_by", userId)
      .order("created_at", { ascending: false }),
  );
}

export interface ProposeLinkInput {
  childSongId: string;
  /** An ONUS song, or ... */
  parentSongId?: string | null;
  /** ... a suno.com/song link (matched to an ONUS song automatically when one exists). */
  parentSunoUrl?: string | null;
  kind: SongLinkKind;
  requestId?: string | null;
  collabId?: string | null;
  note?: string | null;
}

/** The child song's creator names a parent. Pending until the parent's creator answers (outside Suno songs and your own songs are confirmed at once). */
export async function proposeSongLink(userId: string, input: ProposeLinkInput): Promise<SongLink> {
  return one<SongLink>(
    await supabase
      .from("song_links")
      .insert({
        child_song_id: input.childSongId,
        parent_song_id: input.parentSongId ?? null,
        parent_suno_url: input.parentSongId ? null : input.parentSunoUrl?.trim() || null,
        kind: input.kind,
        request_id: input.requestId ?? null,
        collab_id: input.collabId ?? null,
        note: input.note?.trim() || null,
        created_by: userId,
      })
      .select(SONG_LINK_SELECT)
      .single(),
    "link",
  );
}

/** The parent song's creator confirms or declines a pending link. */
export async function respondToSongLink(linkId: string, accept: boolean): Promise<SongLinkStatus> {
  const { data, error } = await supabase.rpc("respond_song_link", { p_link: linkId, p_accept: accept });
  if (error) throw error;
  return data as SongLinkStatus;
}

/** The child's creator unlinks, or the parent's creator removes the link. */
export async function removeSongLink(linkId: string): Promise<void> {
  const { error } = await supabase.from("song_links").delete().eq("id", linkId);
  if (error) throw error;
}
