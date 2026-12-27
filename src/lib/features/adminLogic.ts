/**
 * Pure helpers for the admin console. No imports, so the node test (adminLogic.test.mjs) loads this
 * file directly with --experimental-strip-types.
 */

/** Is a ban in force right now? ("infinity" means no end; an unreadable date counts as in force.) */
export function isBanned(until: string | null | undefined, now: number = Date.now()): boolean {
  if (!until) return false;
  if (until === "infinity") return true;
  const t = new Date(until).getTime();
  return Number.isFinite(t) ? t > now : true;
}

/** Tape Deck heartbeat: ok under 60 s, warn under 5 min, bad after that or when unknown. */
export function heartbeatState(ms: number | null | undefined): "ok" | "warn" | "bad" {
  if (ms == null || !Number.isFinite(ms)) return "bad";
  if (ms < 60_000) return "ok";
  if (ms < 300_000) return "warn";
  return "bad";
}

/** Where a reported item lives on the site, when it has its own page. */
export function modItemLink(item: { kind: string; target_id: string; author_handle: string | null }): string | null {
  if (item.kind === "song") return `/songs/${item.target_id}`;
  if (item.kind === "post") return `/posts/${item.target_id}`;
  if (item.kind === "profile" && item.author_handle) return `/u/${item.author_handle}`;
  if (item.kind === "chat") return "/chat";
  return null;
}

/** "mod_hide" to "Mod hide". */
export function actionWords(action: string): string {
  const s = action.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A short line from an audit row's detail json: "days: 7, reason: spam". Empty values are left out. */
export function detailText(detail: Record<string, unknown> | null | undefined, max = 240): string {
  if (!detail || typeof detail !== "object") return "";
  return Object.entries(detail)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(", ")
    .slice(0, max);
}

/** Percent of the first funnel step that reached the last one (0 when the first is empty). */
export function funnelPct(funnel: ReadonlyArray<{ n: number }>): number {
  const first = funnel[0]?.n ?? 0;
  const last = funnel[funnel.length - 1]?.n ?? 0;
  return first > 0 ? Math.round((last / first) * 100) : 0;
}

/** Percent kept from the step before, per step (null for the first). */
export function funnelKept(funnel: ReadonlyArray<{ n: number }>): Array<number | null> {
  return funnel.map((s, i) => (i === 0 ? null : Math.round((s.n / Math.max(funnel[i - 1]!.n, 1)) * 100)));
}

/** Retention cell tint: 0.08 at 0% up to 0.9 at 100%, clamped. */
export function retentionAlpha(pct: number): number {
  return 0.08 + (Math.min(100, Math.max(0, pct)) / 100) * 0.82;
}

/* ---------------- drill-down links ---------------- */

const DAY_MS = 86_400_000;

/** A real site path to open, or null when it is a route pattern (has ":id") or not a path. */
export function realPath(path: string | null | undefined): string | null {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  if (/[:*\s]/.test(path)) return null;
  return path;
}

/** A plain host name from a visit source ("discord.com"), or null for "direct", app ids and junk. */
export function sourceHost(ref: string | null | undefined): string | null {
  if (!ref) return null;
  const h = ref.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return /^(?=.{3,253}$)[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) ? h : null;
}

/** "2026-12-03" for a time, by its UTC calendar day (how the database counts days). */
export function utcDay(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const t = typeof value === "number" ? value : new Date(value).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

/** Start of a "YYYY-MM-DD" UTC day in ms, or null. */
export function dayStart(day: string | null | undefined): number | null {
  const m = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? t : null;
}

/** The smallest analytics range (7, 30, 90 days) that still holds a day. */
export function rangeForDay(day: string, now: number = Date.now()): 7 | 30 | 90 {
  const start = dayStart(day);
  if (start == null) return 30;
  const back = Math.floor((dayStart(utcDay(now))! - start) / DAY_MS);
  return back < 7 ? 7 : back < 30 ? 30 : 90;
}

/** The sign-up funnel steps, in the order admin_analytics returns them. */
export const FUNNEL_STEP_KEYS = ["signed_up", "added_song", "added_file", "came_back"] as const;
export type FunnelStepKey = (typeof FUNNEL_STEP_KEYS)[number];

/**
 * A members or songs view narrowed by when they joined (or were added), read from the address:
 * ?since=7d, ?day=YYYY-MM-DD, ?cohort=YYYY-MM-DD (the week from that day) or ?step=<funnel step>&days=30.
 * `from` and `to` are ms; rows with created_at in [from, to) match.
 */
export interface WindowFilter {
  kind: "since" | "day" | "cohort" | "step";
  from: number;
  to: number;
  days?: number;
  day?: string;
  step?: FunnelStepKey;
}

export function parseWindow(get: (key: string) => string | null, now: number = Date.now()): WindowFilter | null {
  const step = get("step") as FunnelStepKey | null;
  if (step && (FUNNEL_STEP_KEYS as readonly string[]).includes(step)) {
    const days = Math.min(365, Math.max(1, Number(get("days")) || 30));
    return { kind: "step", step, days, from: now - days * DAY_MS, to: now + DAY_MS };
  }
  const day = get("day");
  const dStart = dayStart(day);
  if (day && dStart != null) return { kind: "day", day, from: dStart, to: dStart + DAY_MS };
  const cohort = get("cohort");
  const cStart = dayStart(cohort);
  if (cohort && cStart != null) return { kind: "cohort", day: cohort, from: cStart, to: cStart + 7 * DAY_MS };
  const since = /^(\d{1,3})d$/.exec(get("since") ?? "");
  if (since) {
    const days = Math.min(365, Math.max(1, Number(since[1])));
    return { kind: "since", days, from: now - days * DAY_MS, to: now + DAY_MS };
  }
  return null;
}

/** Does a member row pass the window (and its funnel step)? */
export function memberMatches(
  row: { created_at: string; songs: number; files: number; last_active_at: string | null },
  f: WindowFilter,
): boolean {
  const t = new Date(row.created_at).getTime();
  if (!Number.isFinite(t) || t < f.from || t >= f.to) return false;
  if (f.step === "added_song") return row.songs > 0;
  if (f.step === "added_file") return row.files > 0;
  if (f.step === "came_back") {
    const a = row.last_active_at ? new Date(row.last_active_at).getTime() : NaN;
    return Number.isFinite(a) && a - t >= 7 * DAY_MS;
  }
  return true;
}

/** Is a time inside a window? */
export function inWindow(value: string, f: WindowFilter): boolean {
  const t = new Date(value).getTime();
  return Number.isFinite(t) && t >= f.from && t < f.to;
}

/** Where an audit row's target lives in the console (or on the site). */
export function auditTargetLink(r: { target_type: string | null; target_id: string | null }): string | null {
  const id = r.target_id;
  if (!id) return null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  switch (r.target_type) {
    case "user":
    case "profile":
      return uuid ? `/admin/users/${id}` : `/admin/users/@${encodeURIComponent(id.replace(/^@/, ""))}`;
    case "song":
      return uuid ? `/admin/songs/${id}` : null;
    case "post":
      return uuid ? `/posts/${id}` : null;
    case "flag":
      return `/admin/flags#flag-${encodeURIComponent(id)}`;
    case "api":
    case "api_key":
      return "/admin/api";
    case "error":
      return `/admin/errors?status=all&fp=${encodeURIComponent(id)}`;
    case "radio":
    case "stream":
      return "/admin/radio";
    case "role":
      return "/admin/team";
    case "radio_track":
    case "comment":
    case "chat":
      return "/admin/moderation?status=all";
    default:
      return null;
  }
}

/* ---------------- bulk genres (Labels page) ---------------- */

export type GenreMode = "add" | "replace" | "remove";

/** What admin_song_genres_set takes for a mode and the picked genres. No genres picked leaves them alone. */
export function genreSetArgs(mode: GenreMode, genres: readonly string[], clearAll = false): { p_add: string[] | null; p_remove: string[] | null; p_replace: string[] | null } {
  const none = { p_add: null, p_remove: null, p_replace: null };
  if (clearAll) return { ...none, p_replace: [] };
  if (!genres.length) return none;
  return { ...none, [`p_${mode}`]: [...genres] };
}

/** A song as it was before a bulk change. `style` is there only when the style was part of the change. */
export interface PreviousGenres {
  id: string;
  genres: string[];
  style?: string | null;
}

/** Songs that go back to the same genres (and style) together, up to `max` songs per group. */
export function undoGroups(previous: readonly PreviousGenres[], max = 200): Array<{ songs: string[]; genres: string[]; style: string | null }> {
  const byKey = new Map<string, { songs: string[]; genres: string[]; style: string | null }>();
  for (const p of previous) {
    const style = p.style === undefined ? null : (p.style ?? "");
    const key = JSON.stringify([p.genres, style]);
    const g = byKey.get(key);
    if (g) g.songs.push(p.id);
    else byKey.set(key, { songs: [p.id], genres: [...p.genres], style });
  }
  return [...byKey.values()].flatMap((g) =>
    Array.from({ length: Math.ceil(g.songs.length / max) }, (_, i) => ({ ...g, songs: g.songs.slice(i * max, (i + 1) * max) })),
  );
}

const songsText = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "song" : "songs"}`;

/** The message after a bulk genre or style change. */
export function genresSavedText(changed: number, capped: number, what: "genres" | "style" | "genres and style", max = 6): string {
  if (!changed && capped) return `Nothing changed. ${songsText(capped)} already ${capped === 1 ? "has" : "have"} ${max} genres, the most a song can have.`;
  const main = changed ? `Saved the ${what} on ${songsText(changed)}.` : "Nothing to change: the picked songs already match.";
  return capped ? `${main} ${songsText(capped)} kept the first ${max} genres, the most a song can have.` : main;
}
