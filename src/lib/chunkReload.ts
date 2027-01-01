/**
 * After a new version of ONUS goes live, a page that was loaded a moment before (or during the minute
 * the switch takes) can ask for a lazy screen file that its address no longer has, or does not have yet.
 * The browser then says "Failed to fetch dynamically imported module". One reload fixes it.
 *
 * reloadOnce() reloads the page at most once per 10 minutes per tab (kept in sessionStorage), so it can
 * never loop. If storage is blocked it does nothing, and the error card with its Reload button shows.
 *
 * During the switch a server can answer a site file's address with the home page. The browser keeps that wrong
 * answer for hours, so a plain reload would fail the same way every time. So the files are asked for again past
 * the browser's own copy first, and the page reloads when they are really there (freshReload).
 */
const KEY = "onus-chunk-reload";
export const RELOAD_GAP_MS = 10 * 60_000;

const CHUNK_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk \S+ failed/i;

/** True when an error means a site file from another version could not load. */
export function isChunkLoadError(reason: unknown): boolean {
  const msg = reason instanceof Error ? `${reason.name}: ${reason.message}` : typeof reason === "string" ? reason : "";
  if (!CHUNK_ERROR.test(msg)) return false;
  const file = siteFileIn(msg);
  if (file) failed.add(file);
  return true;
}

/** Site files that would not load, by address, as the browser's errors named them. */
const failed = new Set<string>();

/** The site file an error names, as a path, or null. */
export function siteFileIn(message: string): string | null {
  return /\/assets\/[\w.~-]+\.(?:js|css)/.exec(message)?.[0] ?? null;
}

/** The home page's own script, as a path: it changes with every version. */
export function entryOf(html: string): string | null {
  return /<script[^>]+src="(\/assets\/[^"]+\.js)"/.exec(html)?.[1] ?? null;
}

type Get = (url: string, init?: RequestInit) => Promise<Pick<Response, "ok" | "headers" | "text">>;

/** Asks for a site file past the browser's copy. False for the home page sent in its place. */
async function isReal(file: string, get: Get): Promise<boolean> {
  try {
    const res = await get(file, { cache: "reload" });
    return res.ok && !(res.headers.get("content-type") ?? "").toLowerCase().includes("text/html");
  } catch {
    return false;
  }
}

/** The same screens' files in another version: /assets/Radio-Old1.js is /assets/Radio-New2.js in the text of its first file. */
export function sameScreens(files: string[], entryText: string): string[] {
  const all = [...new Set(entryText.match(/assets\/[\w.~-]+\.(?:js|css)/g) ?? [])].map((f) => `/${f}`);
  // Vite ends a file's name with a dash and 8 characters that change with its content.
  const screen = (f: string) => f.replace(/-[\w-]{8}(\.(?:js|css))$/, "$1");
  const wanted = new Set(files.map(screen));
  return all.filter((f) => wanted.has(screen(f)));
}

/**
 * True when a reload will work: a newer version is up and its first file is there with the screens this page
 * could not load, or (same version) every file this page uses is. Asking also puts the real files in place of
 * the browser's wrong copies.
 */
export async function filesReady(entry: string | null, files: string[], get: Get, missing: string[] = []): Promise<boolean> {
  try {
    const now = entryOf(await (await get("/", { cache: "no-store" })).text());
    if (now && now !== entry) {
      if (!(await isReal(now, get))) return false;
      const next = missing.length ? sameScreens(missing, await (await get(now)).text()) : [];
      return (await Promise.all(next.map((f) => isReal(f, get)))).every(Boolean);
    }
  } catch {
    return false;
  }
  return (await Promise.all(files.map((f) => isReal(f, get)))).every(Boolean);
}

/** Waits until a reload will work, at most `ms`. Never throws. */
async function waitForFiles(ms: number): Promise<void> {
  const until = Date.now() + ms;
  const path = (el: Element) => new URL(el.getAttribute("src") ?? el.getAttribute("href") ?? "", window.location.href).pathname;
  const used = [...document.querySelectorAll('script[type="module"][src], link[rel="modulepreload"], link[rel="stylesheet"]')].map(path);
  const entry = used.find((f) => f.endsWith(".js") && document.querySelector(`script[src$="${f}"]`)) ?? null;
  const files = [...new Set([...used, ...failed])].filter((f) => f.startsWith("/assets/"));
  while (Date.now() < until) {
    const ready = await Promise.race([
      filesReady(entry, files, (url, init) => fetch(url, init), [...failed]),
      new Promise<boolean>((r) => setTimeout(() => r(false), Math.max(0, until - Date.now()))),
    ]);
    if (ready) return;
    await new Promise((r) => setTimeout(r, 2000));
  }
}

type Store = Pick<Storage, "getItem" | "setItem">;

/** Decides whether to reload now and records it. Pure apart from the store, for tests. */
export function shouldReload(store: Store | null, now: number): boolean {
  if (!store) return false;
  try {
    const last = Number(store.getItem(KEY) || 0);
    if (last && now - last < RELOAD_GAP_MS && now >= last) return false;
    store.setItem(KEY, String(now));
    // Read back: if the write did not stick (storage full or blocked), do not reload, so no loop.
    return store.getItem(KEY) === String(now);
  } catch {
    return false;
  }
}

function sessionStore(): Store | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Empties the offline copy of ONUS's site files (the service worker's "onus-assets-" cache).
 * During a deploy a site file can briefly be answered with the home page, and an older service
 * worker keeps that wrong answer. Clearing the copy lets the reload fetch the real files.
 * Never throws, and gives up after a second so a reload is never held back.
 */
export async function clearSiteFileCache(): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const work = (async () => {
      for (const name of await caches.keys()) if (name.startsWith("onus-assets-")) await caches.delete(name);
    })();
    await Promise.race([work, new Promise((r) => setTimeout(r, 1000))]);
  } catch {
    /* blocked storage: the reload still runs */
  }
}

/** Clears the site file copy, waits for the real files (at most `ms`), then reloads. The error card's Reload button uses it too. */
export function freshReload(ms = 8_000): void {
  if (typeof window === "undefined") return;
  void clearSiteFileCache()
    .then(() => waitForFiles(ms))
    .catch(() => undefined)
    .finally(() => window.location.reload());
}

let reloading = false;

/** Reloads the page once for a version change. Returns true when a reload was started, now or a moment ago. */
export function reloadOnce(): boolean {
  if (typeof window === "undefined") return false;
  if (reloading) return true;
  if (!shouldReload(sessionStore(), Date.now())) return false;
  reloading = true;
  freshReload(60_000);
  return true;
}

let installed = false;

/** Vite fires vite:preloadError when a screen's extra files fail to load. Call once from main.tsx. */
export function installChunkReload(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("vite:preloadError", (e) => {
    // Never preventDefault() here: Vite then hands the screen an empty file, which crashes it with "Cannot read
    // properties of undefined (reading 'default')" and the wrong card. Its own error says what really happened.
    isChunkLoadError((e as Event & { payload?: unknown }).payload); // notes which file it was
    reloadOnce();
  });
}
