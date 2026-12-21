/**
 * Finding collaborators: the fixed lists and pure helpers (no network), so they can be tested with node.
 * The database twin is migration 20261221062000_onus_collab_finding.sql (collab_roles_all(), collab_tools_all(),
 * the check constraints and collab_post_matches()); keep both in step.
 */

export const COLLAB_ROLES = [
  { id: "vocalist", label: "Vocalist", blurb: "Sings the lead or harmonies" },
  { id: "lyricist", label: "Lyricist", blurb: "Writes the words" },
  { id: "producer", label: "Producer", blurb: "Shapes the beat and the sound" },
  { id: "mixer", label: "Mixer", blurb: "Balances the parts so they sit together" },
  { id: "mastering", label: "Mastering", blurb: "The final polish so it sounds right everywhere" },
  { id: "player", label: "Player", blurb: "Plays a real instrument on the track" },
  { id: "band_member", label: "Band member", blurb: "Joins for the long run" },
  { id: "cover_artist", label: "Cover artist", blurb: "Makes the cover art" },
  { id: "video_maker", label: "Video maker", blurb: "Makes a video or visualizer" },
  { id: "human_singer_for_ai_track", label: "Human singer for an AI track", blurb: "Sings a real vocal over an AI made song" },
] as const;
export type CollabRoleId = (typeof COLLAB_ROLES)[number]["id"];

export const COLLAB_TOOL_IDS = ["suno", "treblo", "flow_music", "eleven_music", "udio", "other"] as const;

export const COLLAB_SCOPES = [
  { id: "one_song", label: "One song" },
  { id: "ep", label: "An EP (a few songs)" },
  { id: "ongoing_band", label: "An ongoing band" },
] as const;

/** How people are thanked. No cash option, ever (ONUS has no money between people). */
export const COLLAB_CREDITS = [
  { id: "credit_only", label: "Credit on the song" },
  { id: "skill_swap", label: "Skill swap (I help you back)" },
  { id: "co_write_split", label: "Co-writer credit" },
] as const;

export const MAKER_LABELS = [
  { id: "human", label: "Human made" },
  { id: "ai", label: "AI made" },
  { id: "hybrid", label: "Human and AI" },
] as const;

export const ARTIST_SORTS = [
  { id: "last_active", label: "Last active" },
  { id: "newest", label: "Newest" },
  { id: "songs", label: "Most songs" },
] as const;

/** Limits that match the database checks. */
export const COLLAB_LIMITS = {
  roles: 6,
  tools: 6,
  instruments: { count: 10, length: 30 },
  influences: { count: 10, length: 40 },
  daw: 40,
  voice: 30,
  city: 60,
  savedSearches: 10,
  savedSearchName: 60,
  broadcastPeople: 20,
  broadcastsPerDay: 3,
  broadcastNote: 300,
  roomTitle: { min: 3, max: 90 },
  roomBrief: { min: 10, max: 2000 },
  takeNote: 600,
  takeLink: 500,
  takesPendingPerRoom: 5,
  takesPerDay: 30,
} as const;

/** The app calls touch_last_active() at most this often. */
export const TOUCH_EVERY_MS = 60 * 60 * 1000;

const ROLE_IDS = new Set<string>(COLLAB_ROLES.map((r) => r.id));
const TOOL_IDS = new Set<string>(COLLAB_TOOL_IDS);
const SCOPE_IDS = new Set<string>(COLLAB_SCOPES.map((s) => s.id));
const CREDIT_IDS = new Set<string>(COLLAB_CREDITS.map((c) => c.id));
const SORT_IDS = new Set<string>(ARTIST_SORTS.map((s) => s.id));

export function isCollabRole(x: unknown): x is CollabRoleId {
  return typeof x === "string" && ROLE_IDS.has(x);
}

export function roleLabel(id: string): string {
  return COLLAB_ROLES.find((r) => r.id === id)?.label ?? id.replace(/_/g, " ");
}

export function scopeLabel(id: string | null | undefined): string | null {
  return COLLAB_SCOPES.find((s) => s.id === id)?.label ?? null;
}

export function creditLabel(id: string | null | undefined): string | null {
  return COLLAB_CREDITS.find((c) => c.id === id)?.label ?? null;
}

export function makerLabel(id: string | null | undefined): string | null {
  return MAKER_LABELS.find((m) => m.id === id)?.label ?? null;
}

/** Filters as stored and passed around: only known keys, trimmed, empty dropped. */
export interface CleanFilters {
  role?: string;
  genre?: string;
  tool?: string;
  city?: string;
  scope?: string;
  credit?: string;
  available?: boolean;
  has_audio?: boolean;
  sort?: string;
}

function text(x: unknown, max: number): string | undefined {
  if (typeof x !== "string") return undefined;
  const t = x.replace(/\s+/g, " ").trim().slice(0, max);
  return t || undefined;
}

function yes(x: unknown): boolean | undefined {
  return x === true || x === "1" || x === "true" ? true : undefined;
}

export function cleanFilters(raw: Record<string, unknown> | null | undefined): CleanFilters {
  const r = raw ?? {};
  const out: CleanFilters = {};
  const role = text(r.role, 40);
  if (role && ROLE_IDS.has(role)) out.role = role;
  const genre = text(r.genre, 40);
  if (genre) out.genre = genre;
  const tool = text(r.tool, 20);
  if (tool && TOOL_IDS.has(tool)) out.tool = tool;
  const city = text(r.city, COLLAB_LIMITS.city);
  if (city) out.city = city;
  const scope = text(r.scope, 20);
  if (scope && SCOPE_IDS.has(scope)) out.scope = scope;
  const credit = text(r.credit, 20);
  if (credit && CREDIT_IDS.has(credit)) out.credit = credit;
  if (yes(r.available)) out.available = true;
  if (yes(r.has_audio)) out.has_audio = true;
  const sort = text(r.sort, 20);
  if (sort && SORT_IDS.has(sort) && sort !== "last_active") out.sort = sort;
  return out;
}

/** /find?role=vocalist&available=1 <-> filters. */
export function filtersFromSearch(params: URLSearchParams): CleanFilters {
  const raw: Record<string, string> = {};
  params.forEach((v, k) => {
    raw[k] = v;
  });
  return cleanFilters(raw);
}

export function filtersToSearch(f: CleanFilters): URLSearchParams {
  const p = new URLSearchParams();
  const c = cleanFilters(f as Record<string, unknown>);
  for (const k of ["role", "genre", "tool", "city", "scope", "credit", "sort"] as const) {
    const v = c[k];
    if (v) p.set(k, v);
  }
  if (c.available) p.set("available", "1");
  if (c.has_audio) p.set("has_audio", "1");
  return p;
}

/** A saved search alerts on new collab posts only when it has at least one post filter (same rule as the database). */
export function filtersCanAlert(f: CleanFilters): boolean {
  return Boolean(f.role || f.genre || f.tool || f.city || f.scope || f.credit);
}

/** A short name for a saved search, like "Vocalist, Pop, Birmingham". */
export function filtersName(f: CleanFilters): string {
  const parts = [f.role ? roleLabel(f.role) : null, f.genre ?? null, f.city ?? null, f.available ? "Available now" : null].filter(
    (x): x is string => Boolean(x),
  );
  return (parts.join(", ") || "Everyone").slice(0, COLLAB_LIMITS.savedSearchName);
}

/** The post fields a saved search matches on. Mirrors collab_post_matches() in the database. */
export interface MatchablePost {
  roles_wanted?: string[] | null;
  genres?: string[] | null;
  tools?: string[] | null;
  scope?: string | null;
  credit?: string | null;
  city?: string | null;
  remote_ok?: boolean | null;
}

export function postMatchesFilters(post: MatchablePost, f: CleanFilters): boolean {
  if (!filtersCanAlert(f)) return false;
  if (f.role && !(post.roles_wanted ?? []).includes(f.role)) return false;
  if (f.genre && !(post.genres ?? []).includes(f.genre)) return false;
  if (f.tool && !(post.tools ?? []).includes(f.tool)) return false;
  if (f.scope && post.scope !== f.scope) return false;
  if (f.credit && post.credit !== f.credit) return false;
  if (f.city && !(post.remote_ok ?? true) && !(post.city ?? "").toLowerCase().includes(f.city.toLowerCase())) return false;
  return true;
}

/** Trim, drop blanks and repeats (case-insensitive), cut to the database limits. */
export function cleanShortList(list: readonly string[], max: number, maxLen: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const t = raw.replace(/\s+/g, " ").trim().slice(0, maxLen);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

export function cleanRoles(list: readonly string[]): CollabRoleId[] {
  return [...new Set(list.filter(isCollabRole))].slice(0, COLLAB_LIMITS.roles);
}

export function cleanTools(list: readonly string[]): string[] {
  return [...new Set(list.filter((t) => TOOL_IDS.has(t)))].slice(0, COLLAB_LIMITS.tools);
}

/** Should the app call touch_last_active() now? At most once an hour per browser. */
export function shouldTouch(lastTouchMs: number | null, nowMs: number): boolean {
  return lastTouchMs === null || !Number.isFinite(lastTouchMs) || nowMs - lastTouchMs >= TOUCH_EVERY_MS || lastTouchMs > nowMs;
}

/** Words for "last active": "Active today", "Active 3 days ago", "Active over a month ago". */
export function lastActiveText(iso: string | null | undefined, nowMs: number): string | null {
  if (!iso) return null;
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const days = Math.floor((nowMs - at) / 86_400_000);
  if (days <= 0) return "Active today";
  if (days === 1) return "Active yesterday";
  if (days < 30) return `Active ${days} days ago`;
  return "Active over a month ago";
}

/** Take links: any https host, same rule as collab_takes.link_url. */
const TAKE_LINK = /^https:\/\/[^\s/?#]+\.[^\s/?#]+([/?#][^\s]*)?$/;
export function isTakeLink(url: string): boolean {
  const t = url.trim();
  return t.length <= COLLAB_LIMITS.takeLink && TAKE_LINK.test(t);
}

/** Uploaded take files live under collab/ in R2, same shape as collab_takes.r2_key. */
export const COLLAB_TAKE_KEY = /^collab\/[0-9a-f]{32}\.(mp3|m4a|wav)$/;
