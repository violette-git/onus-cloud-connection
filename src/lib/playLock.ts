/**
 * One sound at a time, across the whole site and app.
 *
 * Every player that can make sound (the radio, each song file player, each YouTube or Vimeo video,
 * each loaded Suno or TikTok embed) registers here with an id and a stop() function. When one starts,
 * it claims the lock, and every other registered player is stopped. A second ONUS tab hears about the
 * claim through a BroadcastChannel and stops its own players too (best effort; old browsers skip it).
 *
 * Pure: no React and no DOM at import time, so playLock.test.mjs loads this file directly.
 * installMediaLock() is the one DOM part, called once by the radio provider in Layout.
 */

export type StopFn = () => void;

/** The little part of BroadcastChannel this module uses (a fake one in tests). */
export interface BusLike {
  postMessage(msg: unknown): void;
  addEventListener(type: "message", fn: (e: { data: unknown }) => void): void;
}

export interface PlayLock {
  /** Adds a player. Returns a function that removes it (and releases the lock if it held it). */
  register(id: string, stop: StopFn): () => void;
  /** This player starts: every other player stops, here and in other ONUS tabs. */
  claim(id: string): void;
  /** This player stopped on its own (pause, end). Others are not touched. */
  release(id: string): void;
  /** The id of the player holding the lock, or null. */
  owner(): string | null;
  /** Called whenever the owner changes. Returns an unsubscribe function. */
  subscribe(fn: (owner: string | null) => void): () => void;
}

interface Options {
  bus?: BusLike | null;
  /** Tells this tab's messages apart from other tabs'. */
  tabId?: string;
}

const CLAIM = "onus-play-claim";

export function createPlayLock({ bus = null, tabId = Math.random().toString(36).slice(2) }: Options = {}): PlayLock {
  const sources = new Map<string, StopFn>();
  const listeners = new Set<(owner: string | null) => void>();
  let current: string | null = null;

  const setOwner = (id: string | null) => {
    if (current === id) return;
    current = id;
    listeners.forEach((fn) => fn(id));
  };

  /** Stops every player except `keep`. One broken stop() never blocks the rest. */
  const stopAll = (keep: string | null) => {
    for (const [id, stop] of [...sources]) {
      if (id === keep) continue;
      try {
        stop();
      } catch {
        /* that player is already gone */
      }
    }
  };

  bus?.addEventListener("message", (e) => {
    const msg = e.data as { type?: unknown; tab?: unknown } | null;
    if (!msg || msg.type !== CLAIM || msg.tab === tabId) return;
    // Another ONUS tab started playing: everything here goes quiet.
    stopAll(null);
    setOwner(null);
  });

  return {
    register(id, stop) {
      sources.set(id, stop);
      return () => {
        if (sources.get(id) === stop) sources.delete(id);
        if (current === id) setOwner(null);
      };
    },
    claim(id) {
      setOwner(id);
      stopAll(id);
      try {
        bus?.postMessage({ type: CLAIM, tab: tabId });
      } catch {
        /* the other tabs just keep playing */
      }
    },
    release(id) {
      if (current === id) setOwner(null);
    },
    owner: () => current,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

function defaultBus(): BusLike | null {
  try {
    if (typeof BroadcastChannel !== "function" || typeof window === "undefined") return null;
    return new BroadcastChannel("onus-play-lock");
  } catch {
    return null;
  }
}

/** The one lock the site uses. */
export const playLock: PlayLock = createPlayLock({ bus: defaultBus() });

let counter = 0;
/** A fresh id for a player, like "youtube-3". */
export function newPlayerId(kind: string): string {
  counter += 1;
  return `${kind}-${counter}`;
}

/** Marks the radio's own audio elements, which the radio provider claims for itself. */
export const RADIO_MEDIA_ATTR = "data-onus-radio";

/**
 * Every <audio> and <video> on the page joins the lock without wiring each one: when one starts
 * playing it claims the lock (stopping the radio, videos and every other song), and it leaves the
 * lock when it pauses or ends. The radio's own elements are skipped; the radio claims for itself.
 * Returns a function that undoes it.
 */
export function installMediaLock(doc: Document, lock: PlayLock = playLock): () => void {
  const ids = new WeakMap<HTMLMediaElement, string>();
  const unregister = new Map<string, () => void>();
  const media = (e: Event): HTMLMediaElement | null => {
    const el = e.target as HTMLMediaElement | null;
    if (!el || typeof el.pause !== "function" || el.hasAttribute?.(RADIO_MEDIA_ATTR)) return null;
    return el;
  };
  const onPlay = (e: Event) => {
    const el = media(e);
    if (!el) return;
    let id = ids.get(el);
    if (!id) {
      id = newPlayerId("media");
      ids.set(el, id);
    }
    if (!unregister.has(id)) unregister.set(id, lock.register(id, () => el.pause()));
    lock.claim(id);
  };
  const onStop = (e: Event) => {
    const el = media(e);
    const id = el ? ids.get(el) : undefined;
    if (!id) return;
    unregister.get(id)?.();
    unregister.delete(id);
  };
  doc.addEventListener("play", onPlay, true);
  for (const type of ["pause", "ended", "emptied"]) doc.addEventListener(type, onStop, true);
  return () => {
    doc.removeEventListener("play", onPlay, true);
    for (const type of ["pause", "ended", "emptied"]) doc.removeEventListener(type, onStop, true);
    unregister.forEach((fn) => fn());
    unregister.clear();
  };
}
