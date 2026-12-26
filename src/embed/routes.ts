/**
 * The ONUS player for other websites.
 *
 *   GET /embed/song/<song id>       one song in a frame (?theme=paper for light pages)
 *   GET /embed/radio[/<station>]    one station in a frame
 *   GET /api/oembed?url=<address>   the same player as an oEmbed answer, for sites that turn links into players
 *
 * A song has sound here only when its artist switched that on (embed_song() and embed_radio() decide, and send no
 * file otherwise). The page itself is kept for a few minutes, so it never holds a file's address: client.ts asks
 * for that each time it opens, and a switch turned off counts at once.
 */
import { normalizeChannelId } from "../lib/features/radioChannels";
import {
  EMBED_ORIGIN,
  OEMBED_PATH,
  embedCode,
  frameTitle,
  oembedBox,
  parseEmbedPath,
  parseEmbedSong,
  parseEmbedUrl,
  type EmbedSong,
  type EmbedTarget,
} from "../lib/features/new/embed";
import { CSS, plainPage, songPage, stationPage } from "./page";

/** client.ts, bundled by scripts/build-worker.mjs. Tests that bundle the worker themselves go without. */
declare const __EMBED_JS__: string | undefined;
// A "</script" or "<!--" inside the code would end or upset the tag early.
const SCRIPT = (typeof __EMBED_JS__ === "string" ? __EMBED_JS__ : "").replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

const TTL = 300;
const STREAM = "https://radio.onus.social";

export interface EmbedConfig {
  supabaseUrl: string;
  supabaseKey: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}
interface EdgeCache {
  match(req: string): Promise<Response | undefined>;
  put(req: string, res: Response): Promise<void>;
}

export const isEmbedPath = (pathname: string): boolean => pathname === "/embed" || pathname.startsWith("/embed/") || pathname === OEMBED_PATH;

/** What one database function says, kept at the edge for a few minutes. Throws when it does not answer. */
async function ask(name: string, args: Record<string, string>, origin: string, ctx: Ctx, cfg: EmbedConfig): Promise<unknown> {
  const cache = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches?.default;
  const key = `${origin}/__embed/v1/${name}/${encodeURIComponent(Object.values(args).join("/"))}`;
  const hit = await cache?.match(key).catch(() => undefined);
  if (hit) return hit.json();
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(2500),
  });
  if (!res.ok) throw new Error(`${name} answered ${res.status}`);
  const data: unknown = await res.json();
  if (cache && data) {
    const kept = new Response(JSON.stringify(data), { headers: { "content-type": "application/json", "cache-control": `public, max-age=${TTL}` } });
    ctx.waitUntil(cache.put(key, kept).catch(() => undefined));
  }
  return data;
}

interface Station {
  id: string;
  name: string;
}

/** The database answers with the main station for one that is not on the dial. */
async function findStation(channel: string, origin: string, ctx: Ctx, cfg: EmbedConfig): Promise<Station> {
  const data = (await ask("embed_radio", { p_channel: channel }, origin, ctx, cfg)) as { channel?: { id?: unknown; name?: unknown } } | null;
  const name = data?.channel?.name;
  return { id: normalizeChannelId(data?.channel?.id) ?? channel, name: typeof name === "string" && name.trim() ? name.trim() : "ONUS Radio" };
}

const findSong = async (id: string, origin: string, ctx: Ctx, cfg: EmbedConfig): Promise<EmbedSong | null> => parseEmbedSong(await ask("embed_song", { p_song: id }, origin, ctx, cfg));

async function sha256(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return `'sha256-${btoa(String.fromCharCode(...bytes))}'`;
}
let policy: Promise<string> | null = null;
/** Any site may frame the player. What the player itself may load is as little as it needs. */
function contentPolicy(cfg: EmbedConfig): Promise<string> {
  policy ??= Promise.all([sha256(SCRIPT), sha256(CSS)]).then(([js, css]) =>
    [
      "default-src 'none'",
      `script-src ${js}`,
      `style-src ${css}`,
      "font-src 'self'",
      "media-src 'self'",
      `connect-src 'self' ${cfg.supabaseUrl} ${STREAM}`,
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors *",
    ].join("; "),
  );
  return policy;
}

async function html(request: Request, cfg: EmbedConfig, status: number, body: string): Promise<Response> {
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": status === 200 ? `public, max-age=${TTL}` : "no-store",
      "content-security-policy": await contentPolicy(cfg),
      "referrer-policy": "strict-origin",
      "x-robots-tag": "noindex",
      "x-content-type-options": "nosniff",
    },
  });
}

function json(request: Request, status: number, body: object): Response {
  return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": status === 200 ? `public, max-age=${TTL}` : "no-store",
      "access-control-allow-origin": "*",
      "x-content-type-options": "nosniff",
    },
  });
}

async function oembed(request: Request, url: URL, ctx: Ctx, cfg: EmbedConfig): Promise<Response> {
  const format = url.searchParams.get("format");
  if (format && format !== "json") return json(request, 501, { error: "Only format=json is answered here." });
  const target = parseEmbedUrl(url.searchParams.get("url"));
  const none = () => json(request, 404, { error: "No ONUS song or station at that address." });
  if (!target) return none();
  let title: string;
  let author: { author_name: string; author_url: string };
  let artist: string | null = null;
  try {
    if (target.kind === "song") {
      const s = await findSong(target.id, url.origin, ctx, cfg);
      if (!s) return none();
      title = s.title;
      artist = s.artist;
      author = { author_name: s.artist ?? "ONUS", author_url: `${EMBED_ORIGIN}${s.handle ? `/u/${encodeURIComponent(s.handle)}` : ""}` };
    } else {
      const station = await findStation(target.channel, url.origin, ctx, cfg);
      if (station.id !== target.channel) return none();
      title = station.name;
      author = { author_name: "ONUS Radio", author_url: `${EMBED_ORIGIN}/radio` };
    }
  } catch {
    return json(request, 503, { error: "ONUS did not answer just now. Try again in a minute." });
  }
  const box = oembedBox(url.searchParams.get("maxwidth"), url.searchParams.get("maxheight"));
  return json(request, 200, {
    version: "1.0",
    type: "rich",
    provider_name: "ONUS",
    provider_url: EMBED_ORIGIN,
    title: target.kind === "song" ? title : frameTitle(target, title),
    ...author,
    ...(target.kind === "song" ? { thumbnail_url: `${EMBED_ORIGIN}/og/song/${target.id}.png`, thumbnail_width: 1200, thumbnail_height: 630 } : {}),
    cache_age: TTL,
    html: embedCode(target, { title, artist }, box),
    ...box,
  });
}

export async function handleEmbed(request: Request, ctx: Ctx, cfg: EmbedConfig): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "OPTIONS" && url.pathname === OEMBED_PATH) return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET", "access-control-max-age": "86400" } });
  if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
  if (url.pathname === OEMBED_PATH) return oembed(request, url, ctx, cfg);

  const theme = url.searchParams.get("theme") === "paper" ? "paper" : "night";
  const target: EmbedTarget | null = parseEmbedPath(url.pathname);
  if (!target) return html(request, cfg, 404, plainPage("There is no player at this address.", theme));
  try {
    if (target.kind === "song") {
      const song = await findSong(target.id, url.origin, ctx, cfg);
      return song ? await html(request, cfg, 200, songPage(song, theme, SCRIPT)) : await html(request, cfg, 404, plainPage("This song is not on ONUS.", theme));
    }
    const station = await findStation(target.channel, url.origin, ctx, cfg);
    return await html(request, cfg, 200, stationPage(station.id, station.name, theme, SCRIPT));
  } catch {
    return html(request, cfg, 503, plainPage("The player did not load. Reload the page to try again.", theme));
  }
}
