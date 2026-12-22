/**
 * ONUS Guess clip audio in the ONUS Pages worker (migration 20261222130000_onus_guess_game.sql).
 *
 *   GET|HEAD /api/game/clip/<item id>.mp3
 *
 * The item id is a random id the database gave one player for one clip. The worker asks game_clip_source()
 * with an HMAC ticket (signed by RADIO_UPLOAD_SECRET, the same secret as the radio and chat bridge), gets the
 * song file's R2 key and the clip window, and sends only those bytes of the MP3 copy. The player never sees
 * the R2 key, the song id or the file's header, so the answer stays hidden until they guess.
 */
import { fail, type R2BucketLike, type RadioConfig, type RadioEnv } from "../radio/routes";
import { clipBytes, rangeIn } from "./clipMath";

export const CLIP_PATH = /^\/api\/game\/clip\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.mp3$/;
const KEY = /^radio\/[0-9a-f]{32}\.mp3$/;

export function isGameApi(pathname: string): boolean {
  return pathname.startsWith("/api/game/");
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** '<expires>.<HMAC-SHA256 hex>' over 'gc1|clip|<item>|<expires>', checked by public.game_clip_source(). */
export async function clipTicket(secret: string, item: string, expires: number): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `${expires}.${hex(await crypto.subtle.sign("HMAC", k, enc.encode(`gc1|clip|${item}|${expires}`)))}`;
}

interface Source {
  key: string;
  bytes: number;
  type: string;
  duration_ms: number;
  start_ms: number;
  len_ms: number;
}

export async function handleGame(request: Request, env: RadioEnv, cfg: RadioConfig, fetcher: typeof fetch = fetch): Promise<Response> {
  const path = new URL(request.url).pathname;
  const m = path.match(CLIP_PATH);
  if (!m || !m[1]) return fail(404, "Not found.");
  if (request.method !== "GET" && request.method !== "HEAD") return fail(405, "Use GET.");
  if (!env.RADIO) return fail(503, "The game's audio is not connected yet.");
  const bucket: R2BucketLike = env.RADIO;
  if (!env.RADIO_UPLOAD_SECRET || env.RADIO_UPLOAD_SECRET.length < 32) return fail(503, "The game is not switched on yet.");
  const item = m[1];
  const expires = Math.floor(Date.now() / 1000) + 120;
  const ticket = await clipTicket(env.RADIO_UPLOAD_SECRET, item, expires);
  const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/rpc/game_clip_source`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}`, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ p_item: item, p_ticket: ticket }),
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return fail(502, "ONUS could not find that clip just now. Try again in a minute.");
  const src = (await res.json().catch(() => null)) as Source | null;
  if (!src || typeof src.key !== "string" || !KEY.test(src.key)) return fail(404, "That clip is no longer available.");
  const slice = clipBytes(src);
  if (!slice) return fail(404, "That clip is no longer available.");
  const size = slice.length;
  const headers = new Headers({
    "content-type": "audio/mpeg",
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=3600",
    "x-content-type-options": "nosniff",
    "content-disposition": "inline",
  });
  if (request.method === "HEAD") {
    headers.set("content-length", String(size));
    return new Response(null, { status: 200, headers });
  }
  const r = rangeIn(request.headers.get("range"), size);
  if (r === "bad") {
    headers.set("content-range", `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const start = r ? r.start : 0;
  const end = r ? r.end : size - 1;
  const obj = await bucket.get(src.key, { range: { offset: slice.offset + start, length: end - start + 1 } });
  if (!obj) return fail(404, "That clip is no longer available.");
  headers.set("content-length", String(end - start + 1));
  if (r) headers.set("content-range", `bytes ${start}-${end}/${size}`);
  return new Response(obj.body, { status: r ? 206 : 200, headers });
}
