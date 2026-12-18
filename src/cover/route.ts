/**
 * POST /api/song-cover/<song id>: finds a song's cover on its public Suno page and keeps it.
 *
 * Called by the app right after a song is added, and lazily when a song without a checked cover is
 * shown. For each song the database lets this run at most once a day (song_cover_claim marks the
 * song checked first), and only while the song has no cover yet.
 *
 * Steps: claim (database, signed) -> GET https://suno.com/song/<suno id> once, short timeout, a plain
 * user agent naming ONUS -> read og:image / twitter:image -> keep it only on Suno's image host
 * (src/cover/parse.ts) -> song_cover_set (database, signed). No sign-in, no other Suno address.
 *
 * Signing uses RADIO_UPLOAD_SECRET (the same value as radio_private.settings 'upload_secret'), so the
 * two database functions refuse calls that did not come through here. Without the secret: 503.
 *
 * Answers: 200 {cover_url: string|null, checked: boolean}. Never an error page for a missing cover.
 */
import { coverFromHtml, isAllowedCover, isSunoPage, sunoSongPage } from "./parse";

export interface CoverEnv {
  RADIO_UPLOAD_SECRET?: string;
}
export interface CoverConfig {
  supabaseUrl: string;
  supabaseKey: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}
interface EdgeCache {
  match(req: Request | string): Promise<Response | undefined>;
  put(req: Request | string, res: Response): Promise<void>;
}

const PATH = /^\/api\/song-cover\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
/** How long this edge remembers that a song was just tried (saves a database call per view). */
const TRIED_TTL = 3600;
const PAGE_TIMEOUT_MS = 4000;
const PAGE_MAX_BYTES = 512 * 1024;
export const COVER_USER_AGENT = "ONUS cover lookup/1.0 (+https://onus-2rv.pages.dev; one request per song a day)";

export function isCoverApi(pathname: string): boolean {
  return pathname.startsWith("/api/song-cover/");
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}

function edgeCache(): EdgeCache | null {
  const c = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches;
  return c?.default ?? null;
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function coverTicket(secret: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}

async function rpc(cfg: CoverConfig, name: string, args: unknown): Promise<{ ok: boolean; data: unknown }> {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(5000),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, data };
}

/** The cover a song already has (public read), or null. */
async function storedCover(cfg: CoverConfig, song: string): Promise<string | null> {
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/songs?id=eq.${song}&select=cover_url`, {
      headers: { apikey: cfg.supabaseKey, accept: "application/json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as { cover_url?: unknown }[];
    const url = Array.isArray(rows) && typeof rows[0]?.cover_url === "string" ? rows[0].cover_url : null;
    return url && isAllowedCover(url) ? url : null;
  } catch {
    return null;
  }
}

/** Reads at most `cap` bytes of a response as text (the og tags sit in the head). */
async function readHead(res: Response, cap: number): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  try {
    while (n < cap) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      parts.push(value);
      n += value.length;
    }
  } finally {
    reader.cancel().catch(() => undefined);
  }
  const all = new Uint8Array(Math.min(n, cap));
  let off = 0;
  for (const p of parts) {
    const take = Math.min(p.length, all.length - off);
    if (take <= 0) break;
    all.set(p.subarray(0, take), off);
    off += take;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(all);
}

/** One GET of the public Suno song page. Null on any failure. Exported for the fixture test's fake fetch. */
export async function fetchSunoCover(sunoSongId: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  const page = sunoSongPage(sunoSongId);
  if (!page) return null;
  try {
    const res = await fetcher(page, {
      method: "GET",
      redirect: "follow",
      headers: { "user-agent": COVER_USER_AGENT, accept: "text/html" },
      signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    if (res.url && !isSunoPage(res.url)) return null;
    const type = res.headers.get("content-type") ?? "";
    if (type && !type.includes("text/html")) return null;
    const cover = coverFromHtml(await readHead(res, PAGE_MAX_BYTES));
    return cover && isAllowedCover(cover) ? cover : null;
  } catch {
    return null;
  }
}

export async function handleCover(request: Request, env: CoverEnv, ctx: Ctx, cfg: CoverConfig): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "POST") return json(405, { error: "Use POST." });
  const m = url.pathname.match(PATH);
  if (!m || !m[1]) return json(404, { error: "No such song." });
  const song = m[1].toLowerCase();
  const secret = env.RADIO_UPLOAD_SECRET;
  if (!secret || secret.length < 32) return json(503, { error: "Song covers are not switched on yet.", cover_url: null, checked: false });

  // This edge tried the song within the hour: say so without asking the database again.
  const cache = edgeCache();
  const triedKey = `${url.origin}/__cover-tried/v1/${song}`;
  try {
    if (await cache?.match(triedKey)) return json(200, { cover_url: await storedCover(cfg, song), checked: false });
  } catch {
    /* ask the database */
  }
  if (cache) {
    ctx.waitUntil(
      cache.put(triedKey, new Response("1", { headers: { "cache-control": `public, max-age=${TRIED_TTL}` } })).catch(() => undefined),
    );
  }

  const expires = Math.floor(Date.now() / 1000) + 120;
  let sunoId: string | null = null;
  try {
    const claim = await rpc(cfg, "song_cover_claim", {
      p_song: song,
      p_expires: expires,
      p_ticket: await coverTicket(secret, `cover-claim|v1|${song}|${expires}`),
    });
    if (!claim.ok) return json(200, { cover_url: null, checked: false });
    sunoId = typeof claim.data === "string" ? claim.data : null;
  } catch {
    return json(200, { cover_url: null, checked: false });
  }
  // Not due (has a cover, checked today, or no Suno song id): answer with the cover it already has.
  if (!sunoId) return json(200, { cover_url: await storedCover(cfg, song), checked: false });

  const cover = await fetchSunoCover(sunoId);
  if (!cover) return json(200, { cover_url: null, checked: true });
  try {
    const set = await rpc(cfg, "song_cover_set", {
      p_song: song,
      p_url: cover,
      p_expires: expires,
      p_ticket: await coverTicket(secret, `cover-set|v1|${song}|${cover}|${expires}`),
    });
    return json(200, { cover_url: set.ok && set.data === true ? cover : null, checked: true });
  } catch {
    return json(200, { cover_url: null, checked: true });
  }
}
