/**
 * GET /api/suno-link/<code>: the song a short Suno link (suno.com/s/<code>) leads to, for a signed-in person who
 * has just pasted one. Suno answers a short link with a signpost, a redirect whose Location header names the song
 * page, and that header is all ONUS looks at:
 *
 * - one request to suno.com/s/<code>, made only when someone pastes a link, and never followed (redirect: "manual");
 * - only the Location header is read. The body is thrown away unread, and no page or song data is ever opened;
 * - no cookies are sent, and the request says it is ONUS. It never pretends to be a browser.
 *
 * Answers: 200 {id, url}, or {error} with one of the words in LinkError. The code can only ever become a
 * suno.com/s/ address and the answer can only ever be a suno.com/song/ address, so this is no way to other sites.
 * Needs a sign-in. Good answers are kept at the edge for a month (a short link does not move), unknown ones for a
 * minute, each person gets ASKS_A_MINUTE new lookups, and when Suno says it is busy nobody here asks for a minute.
 */
import { json, whoIs, type RadioConfig } from "../radio/routes";

const PATH = /^\/api\/suno-link\/([A-Za-z0-9_-]{4,64})$/;
const SONG_PATH = /^\/song\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;
const TIMEOUT_MS = 6000;
export const ASKS_A_MINUTE = 30;
const KEEP_FOUND = 30 * 86400;
const KEEP_MINUTE = 60;

export type LinkError = "bad_code" | "sign_in" | "not_found" | "not_a_song" | "busy" | "unreachable";

interface EdgeCache {
  match(req: string): Promise<Response | undefined>;
  put(req: string, res: Response): Promise<void>;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

const STATUS: Record<LinkError, number> = { bad_code: 400, sign_in: 401, not_found: 404, not_a_song: 422, busy: 429, unreachable: 502 };
const no = (error: LinkError) => json(STATUS[error], { error });

export function isSunoLinkApi(pathname: string): boolean {
  return pathname.startsWith("/api/suno-link/");
}

/** Where a signpost points: a song's id, another page on Suno, Suno's front page (a code it doesn't know), or nowhere we trust. */
export function readSignpost(location: string | null): { id: string } | "home" | "other" | null {
  if (!location || location.length > 2000 || /[\s\\\u0000-\u001f\u007f]/.test(location)) return null;
  let to: URL;
  try {
    to = new URL(location, "https://suno.com/");
  } catch {
    return null;
  }
  if (to.protocol !== "https:" || (to.hostname !== "suno.com" && to.hostname !== "www.suno.com") || to.port || to.username || to.password) return null;
  const song = SONG_PATH.exec(to.pathname);
  if (song?.[1]) return { id: song[1].toLowerCase() };
  return to.pathname === "/" ? "home" : "other";
}

/** Asks Suno once where a code leads. */
async function askSuno(code: string, fetcher: typeof fetch): Promise<{ id: string } | LinkError> {
  let res: Response;
  try {
    res = await fetcher(`https://suno.com/s/${code}`, {
      method: "GET",
      redirect: "manual",
      headers: { "user-agent": "ONUS short link lookup (+https://onus.social)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return "unreachable";
  }
  await res.body?.cancel().catch(() => undefined);
  if (res.status === 404 || res.status === 410) return "not_found";
  if (res.status === 429 || res.status === 403 || res.status === 503) return "busy";
  if (res.status < 300 || res.status > 399) return "unreachable";
  const to = readSignpost(res.headers.get("location"));
  if (to === null) return "unreachable";
  return to === "home" ? "not_found" : to === "other" ? "not_a_song" : to;
}

function edgeCache(): EdgeCache | null {
  return (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
}

export async function handleSunoLink(request: Request, ctx: Ctx, cfg: RadioConfig, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "GET") return json(405, { error: "Use GET." });
  const code = PATH.exec(url.pathname)?.[1];
  if (!code) return no("bad_code");
  // Other websites can't use this: they get no CORS headers, can't send our sign-in, and are turned away here too.
  if (request.headers.get("sec-fetch-site") === "cross-site") return json(403, { error: "Not from here." });
  const who = await whoIs(request, cfg);
  if (who instanceof Response) return no(who.status === 401 ? "sign_in" : "unreachable");

  const cache = edgeCache();
  const base = `${url.origin}/__suno-link/v1`;
  const read = async (key: string): Promise<unknown> => {
    try {
      return (await (await cache?.match(`${base}/${key}`))?.json()) ?? null;
    } catch {
      return null;
    }
  };
  const keep = (key: string, value: unknown, seconds: number) => {
    const res = new Response(JSON.stringify(value), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${seconds}` } });
    if (cache) ctx.waitUntil(cache.put(`${base}/${key}`, res).catch(() => undefined));
  };
  const answer = (r: { id: string } | LinkError) => (typeof r === "string" ? no(r) : json(200, { id: r.id, url: `https://suno.com/song/${r.id}` }));

  const known = (await read(`code/${code}`)) as { id?: string; error?: LinkError } | null;
  if (known?.id) return answer({ id: known.id });
  if (known?.error) return answer(known.error);

  const mine = `calls/${who.id}/${Math.floor(Date.now() / 60_000)}`;
  const [resting, calls] = await Promise.all([read("resting"), read(mine)]);
  const asked = Number(calls) || 0;
  if (resting || asked >= ASKS_A_MINUTE) return no("busy");
  keep(mine, asked + 1, KEEP_MINUTE);

  const found = await askSuno(code, fetcher);
  if (typeof found === "object") keep(`code/${code}`, found, KEEP_FOUND);
  else if (found === "busy") keep("resting", true, KEEP_MINUTE);
  else if (found !== "unreachable") keep(`code/${code}`, { error: found }, KEEP_MINUTE);
  return answer(found);
}
