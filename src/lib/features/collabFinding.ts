/**
 * Finding collaborators: "looking for" posts, collaborator profile fields, artist search (/find),
 * saved searches with alerts, "Ask all matches" and blocks. Migration 20261221062000_onus_collab_finding.sql.
 */
import { supabase } from "../supabase";
import { COLLAB_SELECT } from "../selects";
import type {
  ArtistCard,
  Block,
  CollabBroadcast,
  CollabBroadcastPreview,
  CollabCredit,
  CollabPost,
  CollabPostLookingFor,
  CollabRole,
  CollabScope,
  FindFilters,
  ProfileCollabExtras,
  SavedSearch,
} from "../types";
import { check, one, rows } from "./shared";
import {
  COLLAB_LIMITS,
  cleanFilters,
  cleanRoles,
  cleanShortList,
  cleanTools,
  shouldTouch,
  type CleanFilters,
} from "./collabLogic";

export * from "./collabLogic";

export type LookingForPost = CollabPost & CollabPostLookingFor;

export const collabFindKeys = {
  all: ["collab-find"] as const,
  posts: (f: CleanFilters) => ["collabs", "looking-for", f] as const,
  artists: (f: CleanFilters, page: number) => ["collab-find", "artists", f, page] as const,
  saved: (userId: string | undefined) => ["collab-find", "saved", userId] as const,
  broadcast: (postId: string) => ["collab-find", "broadcast", postId] as const,
  blocks: (userId: string | undefined) => ["collab-find", "blocks", userId] as const,
};

/* ------------------------------------------------------------------ looking for posts */

/** Collab posts for the board, filtered by the new columns. Old posts (no roles) show only with no role filter. */
export async function listLookingForPosts(
  f: CleanFilters & { status?: "open" | "closed"; limit?: number; before?: string; remoteOnly?: boolean } = {},
): Promise<LookingForPost[]> {
  const c = cleanFilters(f as Record<string, unknown>);
  let q = supabase
    .from("collab_posts")
    .select(COLLAB_SELECT)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(f.limit ?? 30, 1), 60));
  q = q.eq("status", f.status ?? "open");
  if (f.before) q = q.lt("created_at", f.before);
  if (c.role) q = q.contains("roles_wanted", [c.role]);
  if (c.genre) q = q.contains("genres", [c.genre]);
  if (c.tool) q = q.contains("tools", [c.tool]);
  if (c.scope) q = q.eq("scope", c.scope);
  if (c.credit) q = q.eq("credit", c.credit);
  if (f.remoteOnly) q = q.eq("remote_ok", true);
  if (c.city) {
    const like = c.city.replace(/[\\%_,()]/g, " ").trim();
    if (like) q = q.or(`remote_ok.eq.true,city.ilike.*${like}*`);
  }
  return rows<LookingForPost>(await q);
}

export interface LookingForInput {
  title: string;
  description: string;
  /** Older free-text needs (Vocals, Lyrics, ...). Still saved so older screens keep working. */
  lookingFor: string[];
  genres: string[];
  sunoUrl?: string | null;
  rolesWanted: string[];
  remoteOk: boolean;
  city?: string | null;
  scope?: CollabScope | null;
  credit?: CollabCredit | null;
  tools: string[];
  songId?: string | null;
}

function lookingForRow(input: LookingForInput) {
  const city = input.city?.replace(/\s+/g, " ").trim().slice(0, COLLAB_LIMITS.city) || null;
  return {
    title: input.title.trim(),
    description: input.description.trim(),
    looking_for: input.lookingFor,
    genres: input.genres,
    suno_url: input.sunoUrl?.trim() || null,
    roles_wanted: cleanRoles(input.rolesWanted),
    remote_ok: input.remoteOk,
    city,
    scope: input.scope ?? null,
    credit: input.credit ?? null,
    tools: cleanTools(input.tools),
    song_id: input.songId || null,
  };
}

export async function createLookingForPost(authorId: string, input: LookingForInput): Promise<{ id: string }> {
  return one<{ id: string }>(
    await supabase.from("collab_posts").insert({ author_id: authorId, ...lookingForRow(input) }).select("id").single(),
    "collab post",
  );
}

export async function updateLookingForPost(postId: string, input: LookingForInput): Promise<void> {
  check(await supabase.from("collab_posts").update(lookingForRow(input)).eq("id", postId));
}

/* ------------------------------------------------------------------ profile fields */

export interface CollabProfileInput {
  roles: string[];
  instruments: string[];
  influences: string[];
  availableNow: boolean;
  daw: string;
  aiTools: string[];
  makerLabel: "human" | "ai" | "hybrid" | null;
  voiceType: string;
  voiceRange: string;
}

const short = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max) || null;

export function collabProfileRow(input: CollabProfileInput): Required<Omit<ProfileCollabExtras, "last_active_at">> {
  return {
    roles: cleanRoles(input.roles) as CollabRole[],
    instruments: cleanShortList(input.instruments, COLLAB_LIMITS.instruments.count, COLLAB_LIMITS.instruments.length),
    influences: cleanShortList(input.influences, COLLAB_LIMITS.influences.count, COLLAB_LIMITS.influences.length),
    available_now: input.availableNow,
    daw: short(input.daw, COLLAB_LIMITS.daw),
    ai_tools: cleanTools(input.aiTools),
    maker_label: input.makerLabel,
    voice_type: short(input.voiceType, COLLAB_LIMITS.voice),
    voice_range: short(input.voiceRange, COLLAB_LIMITS.voice),
  };
}

export async function saveCollabProfile(userId: string, input: CollabProfileInput): Promise<void> {
  check(await supabase.from("profiles").update(collabProfileRow(input)).eq("id", userId));
}

export async function setAvailableNow(userId: string, available: boolean): Promise<void> {
  check(await supabase.from("profiles").update({ available_now: available }).eq("id", userId));
}

const TOUCH_KEY = "onus:last-active-touch";

/** Stamp "last active" at most once an hour from this browser. Never throws (best effort). */
export async function touchLastActive(now: number = Date.now()): Promise<void> {
  if (typeof window === "undefined") return;
  let last: number | null = null;
  try {
    const raw = window.localStorage.getItem(TOUCH_KEY);
    last = raw ? Number(raw) : null;
  } catch {
    last = null;
  }
  if (!shouldTouch(last, now)) return;
  try {
    window.localStorage.setItem(TOUCH_KEY, String(now));
  } catch {
    /* private mode: the database still skips writes within the hour */
  }
  try {
    await supabase.rpc("touch_last_active");
  } catch {
    /* best effort */
  }
}

/* ------------------------------------------------------------------ artist search */

export const ARTIST_PAGE = 24;

export async function searchArtists(f: FindFilters | CleanFilters, page = 0): Promise<ArtistCard[]> {
  const c = cleanFilters(f as Record<string, unknown>);
  return rows<ArtistCard>(
    await supabase.rpc("artist_search", {
      p_role: c.role ?? null,
      p_genre: c.genre ?? null,
      p_tool: c.tool ?? null,
      p_city: c.city ?? null,
      p_available: c.available ?? null,
      p_has_audio: c.has_audio ?? null,
      p_sort: c.sort ?? "last_active",
      p_limit: ARTIST_PAGE,
      p_offset: Math.max(0, page) * ARTIST_PAGE,
    }),
  );
}

/* ------------------------------------------------------------------ saved searches */

export async function listSavedSearches(userId: string): Promise<SavedSearch[]> {
  return rows<SavedSearch>(
    await supabase.from("saved_searches").select("*").eq("owner_id", userId).order("created_at", { ascending: false }),
  );
}

export async function saveSearch(userId: string, name: string, filters: FindFilters | CleanFilters, alerts = true): Promise<SavedSearch> {
  const n = name.replace(/\s+/g, " ").trim().slice(0, COLLAB_LIMITS.savedSearchName) || "My search";
  return one<SavedSearch>(
    await supabase
      .from("saved_searches")
      .insert({ owner_id: userId, name: n, filters: cleanFilters(filters as Record<string, unknown>), alerts })
      .select("*")
      .single(),
    "saved search",
  );
}

export async function updateSavedSearch(id: string, patch: { name?: string; alerts?: boolean; filters?: FindFilters }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.name !== undefined) row.name = patch.name.replace(/\s+/g, " ").trim().slice(0, COLLAB_LIMITS.savedSearchName);
  if (patch.alerts !== undefined) row.alerts = patch.alerts;
  if (patch.filters !== undefined) row.filters = cleanFilters(patch.filters as Record<string, unknown>);
  check(await supabase.from("saved_searches").update(row).eq("id", id));
}

export async function deleteSavedSearch(id: string): Promise<void> {
  check(await supabase.from("saved_searches").delete().eq("id", id));
}

/* ------------------------------------------------------------------ ask all matches */

export async function broadcastPreview(postId: string): Promise<CollabBroadcastPreview> {
  return one<CollabBroadcastPreview>(await supabase.rpc("collab_broadcast_preview", { p_post: postId }), "preview");
}

/** One message to each available match (up to 20), once per post, 3 posts a day. */
export async function broadcastToMatches(postId: string, note?: string): Promise<CollabBroadcast> {
  const n = note?.trim().slice(0, COLLAB_LIMITS.broadcastNote) || null;
  return one<CollabBroadcast>(await supabase.rpc("collab_broadcast", { p_post: postId, p_note: n }), "ask");
}

export async function getBroadcast(postId: string): Promise<CollabBroadcast | null> {
  return check<CollabBroadcast>(await supabase.from("collab_broadcasts").select("*").eq("post_id", postId).maybeSingle());
}

/* ------------------------------------------------------------------ blocks */

export async function listBlocks(userId: string): Promise<Block[]> {
  return rows<Block>(await supabase.from("blocks").select("*").eq("blocker_id", userId).order("created_at", { ascending: false }));
}

export async function blockPerson(userId: string, otherId: string): Promise<void> {
  check(await supabase.from("blocks").upsert({ blocker_id: userId, blocked_id: otherId }, { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true }));
}

export async function unblockPerson(userId: string, otherId: string): Promise<void> {
  check(await supabase.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", otherId));
}
