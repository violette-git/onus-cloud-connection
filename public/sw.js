/*
 * ONUS service worker. Makes onus.social installable as an app and keeps a small offline page.
 *
 * What it touches (see routeFor):
 *   page loads (navigations)   network first, the offline page when there is no connection
 *   /assets/* (hashed by Vite) cache first, they never change under the same name
 *   app icons and the manifest stale while revalidate
 *   POST /songs/shared         something shared to the installed app (Share, then ONUS): kept on this device
 *                              for the one box for adding songs, which takes it from there (shareInWeb.ts)
 * What it never touches: anything else that is not GET, other sites (Supabase, radio.onus.social, R2), /api/*,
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
const VERSION = "v4";
const PREFIX = "onus-";
const SHELL_CACHE = `${PREFIX}shell-${VERSION}`;
const ASSET_CACHE = `${PREFIX}assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png", "/icons/icon-512.png", "/favicon.png"];
const MAX_ASSETS = 150;

/* What another app shared. src/lib/features/new/shareInWeb.ts reads the same cache: change both together. */
const SHARED_CACHE = `${PREFIX}shared-v1`;
const SHARED_ACTION = "/songs/shared";
const SHARED_PATH = "/songs/new?shared=1";
const SHARED_KEY = "/__shared/";
const SHARED_DAY = 24 * 60 * 60 * 1000;
const SHARED_KEEP = 5; // shares that wait at once, the newest ones
const SHARED_FILES = 20;
const SHARED_BYTES = 200 * 1024 * 1024; // all of the files of one share
const SHARED_FILE = /\.(mp3|m4a|wav|wave|zip)$/i;
const SHARED_TYPE = /^(audio\/|application\/(zip|x-zip-compressed)$)/i;

const NEVER_PATHS = /^\/(api|radio|og)\//;
const NEVER_EXT = /\.(m3u8|m3u|ts|m4s|mpd|aac|mp3|m4a|wav|ogg|oga|opus|flac|webm|mp4|weba)$/i;
const STATIC_FILES = new Set(["/manifest.webmanifest", "/favicon.png", "/apple-touch-icon.png", OFFLINE_URL]);

/**
 * Decides how a request is handled. Returns "navigate", "asset", "static", "shared", or null (not handled).
 * Pure, so scripts/pwa-test.mjs can check it.
 * @param {{url: string, method?: string, mode?: string, destination?: string, headers?: {get(name: string): string | null}}} req
 * @param {string} origin this site's origin
 */
function routeFor(req, origin) {
  const method = (req.method || "GET").toUpperCase();
  if (method !== "GET" && method !== "POST") return null;
  let url;
  try {
    url = new URL(req.url);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  if (method === "POST") return url.pathname === SHARED_ACTION && req.mode === "navigate" ? "shared" : null;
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
        const keep = new Set([SHELL_CACHE, ASSET_CACHE, SHARED_CACHE]);
        for (const name of await caches.keys()) {
          if (name.startsWith(PREFIX) && !keep.has(name)) await caches.delete(name);
        }
        await tidyShared().catch(() => undefined);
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
    if (kind === "navigate") {
      event.respondWith(networkFirst(event));
      // Once each time the worker wakes: a share nobody came back for is gone after a day.
      if (!tidied) event.waitUntil((tidied = tidyShared().catch(() => undefined)));
    } else if (kind === "shared") event.respondWith(takeShare(event.request));
    else if (kind === "asset") event.respondWith(cacheFirst(event.request));
    else if (kind === "static") event.respondWith(staleWhileRevalidate(event));
    // Anything else: no respondWith, so the browser fetches it as usual.
  });
}

/* ---------- shared from another app ---------- */
let tidied = null;

/** Each share is /__shared/<id>/about (its words and the names of its files) and /__shared/<id>/<n> (the files). */
function sharedParts(path) {
  const m = /^\/__shared\/(\d{13})-([a-z0-9]+)\/(about|\d+)$/.exec(path);
  return m && { id: `${m[1]}-${m[2]}`, at: Number(m[1]), part: m[3] };
}

/** Throws out shares older than a day, and all but the newest `most`. */
async function tidyShared(most = SHARED_KEEP, now = Date.now()) {
  if (!(await caches.has(SHARED_CACHE))) return;
  const cache = await caches.open(SHARED_CACHE);
  const list = (await cache.keys()).map((request) => ({ request, ...sharedParts(pathOf(request)) }));
  const fresh = [...new Set(list.filter((x) => x.id && now - x.at < SHARED_DAY).map((x) => x.id))].sort().reverse().slice(0, most);
  await Promise.all(list.filter((x) => !fresh.includes(x.id)).map((x) => cache.delete(x.request)));
}

/** Keeps what was shared and opens the box. Whatever goes wrong, the box opens. */
async function takeShare(request) {
  const go = (path) => Response.redirect(new URL(path, self.location.origin).href, 303);
  let form;
  try {
    form = await request.formData();
  } catch {
    return go(`${SHARED_PATH}&missed=1`);
  }
  const said = (name, most) => {
    const v = form.get(name);
    return typeof v === "string" ? v.slice(0, most) : "";
  };
  const text = said("text", 4000);
  const url = said("url", 2000);
  const about = { title: said("title", 300), text: url && !text.includes(url) ? `${text}\n${url}`.trim() : text, files: [], lost: false };
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10) || "0"}`;
  try {
    await tidyShared(SHARED_KEEP - 1);
    const cache = await caches.open(SHARED_CACHE);
    let room = SHARED_BYTES;
    for (const f of form.getAll("files")) {
      // An empty file box arrives as an empty file with no name.
      if (typeof f === "string" || (!f.size && !f.name)) continue;
      if (!SHARED_FILE.test(f.name) && !SHARED_TYPE.test(f.type)) continue;
      const n = about.files.length;
      if (!f.size || f.size > room || n >= SHARED_FILES) {
        about.lost = true;
        continue;
      }
      try {
        await cache.put(`${SHARED_KEY}${id}/${n}`, new Response(f, { headers: { "content-type": f.type || "application/octet-stream" } }));
        about.files.push({ name: String(f.name).slice(0, 300), type: f.type });
        room -= f.size;
      } catch {
        about.lost = true; // the phone is full
      }
    }
    // Written last: a share without it is not there yet.
    await cache.put(`${SHARED_KEY}${id}/about`, new Response(JSON.stringify(about), { headers: { "content-type": "application/json" } }));
  } catch {
    return go(`${SHARED_PATH}&missed=1`);
  }
  return go(SHARED_PATH);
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
