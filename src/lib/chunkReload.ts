/**
 * After a new version of ONUS goes live, a page that was loaded a moment before (or during the minute
 * the switch takes) can ask for a lazy screen file that its address no longer has, or does not have yet.
 * The browser then says "Failed to fetch dynamically imported module". One reload fixes it.
 *
 * reloadOnce() reloads the page at most once per 10 minutes per tab (kept in sessionStorage), so it can
 * never loop. If storage is blocked it does nothing, and the error card with its Reload button shows.
 */
const KEY = "onus-chunk-reload";
export const RELOAD_GAP_MS = 10 * 60_000;

const CHUNK_ERROR = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|ChunkLoadError|Loading chunk \S+ failed/i;

/** True when an error means a site file from another version could not load. */
export function isChunkLoadError(reason: unknown): boolean {
  const msg = reason instanceof Error ? `${reason.name}: ${reason.message}` : typeof reason === "string" ? reason : "";
  return CHUNK_ERROR.test(msg);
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

/** Reloads the page once for a version change. Returns true when a reload was started. */
export function reloadOnce(): boolean {
  if (typeof window === "undefined") return false;
  if (!shouldReload(sessionStore(), Date.now())) return false;
  window.location.reload();
  return true;
}

let installed = false;

/** Vite fires vite:preloadError when a screen's extra files fail to load. Call once from main.tsx. */
export function installChunkReload(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("vite:preloadError", (e) => {
    if (reloadOnce()) e.preventDefault();
  });
}
