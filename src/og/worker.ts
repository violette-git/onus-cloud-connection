/**
 * ONUS Pages advanced-mode worker (_worker.js): link previews.
 *
 * _routes.json sends only /songs/*, /u/*, /requests/*, /collabs/*, /og/* and /radio/* here; every other
 * path is served as a static asset without running this code.
 *
 * - Page routes: serve index.html with the item's og: and twitter: tags in the head.
 * - /og/<kind>/<key>.png: a 1200 x 630 card drawn from the item's public row, cached at the edge.
 * - /songs/shared: where a share to the installed website lands when its service worker is asleep; on to the box.
 * - Anything unknown, private, missing or failing falls back to the default card, never an error page.
 * - /radio/status, /radio/upload, /radio/audio/<key>, /radio/remove: ONUS Radio (src/radio/routes.ts).
 *   They need the R2 binding RADIO; without it they answer 503 and nothing else changes.
 * - /collab/take, /collab/take-remove, /collab/audio/<key>: collab room take files (src/radio/collab.ts), same R2 binding.
 * - POST /api/song-cover/<song id>: finds the song's cover on its public Suno page (src/cover/route.ts).
 * - GET /api/suno-link/<code>: the song a short Suno link leads to, read from Suno's redirect alone (src/suno/route.ts).
 * - POST /api/chat/sync?room=<slug>, GET /api/chat/status: the ONUS chat <-> Discord bridge (src/chat/routes.ts).
 * - POST /api/discord/tick, POST /api/discord/interactions, POST /api/admin/discord/setup and
 *   GET /api/admin/discord/status: the live Discord panels, slash commands and role buttons (src/discord/routes.ts).
 * - GET /api/game/clip/<item>.mp3: one ONUS Guess clip, cut from the song file (src/game/routes.ts).
 * - POST /api/account/delete: deletes the signed-in person's account and their files in R2 (src/account/routes.ts).
 * - /api/picture, /api/picture/remove, /api/picture/<key>.jpg: uploaded profile pictures and banners (src/pictures/routes.ts).
 * - GET /embed/song/<id>, /embed/radio[/<station>] and /api/oembed: the ONUS player for other websites (src/embed/routes.ts).
 * - GET /api/v1/...: the public API for other apps, read only (src/publicApi/routes.ts).
 * - GET /sitemap.xml: public pages, songs and profiles for search engines (src/og/sitemap.ts), cached an hour.
 * - GET /api/social/status, POST /api/social/post, POST /api/social/tick: Bluesky auto-posting for the
 *   launch posts on /admin/posts (src/social/routes.ts). 404 until BSKY_HANDLE and BSKY_APP_PASSWORD are set.
 */
import { renderCard } from "./card";
import type { Item, Target } from "./meta";
import { DEFAULT_IMAGE_PATH, KIND_LABEL, defaultMeta, injectMeta, itemMeta, matchImage, matchPage, restPath, toItem } from "./meta";
import { deflateWithStream } from "./raster";
import { handleRadio, isRadioApi, type RadioEnv } from "../radio/routes";
import { handleCollab, isCollabApi } from "../radio/collab";
import { handleCover, isCoverApi } from "../cover/route";
import { handleSunoLink, isSunoLinkApi } from "../suno/route";
import { handleChat, isChatApi, type ChatEnv } from "../chat/routes";
import { handleDiscord, isDiscordApi, type DiscordEnv } from "../discord/routes";
import { handleSocial, isSocialApi, type SocialEnv } from "../social/routes";
import { reportWorkerError } from "./reportError";
import { handleAccount, isAccountApi } from "../account/routes";
import { handlePicture, isPictureApi } from "../pictures/routes";
import { handleGame, isGameApi } from "../game/routes";
import { handleEmbed, isEmbedPath } from "../embed/routes";
import { handlePublicApi, isPublicApi, publicApiFailed } from "../publicApi/routes";
import { SITEMAP_PATH, SITEMAP_TTL, sitemapXml } from "./sitemap";

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

interface Env extends RadioEnv, ChatEnv, DiscordEnv, SocialEnv {
  ASSETS: { fetch(input: Request | string, init?: RequestInit): Promise<Response> };
}
interface ExecutionContext {
  waitUntil(p: Promise<unknown>): void;
}
interface EdgeCache {
  match(req: Request | string): Promise<Response | undefined>;
  put(req: Request | string, res: Response): Promise<void>;
}

/** Row lookups are cached for 5 minutes; card images for a day (their URL carries a version). */
const DATA_TTL = 300;
const IMAGE_TTL = 86400;
/** Draw a page's card in the background when the page is served (see warmCard). */
const WARM_ON_PAGE = true;
/** Kill switch: false points every page at /og-default.png and never renders cards (for CPU limit trouble). */
const PER_ITEM_IMAGES = true;

function edgeCache(): EdgeCache | null {
  const c = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches;
  return c?.default ?? null;
}

async function lookup(t: Target, origin: string, ctx: ExecutionContext): Promise<Item | null> {
  const cache = edgeCache();
  const key = `${origin}/__og-data/v1/${t.kind}/${encodeURIComponent(t.key)}`;
  try {
    const hit = await cache?.match(key);
    if (hit) return toItem(t, await hit.json());
  } catch {
    /* A cache miss or a bad entry just means asking Supabase. */
  }
  let rows: unknown = null;
  try {
    const res = await fetch(`${__SUPABASE_URL__}/rest/v1/${restPath(t)}`, {
      headers: { apikey: __SUPABASE_KEY__, accept: "application/json" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    rows = await res.json();
  } catch {
    return null;
  }
  if (cache) {
    const body = JSON.stringify(rows);
    ctx.waitUntil(
      cache
        .put(key, new Response(body, { headers: { "content-type": "application/json", "cache-control": `public, max-age=${DATA_TTL}` } }))
        .catch(() => undefined),
    );
  }
  return toItem(t, rows);
}

async function page(request: Request, env: Env, ctx: ExecutionContext, t: Target): Promise<Response> {
  const url = new URL(request.url);
  const shell = await env.ASSETS.fetch(new URL("/", url).toString());
  const type = shell.headers.get("content-type") ?? "";
  if (!shell.ok || !type.includes("text/html")) return env.ASSETS.fetch(request);
  const [html, item] = await Promise.all([shell.text(), lookup(t, url.origin, ctx)]);
  let meta = item ? itemMeta(item, url.origin) : defaultMeta(url.origin);
  if (item && !PER_ITEM_IMAGES) {
    const plain = defaultMeta(url.origin);
    meta = { ...meta, image: plain.image, imageAlt: plain.imageAlt };
  }
  const headers = new Headers(shell.headers);
  headers.delete("content-length");
  headers.delete("etag");
  headers.set("cache-control", "public, max-age=0, must-revalidate");
  headers.set("x-onus-preview", item ? "item" : "default");
  if (item && WARM_ON_PAGE && PER_ITEM_IMAGES) ctx.waitUntil(warmCard(item, url.origin, url.host, ctx));
  return new Response(request.method === "HEAD" ? null : injectMeta(html, meta), { status: 200, headers });
}

async function defaultImage(request: Request, env: Env): Promise<Response> {
  const res = await env.ASSETS.fetch(new URL(DEFAULT_IMAGE_PATH, request.url).toString());
  const headers = new Headers(res.headers);
  headers.set("cache-control", "public, max-age=300");
  return new Response(request.method === "HEAD" ? null : res.body, { status: res.ok ? 200 : res.status, headers });
}

/** Draws the card for an item and stores it in the edge cache under `key`. */
async function renderAndCache(item: Item, key: string, host: string, ctx: ExecutionContext): Promise<Response> {
  const png = await renderCard(
    { kind: KIND_LABEL[item.kind], title: item.title, seed: item.id, plateTitle: item.kind === "song" ? item.title : undefined, handle: item.handle, tags: item.tags, footer: host },
    deflateWithStream,
  );
  const res = new Response(png as BodyInit, {
    headers: {
      "content-type": "image/png",
      "cache-control": `public, max-age=${IMAGE_TTL}`,
      "x-content-type-options": "nosniff",
    },
  });
  const cache = edgeCache();
  if (cache) ctx.waitUntil(cache.put(key, res.clone()).catch(() => undefined));
  return res;
}

/**
 * After a page is answered, draw its card in the background if this edge has not got it yet.
 * Link crawlers fetch the page first and the image a moment later, so the image is usually
 * waiting in the cache by then and its request costs almost no CPU.
 */
async function warmCard(item: Item, origin: string, host: string, ctx: ExecutionContext): Promise<void> {
  const cache = edgeCache();
  if (!cache) return;
  const key = itemMeta(item, origin).image;
  try {
    if (await cache.match(key)) return;
    await renderAndCache(item, key, host, ctx);
  } catch {
    /* The image request will try again. */
  }
}

async function image(request: Request, env: Env, ctx: ExecutionContext, t: Target): Promise<Response> {
  if (!PER_ITEM_IMAGES) return defaultImage(request, env);
  const url = new URL(request.url);
  const v = url.searchParams.get("v");
  const key = `${url.origin}${url.pathname}${v && /^[0-9a-z]{1,12}$/.test(v) ? `?v=${v}` : ""}`;
  const cache = edgeCache();
  try {
    const hit = await cache?.match(key);
    if (hit) return request.method === "HEAD" ? new Response(null, { headers: hit.headers }) : hit;
  } catch {
    /* Render below. */
  }
  const item = await lookup(t, url.origin, ctx);
  if (!item) return defaultImage(request, env);
  let res: Response;
  try {
    res = await renderAndCache(item, key, url.host, ctx);
  } catch {
    return defaultImage(request, env);
  }
  return request.method === "HEAD" ? new Response(null, { headers: res.headers }) : res;
}

/** /sitemap.xml, built from public rows and kept in the edge cache for an hour. */
async function sitemap(request: Request, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const key = `${url.origin}/__sitemap/v1`;
  const cache = edgeCache();
  let body: string | null = null;
  try {
    const hit = await cache?.match(key);
    if (hit) body = await hit.text();
  } catch {
    /* Build it below. */
  }
  if (body === null) {
    body = await sitemapXml(url.origin, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
    if (cache) {
      const stored = new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": `public, max-age=${SITEMAP_TTL}` } });
      ctx.waitUntil(cache.put(key, stored).catch(() => undefined));
    }
  }
  return new Response(request.method === "HEAD" ? null : body, {
    status: 200,
    headers: { "content-type": "application/xml; charset=utf-8", "cache-control": `public, max-age=${SITEMAP_TTL}`, "x-content-type-options": "nosniff" },
  });
}

/** Where caught worker errors are sent (log_client_error, shown in /admin/errors). */
const SB = { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ };

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === SITEMAP_PATH && (request.method === "GET" || request.method === "HEAD")) {
      try {
        return await sitemap(request, ctx);
      } catch (err) {
        reportWorkerError(ctx, SB, "sitemap", err, pathname);
        return env.ASSETS.fetch(request);
      }
    }
    if (isPublicApi(pathname)) {
      try {
        return await handlePublicApi(request, SB);
      } catch (err) {
        reportWorkerError(ctx, SB, "public-api", err, "/api/v1");
        return publicApiFailed(request);
      }
    }
    if (isAccountApi(pathname)) {
      try {
        return await handleAccount(request, env, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "account", err, pathname);
        return new Response(JSON.stringify({ error: "ONUS could not finish deleting your account just now. Try again in a minute." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isPictureApi(pathname)) {
      try {
        return await handlePicture(request, env, SB);
      } catch (err) {
        reportWorkerError(ctx, SB, "picture", err, pathname);
        return new Response(JSON.stringify({ error: "ONUS could not change your picture just now. Try again in a minute." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isCoverApi(pathname)) {
      try {
        return await handleCover(request, env, ctx, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "cover", err, pathname);
        return new Response(JSON.stringify({ cover_url: null, checked: false }), {
          status: 200,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isSunoLinkApi(pathname)) {
      try {
        return await handleSunoLink(request, ctx, SB);
      } catch (err) {
        reportWorkerError(ctx, SB, "suno-link", err, pathname);
        return new Response(JSON.stringify({ error: "unreachable" }), {
          status: 502,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isChatApi(pathname)) {
      try {
        return await handleChat(request, env, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "chat", err, pathname);
        return new Response(JSON.stringify({ relay: "on", error: "sync" }), {
          status: 200,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isDiscordApi(pathname)) {
      try {
        return await handleDiscord(request, env, ctx, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "discord", err, pathname);
        return new Response(JSON.stringify({ discord: "on", error: "Discord or ONUS did not answer just now." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isSocialApi(pathname)) {
      try {
        return await handleSocial(request, env, ctx, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "social", err, pathname);
        return new Response(JSON.stringify({ error: "Bluesky or ONUS did not answer just now. Try again in a minute." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isGameApi(pathname)) {
      try {
        return await handleGame(request, env, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "game", err, pathname);
        return new Response(JSON.stringify({ error: "The game hit a snag. Try again in a minute." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isEmbedPath(pathname)) {
      try {
        return await handleEmbed(request, ctx, SB);
      } catch (err) {
        reportWorkerError(ctx, SB, "embed", err, pathname);
        return new Response("The ONUS player did not load. Reload the page to try again.", {
          status: 500,
          headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isCollabApi(pathname)) {
      try {
        return await handleCollab(request, env, ctx, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "collab", err, pathname);
        return new Response(JSON.stringify({ error: "The collab room hit a snag. Try again in a minute." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    if (isRadioApi(pathname)) {
      try {
        return await handleRadio(request, env, ctx, { supabaseUrl: __SUPABASE_URL__, supabaseKey: __SUPABASE_KEY__ });
      } catch (err) {
        reportWorkerError(ctx, SB, "radio", err, pathname);
        return new Response(JSON.stringify({ error: "The radio hit a snag. Try again in a minute." }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    // Something shared to the installed website (manifest share_target) that its service worker did not catch, or this
    // address opened by hand: the box for adding songs, never an error. What was shared stays unread.
    if (pathname === "/songs/shared") return new Response(null, { status: 303, headers: { location: "/songs/new?shared=1&missed=1", "cache-control": "no-store" } });
    if (request.method !== "GET" && request.method !== "HEAD") return env.ASSETS.fetch(request);
    try {
      const img = matchImage(pathname);
      if (img) return await image(request, env, ctx, img);
      const pg = matchPage(pathname);
      if (pg) return await page(request, env, ctx, pg);
    } catch (err) {
      reportWorkerError(ctx, SB, "preview", err, pathname);
      /* Fall through to the plain static site. */
    }
    const res = await env.ASSETS.fetch(request);
    // Deeper app routes under a preview prefix (like /songs/<id>/family) are client routes.
    // The asset server normally falls back to index.html; make sure they never 404 here.
    if (res.status === 404 && (/^\/(songs|u|requests|collabs|radio)\//.test(pathname) || pathname === "/radio")) {
      return env.ASSETS.fetch(new URL("/", request.url).toString());
    }
    return res;
  },
};
