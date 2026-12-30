/**
 * The public ONUS API at /api/v1 (docs: https://onus.social/developers, description: /developers/openapi.json).
 *
 * Read only: GET, HEAD and OPTIONS, open to any website (CORS *). The database does the work in one call,
 * public_api(key, route, params) in supabase/migrations/20261227180000_onus_public_api.sql: it checks the key, counts the
 * call, holds the limits and looks the answer up. This file turns an address into that call and its result into a
 * response. Nothing is kept in any cache, so a removed song or a "no" from an artist shows with the next call.
 */

export interface PublicApiConfig {
  supabaseUrl: string;
  supabaseKey: string;
}
type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const DOCS = "https://onus.social/developers#errors";
const ALLOW = "GET, HEAD, OPTIONS";

export const isPublicApi = (pathname: string): boolean => /^\/api\/v1(\/|$)/.test(pathname);

/** The database's name for a path, and what the path itself says (an id or a handle). Null when there is no such path. */
export function matchRoute(pathname: string): { route: string; params: Record<string, string> } | null {
  const parts = pathname.replace(/^\/api\/v1\/?/, "").replace(/\/$/, "").split("/");
  let one = "";
  try {
    one = decodeURIComponent(parts[1] ?? "");
  } catch {
    return null;
  }
  const n = parts.length;
  const [a, , c] = parts;
  if (n === 1 && (a === "songs" || a === "artists" || a === "playlists" || a === "search")) return { route: a, params: {} };
  if (n === 2 && a === "radio" && one === "channels") return { route: "channels", params: {} };
  if (n === 2 && a === "radio" && one === "now") return { route: "now", params: {} };
  if (!one) return null;
  if (n === 2 && a === "songs") return { route: "song", params: { id: one } };
  if (n === 2 && a === "playlists") return { route: "playlist", params: { id: one } };
  if (n === 2 && a === "artists") return { route: "artist", params: { handle: one } };
  if (n === 3 && a === "artists" && c === "songs") return { route: "artist_songs", params: { handle: one } };
  return null;
}

/** The key from "Authorization: Bearer onus_...". */
export function keyFrom(header: string | null): string | null {
  const h = (header ?? "").trim();
  return h.match(/^Bearer\s+(\S+)$/i)?.[1] ?? (/^onus_\S+$/.test(h) ? h : null);
}

function respond(request: Request, status: number, body: unknown, more: Record<string, string> = {}): Response {
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": "*",
      "access-control-expose-headers": "X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, Retry-After",
      "x-content-type-options": "nosniff",
      ...more,
    },
  });
}

const problem = (request: Request, status: number, code: string, message: string, more?: Record<string, string>): Response =>
  respond(request, status, { error: { code, message, docs: DOCS } }, more);

/** For anything that went wrong on ONUS's side (the worker reports the error itself). */
export const publicApiFailed = (request: Request): Response => problem(request, 500, "server", "ONUS could not answer just now. Try again in a minute.");

interface Answer {
  status: number;
  body: unknown;
  limit?: number;
  remaining?: number;
  reset?: number;
  retry_after?: number;
}

export async function handlePublicApi(request: Request, cfg: PublicApiConfig, fetcher: Fetcher = fetch): Promise<Response> {
  if (request.method === "OPTIONS")
    return new Response(null, {
      status: 204,
      headers: {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": ALLOW,
        "access-control-allow-headers": "Authorization",
        "access-control-max-age": "86400",
        "cache-control": "no-store",
      },
    });
  if (request.method !== "GET" && request.method !== "HEAD") return problem(request, 405, "wrong_method", "The ONUS API only looks things up. Use GET.", { allow: ALLOW });

  const url = new URL(request.url);
  const match = matchRoute(url.pathname);
  if (!match) return problem(request, 404, "not_found", "There is nothing at this address. Check the list of paths in the docs.");
  const key = keyFrom(request.headers.get("authorization"));
  if (!key) return problem(request, 401, "missing_key", "Send your key with every call, in a header: Authorization: Bearer onus_... Make a free key at https://onus.social/developers.");

  // The database can't hold a zero character, and the other control characters mean nothing in a search either.
  // eslint-disable-next-line no-control-regex
  const clean = (t: string) => t.replace(/[\u0000-\u001f\u007f]/g, " ");
  const params = new Map<string, string>();
  for (const [name, value] of url.searchParams) {
    // The path already says these, so they can't be asked for twice.
    if (Object.hasOwn(match.params, name)) return problem(request, 400, "bad_request", `"${name}" is already in the address. Leave it out after the question mark.`);
    if (!params.has(clean(name))) params.set(clean(name), clean(value));
  }

  const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/rpc/public_api`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ p_key: key.slice(0, 200), p_route: match.route, p_params: { ...Object.fromEntries(params), ...match.params } }),
    signal: AbortSignal.timeout(6000),
  });
  // The site can be out before the database update is: to a caller that is the same as switched off.
  if (res.status === 404) return problem(request, 503, "api_off", "The ONUS API is switched off right now. Try again later.");
  if (!res.ok) throw new Error(`public_api answered ${res.status}`);
  const a = (await res.json()) as Answer | null;
  if (!a || typeof a.status !== "number") throw new Error("public_api gave no answer");

  const more: Record<string, string> = {};
  if (typeof a.limit === "number") {
    more["x-ratelimit-limit"] = String(a.limit);
    more["x-ratelimit-remaining"] = String(a.remaining ?? 0);
    more["x-ratelimit-reset"] = String(a.reset ?? 0);
  }
  if (typeof a.retry_after === "number") more["retry-after"] = String(a.retry_after);
  if (a.status === 401) more["www-authenticate"] = 'Bearer realm="ONUS API"';
  return respond(request, a.status, a.body, more);
}
