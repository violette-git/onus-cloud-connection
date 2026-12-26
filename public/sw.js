/*
 * ONUS service worker. Makes onus.social installable as an app and keeps a small offline page.
 *
 * What it touches (see routeFor):
 *   page loads (navigations)   network first, the offline page when there is no connection
 *   /assets/* (hashed by Vite) cache first, they never change under the same name
 *   app icons and the manifest stale while revalidate
 * What it never touches: anything not GET, other sites (Supabase, radio.onus.social, R2), /api/*,
 * /radio/* (audio and status), /og/*, live stream parts (.m3u8 .ts .m4s), audio and video files,
 * and range requests. Those go straight to the network as if this file did not exist.
 *
 * Updates: a new version installs and then waits. It takes over only after every ONUS tab and the
 * app window are closed (or a page posts {type: "SKIP_WAITING"}), so a playing radio is never cut.
 * Change VERSION to drop old caches.
 *
 * Right after a deploy, a request for a new site file can reach a server that still has the old
 * version, which answers with the home page (HTML) instead of the file. That answer is never cached
 * (assetLooksRight), and one already cached is thrown away and fetched again, so a page is never stuck.
 */
const VERSION = "v3";
const PREFIX = "onus-";
const SHELL_CACHE = `${PREFIX}shell-${VERSION}`;
const ASSET_CACHE = `${PREFIX}assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.png"];
const MAX_ASSETS = 150;

const NEVER_PATHS = /^\/(api|radio|og)\//;
const NEVER_EXT = /\.(m3u8|m3u|ts|m4s|mpd|aac|mp3|m4a|wav|ogg|oga|opus|flac|webm|mp4|weba)$/i;
const STATIC_FILES = new Set(["/manifest.webmanifest", "/favicon.png", "/apple-touch-icon.png", OFFLINE_URL]);

/**
 * Decides how a request is handled. Returns "navigate", "asset", "static", or null (not handled).
 * Pure, so scripts/pwa-test.mjs can check it.
 * @param {{url: string, method?: string, mode?: string, destination?: string, headers?: {get(name: string): string | null}}} req
 * @param {string} origin this site's origin
 */
function routeFor(req, origin) {
  if ((req.method || "GET").toUpperCase() !== "GET") return null;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname;
  if (NEVER_PATHS.test(path)) return null;
  if (NEVER_EXT.test(path)) return null;
  if (req.destination === "audio" || req.destination === "video" || req.destination === "track") return null;
  if (req.headers && req.headers.get && req.headers.get("range")) return null;
  if (path === "/sw.js") return null;
  if (req.mode === "navigate") return "navigate";
  if (path.startsWith("/assets/")) return "asset";
  if (path.startsWith("/icons/") || path.startsWith("/brand/") || STATIC_FILES.has(path)) return "static";
  return null;
}

/**
 * True when a response for a site file is the real file, not the home page sent in its place.
 * Pure, so scripts/pwa-test.mjs can check it.
 * @param {string} path the request path
 * @param {string | null} contentType the response content-type
 */
function assetLooksRight(path, contentType) {
  const type = (contentType || "").toLowerCase();
  if (/\.(js|mjs|css|woff2?|png|jpe?g|webp|svg|json|webmanifest)$/i.test(path) && type.includes("text/html")) return false;
  return true;
}

if (typeof self !== "undefined" && typeof self.addEventListener === "function") {
  self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(SHELL_CACHE).then((c) => Promise.all(PRECACHE.map((path) => keepPlain(c, path)))));
  });

  self.addEventListener("activate", (event) => {
    event.waitUntil(
      (async () => {
        const keep = new Set([SHELL_CACHE, ASSET_CACHE]);
        for (const name of await caches.keys()) {
          if (name.startsWith(PREFIX) && !keep.has(name)) await caches.delete(name);
        }
        if (self.registration.navigationPreload) {
          try {
            await self.registration.navigationPreload.enable();
          } catch {
            /* not supported */
          }
        }
        // Only pages with no service worker yet are picked up here (a new version waits for closed tabs).
        await self.clients.claim();
      })(),
    );
  });

  self.addEventListener("message", (event) => {
    if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
  });

  self.addEventListener("fetch", (event) => {
    const kind = routeFor(event.request, self.location.origin);
    if (kind === "navigate") event.respondWith(networkFirst(event));
    else if (kind === "asset") event.respondWith(cacheFirst(event.request));
    else if (kind === "static") event.respondWith(staleWhileRevalidate(event));
    // Anything else: no respondWith, so the browser fetches it as usual.
  });
}

/**
 * Keeps one file for later. Cloudflare answers /offline.html with a redirect to /offline, and a browser refuses
 * a redirected answer for a page load, so the plain content is kept instead.
 */
async function keepPlain(cache, path) {
  const res = await fetch(path, { cache: "reload" });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  await cache.put(path, res.redirected ? new Response(await res.blob(), { headers: { "content-type": res.headers.get("content-type") || "text/html; charset=utf-8" } }) : res);
}

async function networkFirst(event) {
  try {
    const preload = await event.preloadResponse;
    if (preload) return preload;
    return await fetch(event.request);
  } catch {
    const offline = await caches.match(OFFLINE_URL);
    return offline || new Response("You're offline.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}

function cacheable(res, path) {
  return Boolean(res && res.ok && !res.redirected && res.status === 200 && res.type === "basic" && assetLooksRight(path || "", res.headers.get("content-type")));
}

function pathOf(request) {
  try {
    return new URL(request.url).pathname;
  } catch {
    return "";
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSET_CACHE);
  const path = pathOf(request);
  const hit = await cache.match(request);
  if (hit && assetLooksRight(path, hit.headers.get("content-type"))) return hit;
  if (hit) await cache.delete(request);
  let res = await fetch(request);
  // The home page in place of the file: the browser keeps that for hours, so ask once more past its copy.
  if (res.ok && !assetLooksRight(path, res.headers.get("content-type"))) res = await fetch(request, { cache: "reload" });
  if (cacheable(res, path)) {
    await cache.put(request, res.clone());
    trim(cache);
  }
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request)
    .then(async (res) => {
      if (cacheable(res, pathOf(event.request))) await cache.put(event.request, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(fresh);
    return hit;
  }
  const res = await fresh;
  return res || Response.error();
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await cache.delete(keys[i]);
}
