/**
 * POST /api/song-cover/<song id>: SWITCHED OFF Dec 21 2026 (answers the stored cover only, never reads Suno).
 * It used to find a song's cover on its public Suno page and keep it.
 *
 * Old app builds still call it; the answer is the cover the song already has (public read), never a
 * lookup. Answers: 200 {cover_url: string|null, checked: false}.
 */
import { isAllowedCover } from "./parse";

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

const PATH = /^\/api\/song-cover\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function isCoverApi(pathname: string): boolean {
  return pathname.startsWith("/api/song-cover/");
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" },
  });
}


function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function coverTicket(secret: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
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

/**
 * Switched off Dec 21 2026: ONUS no longer reads song pages on suno.com. The route only answers with
 * the cover a song already has (never fetches Suno), and the database's song_cover_claim returns null.
 */
export async function handleCover(request: Request, _env: CoverEnv, _ctx: Ctx, cfg: CoverConfig): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "POST") return json(405, { error: "Use POST." });
  const m = url.pathname.match(PATH);
  if (!m || !m[1]) return json(404, { error: "No such song." });
  return json(200, { cover_url: await storedCover(cfg, m[1].toLowerCase()), checked: false });
}
