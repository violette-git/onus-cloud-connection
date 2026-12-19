/**
 * GET /radio/lyrics?suno=<clip uuid>: the lyrics of a public Suno song, read on the server from Suno's
 * public clip API, so the song and radio forms can fill the lyrics box. The artist edits the text
 * before saving; this route only suggests it. Answers { lyrics, style }: lyrics (empty for
 * instrumentals) and the song's Suno style prompt (metadata.tags, comma separated style words, empty
 * when none), cached at the edge for a day. No key and no paid API.
 */
export const LYRICS_MAX = 6000;
export const STYLE_MAX = 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86400;

interface EdgeCache {
  match(req: Request | string): Promise<Response | undefined>;
  put(req: Request | string, res: Response): Promise<void>;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

/** Plain text only: no tags, no control characters, tidy line ends, capped length. */
export function cleanLyrics(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let s = raw.replace(/\r\n?/g, "\n");
  s = s.replace(/<[^>]*>/g, "");
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "");
  s = s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (s.length > LYRICS_MAX) s = s.slice(0, LYRICS_MAX).replace(/\s+\S*$/, "").trimEnd();
  return s;
}

/** Style text: no tags, no control characters, one line with single spaces, capped length. */
export function cleanStyle(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let s = raw.replace(/<[^>]*>/g, "");
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "");
  s = s.replace(/\s*[\r\n]+\s*/g, ", ").replace(/\s+/g, " ").replace(/(,\s*){2,}/g, ", ").replace(/^[,\s]+|[,\s]+$/g, "");
  if (s.length > STYLE_MAX) s = s.slice(0, STYLE_MAX).replace(/[,\s]+[^,\s]*$/, "").trimEnd();
  return s;
}

/** The style prompt in a Suno clip JSON: metadata.tags, empty when there is none. */
export function styleFromClip(clip: unknown): string {
  if (!clip || typeof clip !== "object") return "";
  const meta = (clip as { metadata?: unknown }).metadata;
  if (!meta || typeof meta !== "object") return "";
  return cleanStyle((meta as { tags?: unknown }).tags);
}

/** The lyrics in a Suno clip JSON: metadata.prompt, empty for instrumentals. */
export function lyricsFromClip(clip: unknown): string {
  if (!clip || typeof clip !== "object") return "";
  const meta = (clip as { metadata?: unknown }).metadata;
  if (!meta || typeof meta !== "object") return "";
  const m = meta as { prompt?: unknown; make_instrumental?: unknown; type?: unknown };
  if (m.make_instrumental === true) return "";
  // Suno's "gen" (and older "custom"/"edit"/"concat") clips keep the sung words in prompt. Other
  // types (uploads, stems) may keep a description there, so only these are read.
  if (typeof m.type === "string" && !["gen", "custom", "edit_crop", "concat", "edit_v3_export", "upsample"].includes(m.type)) return "";
  return cleanLyrics(m.prompt);
}

function json(status: number, body: unknown, cache: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache, "x-content-type-options": "nosniff" },
  });
}

export async function handleLyrics(request: Request, ctx: Ctx, fetcher: typeof fetch = fetch): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: "Use GET." }, "no-store");
  const url = new URL(request.url);
  const id = (url.searchParams.get("suno") ?? "").trim().toLowerCase();
  if (!UUID.test(id)) return json(400, { error: "Give a Suno song id." }, "no-store");
  const c = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default ?? null;
  // v2: answers carry style too, so older cached answers (lyrics only) are not reused.
  const ck = `https://onus-cache.internal/radio/lyrics/v2/${id}`;
  if (c) {
    const hit = await c.match(ck).catch(() => undefined);
    if (hit) return hit;
  }
  let res: Response;
  try {
    res = await fetcher(`https://studio-api.prod.suno.com/api/clip/${id}`, { headers: { accept: "application/json" } });
  } catch {
    return json(502, { error: "Suno did not answer. Type the lyrics in instead." }, "no-store");
  }
  if (res.status === 404) return json(404, { error: "No public Suno song has that id." }, "public, max-age=300");
  if (!res.ok) return json(502, { error: "Suno did not answer. Type the lyrics in instead." }, "no-store");
  let clip: unknown = null;
  try {
    clip = await res.json();
  } catch {
    return json(502, { error: "Suno sent something unexpected. Type the lyrics in instead." }, "no-store");
  }
  const out = json(200, { lyrics: lyricsFromClip(clip), style: styleFromClip(clip) }, `public, max-age=${DAY}`);
  if (c) ctx.waitUntil(c.put(ck, out.clone()).catch(() => undefined));
  return out;
}
