/**
 * ONUS launch posts: Bluesky auto-posting for /admin/posts. Pages worker routes (src/og/worker.ts):
 *
 *   GET  /api/social/status   owner only: is Bluesky set, and is the 5 minute timer linked
 *   POST /api/social/post     owner only, body {"id": "<post id>"}: post one Bluesky post now
 *   POST /api/social/tick     the timer (header x-onus-tick = SOCIAL_TICK_SECRET): posts every planned
 *                             Bluesky post with Auto on whose time has come
 *
 * All three answer 404 until BSKY_HANDLE and BSKY_APP_PASSWORD are set in Pages (the tick also needs
 * SOCIAL_TICK_SECRET). Only Bluesky posts: X charges for its posting API, and Meta, TikTok and YouTube
 * need app reviews, so those stay copy and open on the page.
 *
 * The worker holds no database service key. "Post now" works on the owner's own sign-in through
 * social_post_claim and social_post_done. The timer proves itself with SOCIAL_TICK_SECRET, which the
 * database checks against a SHA-256 the owner's page stored (social_tick_key_sync, run by /status when
 * he opens /admin/posts). See supabase/migrations/20261222050000_onus_social_posts.sql.
 */
import { sameSecret } from "../discord/panels";
import { postToBluesky, type BskyCreds } from "./bsky";

export interface SocialEnv {
  /** The Bluesky account to post as, like onus.social or onusradio.bsky.social. */
  BSKY_HANDLE?: string;
  /** An app password from Bluesky settings (never the account password). */
  BSKY_APP_PASSWORD?: string;
  /** Optional: another PDS than https://bsky.social. */
  BSKY_SERVICE?: string;
  /** Shared with the discord-tick cron Worker (its SOCIAL_TICK_SECRET). Without it /api/social/tick answers 404. */
  SOCIAL_TICK_SECRET?: string;
}
export interface SocialConfig {
  supabaseUrl: string;
  supabaseKey: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POST_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function isSocialApi(pathname: string): boolean {
  return pathname === "/api/social/status" || pathname === "/api/social/post" || pathname === "/api/social/tick";
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export interface SocialRow {
  id: string;
  site: string;
  body: string;
  parts: string[] | null;
  [k: string]: unknown;
}

/** What goes to Bluesky: the thread parts when there are any, else the body. */
export function textsOf(row: Pick<SocialRow, "body" | "parts">): string[] {
  const parts = Array.isArray(row.parts) ? row.parts.filter((p): p is string => typeof p === "string" && p.trim() !== "") : [];
  return parts.length ? parts : [row.body ?? ""];
}

class DbError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function rpc<T>(cfg: SocialConfig, fetcher: typeof fetch, name: string, args: Record<string, unknown>, userJwt?: string): Promise<T> {
  const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${userJwt ?? cfg.supabaseKey}`, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  });
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const code = typeof body?.code === "string" ? body.code : "";
    if (res.status === 404 || code === "PGRST202") throw new DbError("The posts database part is not applied yet (migration onus_social_posts).", 503);
    const msg = typeof body?.message === "string" ? body.message : `ONUS database answered ${res.status}`;
    throw new DbError(msg.slice(0, 300), code === "42501" ? 403 : code === "55000" ? 409 : 502);
  }
  return body as T;
}

/** The caller's ONUS sign-in, and radio_is_admin() asked as them (same check as the Discord admin routes). */
async function requireOwner(request: Request, cfg: SocialConfig, fetcher: typeof fetch): Promise<string | Response> {
  const m = (request.headers.get("authorization") ?? "").match(/^Bearer ([A-Za-z0-9._-]{20,4096})$/);
  if (!m) return json(401, { error: "Sign in as an ONUS admin." });
  const token = m[1]!;
  try {
    const u = await fetcher(`${cfg.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${token}`, accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (u.status === 401 || u.status === 403) return json(401, { error: "Your sign-in has expired. Sign in again." });
    if (!u.ok) return json(502, { error: "ONUS could not check your sign-in just now." });
    const id = ((await u.json()) as { id?: string })?.id;
    if (!id || !UUID.test(id)) return json(401, { error: "Sign in as an ONUS admin." });
    const a = await fetcher(`${cfg.supabaseUrl}/rest/v1/rpc/radio_is_admin`, {
      method: "POST",
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(5000),
    });
    if (!a.ok || (await a.json().catch(() => false)) !== true) return json(403, { error: "Only the ONUS owner can do this." });
    return token;
  } catch {
    return json(502, { error: "ONUS could not check your sign-in just now." });
  }
}

function creds(env: SocialEnv): BskyCreds | null {
  const handle = (env.BSKY_HANDLE ?? "").trim().replace(/^@/, "");
  const appPassword = (env.BSKY_APP_PASSWORD ?? "").trim();
  if (!handle || !appPassword) return null;
  return { handle, appPassword, service: env.BSKY_SERVICE };
}

export async function handleSocial(request: Request, env: SocialEnv, _ctx: Ctx, cfg: SocialConfig, fetcher: typeof fetch = (i, init) => fetch(i, init)): Promise<Response> {
  const path = new URL(request.url).pathname;
  const bsky = creds(env);
  if (!bsky) return json(404, { bluesky: "off", error: "Bluesky auto-posting is off until BSKY_HANDLE and BSKY_APP_PASSWORD are set." });
  try {
    if (path === "/api/social/tick") {
      if (request.method !== "POST") return json(405, { error: "Use POST." });
      if (!env.SOCIAL_TICK_SECRET) return json(404, { error: "Not found." });
      if (!sameSecret(request.headers.get("x-onus-tick") ?? "", env.SOCIAL_TICK_SECRET)) return json(401, { error: "Wrong tick secret." });
      return await tick(env.SOCIAL_TICK_SECRET, bsky, cfg, fetcher);
    }
    if (path === "/api/social/status") {
      if (request.method !== "GET") return json(405, { error: "Use GET." });
      const who = await requireOwner(request, cfg, fetcher);
      if (typeof who !== "string") return who;
      let timer: { secret: boolean; linked: boolean; last_tick_at: string | null } = { secret: Boolean(env.SOCIAL_TICK_SECRET), linked: false, last_tick_at: null };
      if (env.SOCIAL_TICK_SECRET) {
        const s = await rpc<{ linked?: boolean; last_tick_at?: string | null }>(cfg, fetcher, "social_tick_key_sync", { p_hash: await sha256Hex(env.SOCIAL_TICK_SECRET) }, who);
        timer = { secret: true, linked: s?.linked === true, last_tick_at: s?.last_tick_at ?? null };
      }
      return json(200, { bluesky: "on", handle: bsky.handle, timer });
    }
    if (path === "/api/social/post") {
      if (request.method !== "POST") return json(405, { error: "Use POST." });
      const who = await requireOwner(request, cfg, fetcher);
      if (typeof who !== "string") return who;
      const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
      const id = typeof body?.id === "string" ? body.id : "";
      if (!POST_ID.test(id)) return json(400, { error: "Which post? Send its id." });
      const row = await rpc<SocialRow>(cfg, fetcher, "social_post_claim", { p_id: id }, who);
      const r = await postToBluesky(bsky, textsOf(row), fetcher);
      const done = await rpc<SocialRow>(cfg, fetcher, "social_post_done", { p_id: id, p_ok: r.ok, p_url: r.url ?? null, p_error: r.error ?? null }, who);
      return json(200, { ok: r.ok, url: r.url ?? null, error: r.error ?? null, post: done });
    }
    return json(404, { error: "Not found." });
  } catch (e) {
    if (e instanceof DbError) return json(e.status, { error: e.message });
    throw e;
  }
}

async function tick(secret: string, bsky: BskyCreds, cfg: SocialConfig, fetcher: typeof fetch): Promise<Response> {
  let due: SocialRow[];
  try {
    due = await rpc<SocialRow[]>(cfg, fetcher, "social_tick_claim", { p_secret: secret, p_limit: 3 });
  } catch (e) {
    if (e instanceof DbError && e.status === 403) return json(409, { error: "The timer is not linked yet. Open onus.social/admin/posts once, signed in as the owner." });
    throw e;
  }
  const results: Array<{ id: string; ok: boolean; url?: string; error?: string }> = [];
  for (const row of Array.isArray(due) ? due : []) {
    const r = await postToBluesky(bsky, textsOf(row), fetcher);
    const args = { p_id: row.id, p_ok: r.ok, p_url: r.url ?? null, p_error: r.error ?? null, p_secret: secret };
    try {
      await rpc(cfg, fetcher, "social_post_done", args);
    } catch {
      // One more try. If that fails too the row stays claimed: the timer never takes it again (no double
      // post) and the page shows it as stuck.
      await rpc(cfg, fetcher, "social_post_done", args).catch(() => undefined);
    }
    results.push({ id: row.id, ok: r.ok, url: r.url, error: r.error });
  }
  return json(200, { ok: results.every((r) => r.ok), posted: results.filter((r) => r.ok).length, results });
}
