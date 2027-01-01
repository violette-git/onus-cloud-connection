/**
 *   GET /radio/levels/<song id>   how loud the song is at every moment, for the visualizer (src/lib/levels)
 *
 *   GET /radio/levels/feel        how every song feels and where its beats are, as JSON (src/lib/levels/feel.mjs)
 *
 * The files are made by the "Measure song levels" workflow and kept on the song-levels branch. 404 when the
 * song has none: it has no file of its own, or was added in the last hour. Cloudflare keeps a copy for an hour.
 */
export const LEVELS_BASE = "https://raw.githubusercontent.com/violette-git/onus-cloud-connection/song-levels";
/** About two hours of music. */
const MAX_BYTES = 900_000;
const PATH = /^\/radio\/levels\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

const none = (status: number, maxAge: number) => new Response(null, { status, headers: { "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store" } });

export async function handleLevels(request: Request): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return none(405, 0);
  const path = new URL(request.url).pathname;
  const all = path === "/radio/levels/feel";
  const id = path.match(PATH)?.[1];
  if (!id && !all) return none(404, 3600);
  try {
    const res = await fetch(all ? `${LEVELS_BASE}/feel.json` : `${LEVELS_BASE}/${id!.slice(0, 2)}/${id}`, {
      signal: AbortSignal.timeout(8000),
      cf: { cacheEverything: true, cacheTtlByStatus: { "200-299": 3600, "404": 600, "500-599": 0 } },
    } as RequestInit);
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return res.status === 404 ? none(404, 600) : none(502, 0);
    }
    const bytes = await res.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) return none(404, 600);
    return new Response(request.method === "HEAD" ? null : bytes, {
      status: 200,
      headers: { "content-type": all ? "application/json" : "application/octet-stream", "content-length": String(bytes.byteLength), "cache-control": `public, max-age=${all ? 3600 : 86400}`, "x-content-type-options": "nosniff" },
    });
  } catch {
    return none(502, 0);
  }
}
