/**
 * ONUS owner admin console: types, fetchers, query keys and mutations for the admin_* RPCs
 * (contract: /mnt/project-files/onus-admin/CONTRACT.md, migration 20261221200000_onus_admin_console.sql).
 *
 * Privacy: every read here is an aggregate or a count. There is no per-person listening history.
 *
 * Demo builds: when the build sets VITE_ADMIN_DEMO=1, every admin read and write is answered by
 * scripts/mock-admin.mjs (clearly labeled "Demo") instead of Supabase, so a private preview can be
 * screenshotted. In normal builds ADMIN_DEMO is the constant false, so the demo branch and its chunk
 * are dropped by the bundler and cannot run.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../supabase";
import { removeMemberPicture, removeSongCover, type PictureKind } from "./pictures";
import { safeCoverUrl } from "../cover";
import { fetchRadioSettings, fetchStreamNow, setRadioStream, type RadioSettings, type StreamNow } from "./radioStream";
import { genreSetArgs, inWindow, memberMatches, type GenreMode, type PreviousGenres, type WindowFilter } from "./adminLogic";

export const ADMIN_DEMO: boolean = import.meta.env.VITE_ADMIN_DEMO === "1";

/* ---------------- types ---------------- */

export type AdminRole = "owner" | "moderator" | "curator";
export type AdminCap =
  | "overview"
  | "moderate"
  | "users"
  | "ban"
  | "songs"
  | "audit"
  | "errors"
  | "health"
  | "provenance"
  | "analytics"
  | "listeners"
  | "radio"
  | "flags"
  | "roles"
  | "emails";

export interface AdminWhoami {
  role: AdminRole | null;
  caps: AdminCap[];
  handle: string | null;
}

export interface OverviewKpis {
  members: number;
  members_7d: number;
  songs: number;
  songs_7d: number;
  files: number;
  files_7d: number;
  listeners_now: number;
  plays_24h: number;
  listen_minutes_24h: number;
  open_reports: number;
  open_errors: number;
  provenance_waiting: number;
}
export interface OverviewDay {
  day: string;
  signups: number;
  songs: number;
  plays: number;
  listen_minutes: number;
}
export interface RecentItem {
  at: string;
  kind: "signup" | "song" | "file";
  label: string;
  handle: string | null;
  /** Not in admin_overview yet: when present the item links straight to the song or member. */
  song_id?: string | null;
  user_id?: string | null;
}
export interface AdminOverview {
  kpis: OverviewKpis;
  series: OverviewDay[];
  recent: RecentItem[];
}

export interface AnalyticsDay {
  day: string;
  page_views: number;
  visitors: number;
  song_plays: number;
  radio_minutes: number;
  signups: number;
  songs: number;
  likes: number;
}
export interface FunnelStep {
  step: string;
  n: number;
}
export interface RetentionCohort {
  cohort_week: string;
  size: number;
  /** Percent of the cohort active in week 0..7 after signup; null where the week has not happened yet. */
  weeks: Array<number | null>;
}
export interface AdminAnalytics {
  days: number;
  series: AnalyticsDay[];
  funnel: FunnelStep[];
  retention: RetentionCohort[];
  top_songs: Array<{ song_id: string; title: string; handle: string | null; plays: number }>;
  top_pages: Array<{ path: string; views: number }>;
  sources: Array<{ ref: string | null; visits: number }>;
}

/** admin_signup_sources: answers to "How did you find ONUS?" (optional at sign-up). */
export interface SignupSources {
  members_all: number;
  members_30d: number;
  answered_all: number;
  answered_30d: number;
  counts: Array<{ found_via: string; all_time: number; last_30d: number }>;
  other_answers: Array<{ text: string; n: number }>;
}

export interface ListenerChannel {
  channel_id: string;
  name: string;
  listeners_now: number;
  minutes_today: number;
  sessions_7d: number;
  avg_session_min_7d: number;
  peak_7d: number;
}
export interface AdminListeners {
  channels: ListenerChannel[];
  total_now: number;
  hourly: Array<{ hour: string; listeners: number }>;
}

export type ModStatus = "open" | "dismissed" | "actioned";
export type ModKind = "song" | "comment" | "post" | "profile" | "chat" | "radio_track" | "other";
export type ModAction = "dismiss" | "hide" | "unhide" | "remove_file";
export interface ModItem {
  kind: ModKind;
  target_id: string;
  report_count: number;
  reasons: string[];
  first_at: string;
  last_at: string;
  preview: string | null;
  author_id: string | null;
  author_handle: string | null;
  hidden: boolean;
  status: ModStatus;
  /** What was reported when kind is "other", like swap_review. */
  target_type?: string;
}

export type ProvenanceDecision = "approve" | "reject" | "reset";
export interface ProvenanceItem {
  song_id: string;
  title: string;
  handle: string | null;
  made_with: string | null;
  made_plan: string | null;
  model_version: string | null;
  ai_level: string | null;
  radio_ok: boolean;
  provenance_status: string | null;
  provenance_source: string | null;
  file_id: string | null;
  file_status: string | null;
  rights_confirmed_at: string | null;
  stream_license_at: string | null;
  created_at: string;
  blockers: string[];
}

export type SongFilter = "all" | "hidden" | "on_radio" | "has_file" | "no_file";
export interface AdminSongRow {
  id: string;
  title: string;
  handle: string | null;
  owner_id: string;
  created_at: string;
  made_with: string | null;
  made_plan: string | null;
  ai_level: string | null;
  radio_ok: boolean;
  provenance_status: string | null;
  has_file: boolean;
  file_status: string | null;
  plays_30d: number;
  likes: number;
  hidden_at: string | null;
}
export interface AdminSongs {
  total: number;
  rows: AdminSongRow[];
}

/** One song's admin page (admin_song_detail, migration 20261221210000_onus_admin_song_detail.sql). */
export interface AdminSongFacts extends AdminSongRow {
  model_version: string | null;
  provenance_source: string | null;
  provenance_checked_at: string | null;
  suno_url: string | null;
  source_url: string | null;
  hidden_reason: string | null;
  on_radio_now: boolean | null;
  comments: number | null;
}
export interface AdminSongFile {
  id: string;
  status: string;
  on_radio: boolean | null;
  rights_confirmed_at: string | null;
  stream_license_at: string | null;
  has_car: boolean | null;
  duration_ms: number | null;
  report_count: number | null;
  created_at: string | null;
}
export interface AdminSongDetail {
  song: AdminSongFacts;
  file: AdminSongFile | null;
  blockers: string[];
  reports: { open: number; total: number; reasons: string[] } | null;
  plays_daily: Array<{ day: string; plays: number }>;
  audit: AuditRow[];
  /** "rpc" when admin_song_detail answered; "partial" when it is not in the database yet and the page
   * was put together from the songs list and the provenance queue. */
  source: "rpc" | "partial";
}

export interface AdminUserRow {
  id: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
  last_active_at: string | null;
  songs: number;
  files: number;
  reports_against: number;
  role: AdminRole | null;
  banned_until: string | null;
  email: string | null;
}
export interface AdminUsers {
  total: number;
  rows: AdminUserRow[];
}
export interface UserBan {
  id?: number | string;
  reason: string | null;
  banned_at: string;
  until: string | null;
  lifted_at: string | null;
  banned_by_handle?: string | null;
}
export interface AuditRow {
  id: number;
  at: string;
  actor_handle: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: Record<string, unknown> | null;
}
export interface AdminUserDetail {
  profile: AdminUserRow;
  counts: { songs: number; files: number; comments: number; posts: number; likes_given: number; follows: number; followers: number };
  bans: UserBan[];
  audit: AuditRow[];
}

export type ErrorStatus = "open" | "resolved" | "ignored";
export interface ErrorGroup {
  fingerprint: string;
  source: string;
  message: string;
  count: number;
  first_seen: string;
  last_seen: string;
  last_path: string | null;
  last_release: string | null;
  status: ErrorStatus;
  spark: number[];
}
export interface ErrorEvent {
  at: string;
  path: string | null;
  release: string | null;
  stack: string | null;
}

export interface AdminHealth {
  db_now: string;
  last_event_at: string | null;
  events_24h: number;
  errors_24h: number;
  schedule_ahead_min: number;
  tracks: { active: number; hidden: number; removed: number };
  files_without_car: number;
  upload_secret_set: boolean;
  stream_enabled: boolean;
  flags: Array<{ key: string; enabled: boolean }>;
}

export interface TeamRow {
  user_id: string;
  handle: string | null;
  display_name: string | null;
  role: AdminRole;
  added_at: string;
  added_by_handle: string | null;
}

export interface FeatureFlag {
  key: string;
  enabled: boolean;
  label: string | null;
  description: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

/* ---------------- plain words ---------------- */

export const ROLE_LABEL: Record<AdminRole, string> = { owner: "Owner", moderator: "Moderator", curator: "Curator" };
export const ROLE_WORDS: Record<AdminRole, string> = {
  owner: "Everything: analytics, listeners, radio, flags, the team, emails, plus all moderator and curator work.",
  moderator: "Reviews reports, hides or removes content, bans and unbans members, sees songs, users, errors, health and the audit log.",
  curator: "Reviews songs for the radio (provenance), sees songs, the overview and system health.",
};
export const MOD_KIND_LABEL: Record<ModKind, string> = {
  song: "Song",
  comment: "Comment",
  post: "Post",
  profile: "Profile",
  chat: "Chat message",
  radio_track: "Song file",
  other: "Other",
};
export const modItemLabel = (item: Pick<ModItem, "kind" | "target_type">): string => (item.target_type === "swap_review" ? "Song review" : (MOD_KIND_LABEL[item.kind] ?? item.kind));

export {
  FUNNEL_STEP_KEYS,
  actionWords,
  auditTargetLink,
  dayStart,
  detailText,
  funnelKept,
  funnelPct,
  heartbeatState,
  inWindow,
  isBanned,
  memberMatches,
  modItemLink,
  parseWindow,
  rangeForDay,
  realPath,
  sourceHost,
  utcDay,
  type FunnelStepKey,
  type WindowFilter,
} from "./adminLogic";

/* ---------------- calls ---------------- */

async function demoCall<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const demo = await import("./adminDemo");
  return demo.demoRpc(name, args) as T;
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (ADMIN_DEMO) return demoCall<T>(name, args);
  const res = await supabase.rpc(name, args);
  if (res.error) throw res.error;
  return res.data as T;
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

export async function fetchWhoami(): Promise<AdminWhoami> {
  const d = await rpc<Partial<AdminWhoami> | null>("admin_whoami");
  return { role: (d?.role ?? null) as AdminRole | null, caps: arr<AdminCap>(d?.caps), handle: d?.handle ?? null };
}

export async function fetchOverview(): Promise<AdminOverview> {
  const d = await rpc<Partial<AdminOverview> | null>("admin_overview");
  const k = (d?.kpis ?? {}) as Partial<OverviewKpis>;
  const kpis = Object.fromEntries(
    (
      [
        "members",
        "members_7d",
        "songs",
        "songs_7d",
        "files",
        "files_7d",
        "listeners_now",
        "plays_24h",
        "listen_minutes_24h",
        "open_reports",
        "open_errors",
        "provenance_waiting",
      ] as const
    ).map((key) => [key, num(k[key])]),
  ) as unknown as OverviewKpis;
  return { kpis, series: arr<OverviewDay>(d?.series), recent: arr<RecentItem>(d?.recent) };
}

export async function fetchAnalytics(days: number): Promise<AdminAnalytics> {
  const d = await rpc<Partial<AdminAnalytics> | null>("admin_analytics", { p_days: days });
  return {
    days: num(d?.days) || days,
    series: arr(d?.series),
    funnel: arr(d?.funnel),
    retention: arr(d?.retention),
    top_songs: arr(d?.top_songs),
    top_pages: arr(d?.top_pages),
    sources: arr(d?.sources),
  };
}

export async function fetchSignupSources(): Promise<SignupSources> {
  const d = await rpc<Partial<SignupSources> | null>("admin_signup_sources");
  return {
    members_all: num(d?.members_all),
    members_30d: num(d?.members_30d),
    answered_all: num(d?.answered_all),
    answered_30d: num(d?.answered_30d),
    counts: arr<SignupSources["counts"][number]>(d?.counts).map((c) => ({ found_via: String(c.found_via), all_time: num(c.all_time), last_30d: num(c.last_30d) })),
    other_answers: arr<SignupSources["other_answers"][number]>(d?.other_answers).map((o) => ({ text: String(o.text), n: num(o.n) })),
  };
}

export async function fetchListeners(): Promise<AdminListeners> {
  const d = await rpc<Partial<AdminListeners> | null>("admin_listeners");
  return { channels: arr(d?.channels), total_now: num(d?.total_now), hourly: arr(d?.hourly) };
}

/** What trending's fairness rules left out. Public votes only: listening is never in here. */
export interface TrendingGuard {
  /** Accounts that used one browser, so they count as one person. */
  linked: string[][];
  left_out: Array<{ song_id: string; title: string; artist: string; handle: string; kind: string; at: string; reason: "artist" | "twice" }>;
  /** Songs where many accounts made the same day voted: past a point each further vote counts a quarter. */
  bursts: Array<{ song_id: string; title: string; artist: string; accounts: number }>;
  /** People whose votes count for less: they like nearly everything, or they and that artist mostly love each other's songs. */
  less: Array<{ handle: string; artist: string | null; reason: "many" | "circle"; worth: number }>;
}
export async function fetchTrendingGuard(): Promise<TrendingGuard> {
  const d = await rpc<Partial<TrendingGuard> | null>("admin_trending_guard");
  return { linked: arr(d?.linked), left_out: arr(d?.left_out), bursts: arr(d?.bursts), less: arr(d?.less) };
}

export async function fetchModQueue(status: ModStatus | "all"): Promise<ModItem[]> {
  return arr<ModItem>(await rpc("admin_mod_queue", { p_status: status }));
}

export async function modResolve(p: { kind: ModKind; target: string; action: ModAction; note?: string | null }): Promise<void> {
  await rpc("admin_mod_resolve", { p_kind: p.kind, p_target: p.target, p_action: p.action, p_note: p.note ?? null });
}

export async function fetchProvenanceQueue(): Promise<ProvenanceItem[]> {
  return arr<ProvenanceItem>(await rpc("admin_provenance_queue"));
}

/* Song files that may be someone else's (admin_song_checks, migration 20261227160000_onus_one_box.sql). */
export type SongCheckReason = "other_name" | "name_taken" | "same_song" | "other_link";
export type SongCheckAction = "clear" | "keep_off";
export interface SongCheck {
  id: string;
  /** "file": waits and plays nowhere. "note": plays, its link differs. "link": someone else added this Suno song first. */
  kind: "file" | "note" | "link";
  reason: SongCheckReason;
  at: string;
  song_id: string;
  title: string;
  suno_song_id: string | null;
  handle: string;
  names: string[];
  file_name: string | null;
  file_suno_id: string | null;
  has_file: boolean;
  other_song: { id: string; title: string; at: string } | null;
  other_handle: string | null;
}
export interface SongCheckDone {
  id: string;
  reason: SongCheckReason;
  status: "cleared" | "kept_off";
  at: string;
  song_id: string;
  title: string;
  handle: string;
  by: string | null;
}
export async function fetchSongChecks(): Promise<{ waiting: SongCheck[]; decided: SongCheckDone[] }> {
  const d = await rpc<{ waiting?: unknown; decided?: unknown } | null>("admin_song_checks").catch((err: unknown) => {
    if (isMissingRpc(err)) return null; // before the database change
    throw err;
  });
  return { waiting: arr<SongCheck>(d?.waiting), decided: arr<SongCheckDone>(d?.decided) };
}
export async function songCheckDecide(p: { id: string; action: SongCheckAction; nameTheirs: boolean; note: string | null }): Promise<void> {
  await rpc("admin_song_check_decide", { p_id: p.id, p_action: p.action, p_name_theirs: p.nameTheirs, p_note: p.note });
}

export async function provenanceSet(p: { song: string; decision: ProvenanceDecision; note?: string | null }): Promise<void> {
  await rpc("admin_provenance_set", { p_song: p.song, p_decision: p.decision, p_note: p.note ?? null });
}

export const PAGE_SIZE = 50;

export async function fetchSongs(p: { query: string; filter: SongFilter; offset: number }): Promise<AdminSongs> {
  const d = await rpc<Partial<AdminSongs> | null>("admin_songs", {
    p_query: p.query.trim() || null,
    p_filter: p.filter,
    p_limit: PAGE_SIZE,
    p_offset: p.offset,
  });
  return { total: num(d?.total), rows: arr(d?.rows) };
}

/** Did the call fail only because the database does not have this function yet? */
export function isMissingRpc(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  return e.code === "PGRST202" || e.code === "42883" || /could not find the function|does not exist|has no answer for/i.test(e.message ?? "");
}

const SONG_FACT_DEFAULTS = {
  model_version: null,
  provenance_source: null,
  provenance_checked_at: null,
  suno_url: null,
  source_url: null,
  hidden_reason: null,
  on_radio_now: null,
  comments: null,
} satisfies Partial<AdminSongFacts>;

/**
 * One song for its admin page. Uses admin_song_detail; when that function is not in the database yet,
 * builds what it can from a songs list row (passed from the page that linked here, or found by title)
 * and the provenance queue, and says so (source "partial").
 */
export async function fetchSongDetail(id: string, hint?: AdminSongRow | null): Promise<AdminSongDetail | null> {
  try {
    const d = await rpc<Partial<AdminSongDetail> | null>("admin_song_detail", { p_song: id });
    if (!d || !d.song) return null;
    return {
      song: { ...SONG_FACT_DEFAULTS, ...(d.song as AdminSongFacts) },
      file: (d.file as AdminSongFile | null) ?? null,
      blockers: arr<string>(d.blockers),
      reports: d.reports ? { open: num(d.reports.open), total: num(d.reports.total), reasons: arr<string>(d.reports.reasons) } : null,
      plays_daily: arr(d.plays_daily),
      audit: arr(d.audit),
      source: "rpc",
    };
  } catch (err) {
    if (!isMissingRpc(err)) throw err;
  }
  const prov = await fetchProvenanceQueue().catch(() => [] as ProvenanceItem[]);
  const p = prov.find((x) => x.song_id === id) ?? null;
  let row = hint && hint.id === id ? hint : null;
  const title = row?.title ?? p?.title ?? null;
  if (title) {
    const found = await fetchSongs({ query: title, filter: "all", offset: 0 }).catch(() => null);
    row = found?.rows.find((r) => r.id === id) ?? row;
  }
  if (!row && !p) return null;
  const base: AdminSongRow = row ?? {
    id,
    title: p!.title,
    handle: p!.handle,
    owner_id: "",
    created_at: p!.created_at,
    made_with: p!.made_with,
    made_plan: p!.made_plan,
    ai_level: p!.ai_level,
    radio_ok: p!.radio_ok,
    provenance_status: p!.provenance_status,
    has_file: Boolean(p!.file_id),
    file_status: p!.file_status,
    plays_30d: 0,
    likes: 0,
    hidden_at: null,
  };
  return {
    song: { ...base, ...SONG_FACT_DEFAULTS, model_version: p?.model_version ?? null, provenance_source: p?.provenance_source ?? null },
    file: p?.file_id
      ? { id: p.file_id, status: p.file_status ?? "active", on_radio: null, rights_confirmed_at: p.rights_confirmed_at, stream_license_at: p.stream_license_at, has_car: null, duration_ms: null, report_count: null, created_at: null }
      : null,
    blockers: p?.blockers ?? [],
    reports: null,
    plays_daily: [],
    audit: [],
    source: "partial",
  };
}

/** Rows scanned for a date window, newest first, and whether the scan reached the window's start. */
export interface WindowResult<T> {
  rows: T[];
  scanned: number;
  complete: boolean;
}
const WINDOW_PAGE = 200;
const WINDOW_MAX_PAGES = 10;

/**
 * Members who joined inside a window (and passed its funnel step). admin_users has no date filter, but it
 * lists newest first, so this pages until it passes the window's start, then filters here in the browser.
 */
export async function fetchUsersWindow(p: { query: string; window: WindowFilter }): Promise<WindowResult<AdminUserRow>> {
  const out: AdminUserRow[] = [];
  let scanned = 0;
  for (let i = 0; i < WINDOW_MAX_PAGES; i++) {
    const d = await rpc<Partial<AdminUsers> | null>("admin_users", { p_query: p.query.trim() || null, p_limit: WINDOW_PAGE, p_offset: i * WINDOW_PAGE });
    const rows = arr<AdminUserRow>(d?.rows);
    scanned += rows.length;
    out.push(...rows.filter((r) => memberMatches(r, p.window)));
    const last = rows[rows.length - 1];
    if (!last || rows.length < WINDOW_PAGE || new Date(last.created_at).getTime() < p.window.from || scanned >= num(d?.total)) return { rows: out, scanned, complete: true };
  }
  return { rows: out, scanned, complete: false };
}

/** Songs added inside a window, the same way (admin_songs lists newest first). */
export async function fetchSongsWindow(p: { query: string; filter: SongFilter; window: WindowFilter }): Promise<WindowResult<AdminSongRow>> {
  const out: AdminSongRow[] = [];
  let scanned = 0;
  for (let i = 0; i < WINDOW_MAX_PAGES; i++) {
    const d = await rpc<Partial<AdminSongs> | null>("admin_songs", { p_query: p.query.trim() || null, p_filter: p.filter, p_limit: WINDOW_PAGE, p_offset: i * WINDOW_PAGE });
    const rows = arr<AdminSongRow>(d?.rows);
    scanned += rows.length;
    out.push(...rows.filter((r) => inWindow(r.created_at, p.window)));
    const last = rows[rows.length - 1];
    if (!last || rows.length < WINDOW_PAGE || new Date(last.created_at).getTime() < p.window.from || scanned >= num(d?.total)) return { rows: out, scanned, complete: true };
  }
  return { rows: out, scanned, complete: false };
}

/** A member by handle (for links that only know a handle), or null. */
export async function fetchUserIdByHandle(handle: string): Promise<string | null> {
  const h = handle.trim().replace(/^@/, "").toLowerCase();
  if (!h) return null;
  const d = await rpc<Partial<AdminUsers> | null>("admin_users", { p_query: h, p_limit: 50, p_offset: 0 });
  return arr<AdminUserRow>(d?.rows).find((r) => r.handle.toLowerCase() === h)?.id ?? null;
}

export async function fetchUsers(p: { query: string; offset: number }): Promise<AdminUsers> {
  const d = await rpc<Partial<AdminUsers> | null>("admin_users", { p_query: p.query.trim() || null, p_limit: PAGE_SIZE, p_offset: p.offset });
  return { total: num(d?.total), rows: arr(d?.rows) };
}

export async function fetchUserDetail(id: string): Promise<AdminUserDetail | null> {
  const d = await rpc<(Partial<AdminUserDetail> & Partial<AdminUserRow>) | null>("admin_user_detail", { p_user: id });
  if (!d) return null;
  // The contract says "profile row as above": accept it nested under `profile` or spread at the top.
  const profile = (d.profile ?? (d.id ? (d as unknown as AdminUserRow) : null)) as AdminUserRow | null;
  if (!profile) return null;
  const c = (d.counts ?? {}) as Partial<AdminUserDetail["counts"]>;
  return {
    profile,
    counts: {
      songs: num(c.songs),
      files: num(c.files),
      comments: num(c.comments),
      posts: num(c.posts),
      likes_given: num(c.likes_given),
      follows: num(c.follows),
      followers: num(c.followers),
    },
    bans: arr(d.bans),
    audit: arr(d.audit),
  };
}

export async function userBan(p: { user: string; days: number | null; reason: string | null }): Promise<void> {
  await rpc("admin_user_ban", { p_user: p.user, p_days: p.days, p_reason: p.reason });
}
export async function userUnban(user: string): Promise<void> {
  await rpc("admin_user_unban", { p_user: user });
}

export async function fetchErrors(status: ErrorStatus | "all"): Promise<ErrorGroup[]> {
  return arr<ErrorGroup>(await rpc("admin_errors", { p_status: status }));
}
export async function fetchErrorEvents(fingerprint: string): Promise<ErrorEvent[]> {
  return arr<ErrorEvent>(await rpc("admin_error_events", { p_fingerprint: fingerprint }));
}
export async function errorSet(p: { fingerprint: string; status: ErrorStatus }): Promise<void> {
  await rpc("admin_error_set", { p_fingerprint: p.fingerprint, p_status: p.status });
}

export async function fetchHealth(): Promise<AdminHealth> {
  const d = await rpc<Partial<AdminHealth> | null>("admin_health");
  return {
    db_now: d?.db_now ?? new Date().toISOString(),
    last_event_at: d?.last_event_at ?? null,
    events_24h: num(d?.events_24h),
    errors_24h: num(d?.errors_24h),
    schedule_ahead_min: num(d?.schedule_ahead_min),
    tracks: { active: num(d?.tracks?.active), hidden: num(d?.tracks?.hidden), removed: num(d?.tracks?.removed) },
    files_without_car: num(d?.files_without_car),
    upload_secret_set: d?.upload_secret_set === true,
    stream_enabled: d?.stream_enabled === true,
    flags: arr(d?.flags),
  };
}

export async function fetchTeam(): Promise<TeamRow[]> {
  return arr<TeamRow>(await rpc("admin_roles_list"));
}
export async function roleSet(p: { handle: string; role: AdminRole | null }): Promise<void> {
  await rpc("admin_role_set", { p_handle: p.handle.trim().replace(/^@/, ""), p_role: p.role });
}

export async function fetchAudit(before: number | null, limit = 100): Promise<AuditRow[]> {
  return arr<AuditRow>(await rpc("admin_audit_list", { p_limit: limit, p_before: before }));
}

export async function fetchFlags(): Promise<FeatureFlag[]> {
  if (ADMIN_DEMO) return demoCall<FeatureFlag[]>("__feature_flags", {});
  const res = await supabase.from("feature_flags").select("key, enabled, label, description, updated_at, updated_by").order("key");
  if (res.error) throw res.error;
  return (res.data ?? []) as FeatureFlag[];
}
export async function flagSet(p: { key: string; enabled: boolean }): Promise<FeatureFlag | null> {
  const d = await rpc<FeatureFlag | FeatureFlag[] | null>("admin_flag_set", { p_key: p.key, p_enabled: p.enabled });
  return (Array.isArray(d) ? d[0] : d) ?? null;
}

/** The Tape Deck's own /now (heartbeat, on air, now playing). Demo builds answer from the demo data. */
export async function fetchDeckNow(signal?: AbortSignal): Promise<StreamNow> {
  if (ADMIN_DEMO) return demoCall<StreamNow>("__stream_now", {});
  return fetchStreamNow(signal);
}
export async function fetchStreamSettings(): Promise<RadioSettings | null> {
  if (ADMIN_DEMO) return demoCall<RadioSettings | null>("__radio_settings", {});
  return fetchRadioSettings();
}
export async function setStreamSwitch(on: boolean): Promise<RadioSettings> {
  if (ADMIN_DEMO) return demoCall<RadioSettings>("__radio_set_stream", { p_on: on });
  return setRadioStream(on);
}

/* ---------------- query keys ---------------- */

export const adminKeys = {
  all: ["admin"] as const,
  whoami: (uid: string) => ["admin", "whoami", uid] as const,
  overview: ["admin", "overview"] as const,
  analytics: (days: number) => ["admin", "analytics", days] as const,
  signupSources: ["admin", "signup-sources"] as const,
  listeners: ["admin", "listeners"] as const,
  trendingGuard: ["admin", "trending-guard"] as const,
  mod: (status: ModStatus | "all") => ["admin", "mod", status] as const,
  provenance: ["admin", "provenance"] as const,
  songChecks: ["admin", "song-checks"] as const,
  songs: (query: string, filter: SongFilter, offset: number) => ["admin", "songs", query, filter, offset] as const,
  users: (query: string, offset: number) => ["admin", "users", query, offset] as const,
  user: (id: string) => ["admin", "user", id] as const,
  userByHandle: (handle: string) => ["admin", "user-handle", handle] as const,
  usersWindow: (query: string, w: WindowFilter | null) => ["admin", "users-window", query, w?.kind ?? "", w?.day ?? w?.days ?? "", w?.step ?? ""] as const,
  song: (id: string) => ["admin", "song", id] as const,
  songsWindow: (query: string, filter: SongFilter, w: WindowFilter | null) => ["admin", "songs-window", query, filter, w?.kind ?? "", w?.day ?? w?.days ?? ""] as const,
  errors: (status: ErrorStatus | "all") => ["admin", "errors", status] as const,
  errorEvents: (fp: string) => ["admin", "error-events", fp] as const,
  health: ["admin", "health"] as const,
  team: ["admin", "team"] as const,
  audit: ["admin", "audit"] as const,
  androidTest: ["admin", "android-test"] as const,
  androidTestOf: (user: string) => ["admin", "android-test", user] as const,
  /** Not the key of the site's own switches (lib/flags.ts): those are another shape, and sharing it stopped the Flags page. */
  flags: ["feature_flags", "admin"] as const,
  deckNow: ["admin", "deck-now"] as const,
  streamSettings: ["admin", "stream-settings"] as const,
};

/** Poll rates (ms). */
export const LISTENERS_POLL_MS = 30_000;
export const DECK_POLL_MS = 15_000;

/* ---------------- mutations ---------------- */

/** Every write refreshes the admin reads that may show it (queues, badges, the audit log). */
export function useAdminWrite<A, R>(fn: (a: A) => Promise<R>, extra: ReadonlyArray<readonly unknown[]> = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.all });
      for (const key of extra) void qc.invalidateQueries({ queryKey: key });
    },
  });
}

export const useModResolve = () => useAdminWrite(modResolve);
/** Takes a member's picture or banner off and settles the open reports on their profile. */
export const usePictureRemove = () => useAdminWrite((a: { user: string; kind: PictureKind; note: string | null }) => removeMemberPicture(a.user, a.kind, a.note), [["profile"]]);
/** The pictures of a reported member, to judge the report by. */
export async function fetchPictures(user: string): Promise<{ avatar_url: string | null; banner_url: string | null } | null> {
  const { data, error } = await supabase.from("profiles").select("avatar_url,banner_url").eq("id", user).maybeSingle();
  if (error) throw error;
  return data as { avatar_url: string | null; banner_url: string | null } | null;
}
/** Takes a song's cover off. */
export const useCoverRemove = () => useAdminWrite((a: { song: string; note: string | null }) => removeSongCover(a.song, a.note));
export async function fetchSongCover(song: string): Promise<string | null> {
  if (ADMIN_DEMO) return null;
  const { data, error } = await supabase.from("songs").select("cover_url").eq("id", song).maybeSingle();
  if (error) throw error;
  return safeCoverUrl((data as { cover_url?: string | null } | null)?.cover_url);
}
export const useSongCheckDecide = () => useAdminWrite(songCheckDecide, [["song-file"]]);
export const useProvenanceSet = () => useAdminWrite(provenanceSet);
export const useUserBan = () => useAdminWrite(userBan);
export const useUserUnban = () => useAdminWrite(userUnban);
export const useErrorSet = () => useAdminWrite(errorSet);
export const useRoleSet = () => useAdminWrite(roleSet);
/** Also refreshes the site-wide flag reads (src/lib/flags.ts may use its own key). */
export const useFlagSet = () => useAdminWrite(flagSet, [["feature_flags"], ["flags"]]);
export const useStreamSwitch = () => useAdminWrite(setStreamSwitch, [adminKeys.streamSettings, ["radio", "stream"]]);

/* ---------------- bulk labels (genres, style, model version and AI label) ---------------- */

export type LabelMissing = "any" | "ai_level" | "model" | "either" | "genres";
export interface AdminLabelRow {
  id: string;
  title: string;
  handle: string | null;
  created_at: string;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
  genres: string[];
  style: string | null;
  has_file: boolean;
}

export async function fetchSongLabels(p: { query: string; missing: LabelMissing; offset: number; limit?: number }): Promise<{ total: number; rows: AdminLabelRow[] }> {
  const d = await rpc<{ total?: unknown; rows?: unknown }>("admin_song_labels", { p_query: p.query || null, p_missing: p.missing, p_limit: p.limit ?? 100, p_offset: p.offset });
  return { total: num(d?.total), rows: arr<AdminLabelRow>(d?.rows).map((r) => ({ ...r, genres: arr<string>(r.genres), style: r.style ?? null, has_file: r.has_file === true })) };
}

/**
 * null leaves a field as it is, "" clears it. The AI label only changes on the caller's own songs
 * (the artist's own choice); the model changes on every picked song.
 */
export async function setSongLabels(p: { songs: string[]; aiLevel: string | null; model: string | null }): Promise<{ songs: number; labeled: number; modelSet: number }> {
  const d = await rpc<{ songs?: unknown; labeled?: unknown; model_set?: unknown }>("admin_song_labels_set", { p_songs: p.songs, p_ai_level: p.aiLevel, p_model: p.model });
  return { songs: num(d?.songs), labeled: num(d?.labeled), modelSet: num(d?.model_set) };
}

export interface GenresSaved {
  songs: number;
  changed: number;
  /** Songs already at the genre limit, which kept their first ones. */
  capped: number;
  /** Each changed song as it was before (style only when the style was set). */
  previous: PreviousGenres[];
}

/** Genres and style on up to 200 songs. style: null leaves it as it is, "" clears it. */
export async function setSongGenres(p: { songs: string[]; mode: GenreMode; genres: string[]; clearAll?: boolean; style: string | null }): Promise<GenresSaved> {
  const d = await rpc<{ songs?: unknown; changed?: unknown; capped?: unknown; previous?: unknown }>("admin_song_genres_set", {
    p_songs: p.songs,
    ...genreSetArgs(p.mode, p.genres, p.clearAll),
    p_style: p.style,
  });
  return { songs: num(d?.songs), changed: num(d?.changed), capped: num(d?.capped), previous: arr<PreviousGenres>(d?.previous) };
}
