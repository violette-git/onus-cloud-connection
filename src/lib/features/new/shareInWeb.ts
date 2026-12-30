/**
 * What was shared to the installed website (Share in another app, then ONUS). public/sw.js catches it and keeps it in
 * this device's Cache Storage; this takes it out again. The names here and in public/sw.js go together.
 */
import type { SharedIn } from "./shareIn";

export const SHARED_CACHE = "onus-shared-v1";
const DAY = 24 * 60 * 60 * 1000;
const ABOUT = /\/__shared\/(\d{13})-[a-z0-9]+\/about$/;

type About = { title?: unknown; text?: unknown; lost?: unknown; files?: { name?: unknown; type?: unknown }[] };

/** The oldest share that waits, taken out of the store. Null when there is nothing (more). */
export async function webShareSource(store: CacheStorage | undefined = globalThis.caches, now = Date.now()): Promise<SharedIn | null> {
  if (!store || !(await store.has(SHARED_CACHE))) return null;
  const cache = await store.open(SHARED_CACHE);
  const waiting = (await cache.keys())
    .map((r) => ({ url: r.url, at: Number(ABOUT.exec(new URL(r.url).pathname)?.[1] ?? 0) }))
    .filter((x) => x.at)
    .sort((a, b) => a.at - b.at);
  for (const { url, at } of waiting) {
    const about = (await cache.match(url).then((r) => r?.json()).catch(() => null)) as About | null;
    // Only one tab gets it: deleting answers true once.
    if (!(await cache.delete(url))) continue;
    const base = url.slice(0, -"about".length);
    const files: File[] = [];
    let lost = about?.lost === true;
    for (const [n, f] of (Array.isArray(about?.files) ? about.files : []).entries()) {
      const kept = await cache.match(base + n);
      if (kept) files.push(new File([await kept.blob()], String(f.name || "song"), { type: String(f.type ?? "") }));
      else lost = true;
      await cache.delete(base + n);
    }
    if (about && now - at < DAY) return { title: String(about.title ?? ""), text: String(about.text ?? ""), files, ...(lost ? { lost } : {}) };
  }
  return null;
}
