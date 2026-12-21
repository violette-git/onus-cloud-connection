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
