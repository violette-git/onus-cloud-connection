/**
 * GET /radio/lyrics: SWITCHED OFF Dec 21 2026.
 *
 * This route used to read a Suno song's lyrics and style from Suno's back end (studio-api), which
 * Suno's terms don't allow (no scraping, nothing "through any means not intentionally made
 * available"). ONUS now never reads from Suno: artists paste their own lyrics and style. The route
 * stays only so older app builds get a plain answer (410 Gone) instead of an error page.
 */
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

function json(status: number, body: unknown, cache: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache, "x-content-type-options": "nosniff" },
  });
}

export const LYRICS_OFF_MESSAGE = "ONUS doesn't read lyrics from Suno anymore. Paste your lyrics and style yourself.";

export async function handleLyrics(request: Request, _ctx?: Ctx): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "Use GET." }, "no-store");
  return json(410, { error: LYRICS_OFF_MESSAGE, lyrics: "", style: "" }, "public, max-age=3600");
}
