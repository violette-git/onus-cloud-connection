/**
 * Anonymous usage counts for the owner console (contract: "Write-side tracking").
 *
 * track(kind, fields) queues one event; the queue is sent with supabase.rpc('track_events') every 10 s,
 * at 25 waiting events, and when the tab is hidden or closed. Each event carries a random browser id
 * (localStorage 'onus.aid'), never a name. Nothing is sent when the browser asks sites not to track
 * (Do Not Track) or the person switched "Share anonymous usage counts" off in Settings
 * (localStorage 'onus.noTrack' = '1'). Failures are dropped quietly: counting must never get in the way.
 *
 * Safe to import on the server: nothing touches window until track() runs in the browser.
 * The dev server (npm run dev) sends nothing, so local testing never lands in the counts.
 */
import { supabase } from "./supabase";
import { heardEnough, send, type SignalKind } from "./trendSignals";
import {
  TrackQueue,
  cleanFields,
  isOptedOut,
  isOwnComputer,
  makeAnonId,
  normalizePath,
  referrerHost,
  validAnonId,
  type TrackEvent,
  type TrackFields,
  type TrackKind,
} from "./trackCore";

export { normalizePath } from "./trackCore";
export type { TrackKind, TrackFields } from "./trackCore";

const AID_KEY = "onus.aid";
export const NO_TRACK_KEY = "onus.noTrack";
const REF_KEY = "onus.refSent";

const inBrowser = () => typeof window !== "undefined" && typeof document !== "undefined";

function store(kind: "local" | "session"): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

let memoryAid: string | null = null;

function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(out);
  else for (let i = 0; i < n; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
}

/** The random browser id used for counts (kept in localStorage, else for this page only). */
export function anonId(): string {
  if (memoryAid) return memoryAid;
  const ls = inBrowser() ? store("local") : null;
  try {
    const saved = ls?.getItem(AID_KEY);
    if (validAnonId(saved)) return (memoryAid = saved);
  } catch {
    /* storage blocked */
  }
  const id = makeAnonId(randomBytes);
  try {
    ls?.setItem(AID_KEY, id);
  } catch {
    /* in memory only */
  }
  return (memoryAid = id);
}

/** True when this browser should send nothing. */
export function trackingOff(): boolean {
  if (!inBrowser()) return true;
  let noTrack: string | null = null;
  try {
    noTrack = store("local")?.getItem(NO_TRACK_KEY) ?? null;
  } catch {
    noTrack = null;
  }
  const nav = navigator as Navigator & { doNotTrack?: string | null };
  const win = window as Window & { doNotTrack?: string | null };
  return isOptedOut({ doNotTrack: nav.doNotTrack ?? win.doNotTrack ?? null, noTrack });
}

/** Settings switch: true means counts are shared (the default). */
export function usageCountsShared(): boolean {
  try {
    return store("local")?.getItem(NO_TRACK_KEY) !== "1";
  } catch {
    return true;
  }
}

export function setUsageCountsShared(on: boolean): void {
  try {
    const ls = store("local");
    if (on) ls?.removeItem(NO_TRACK_KEY);
    else ls?.setItem(NO_TRACK_KEY, "1");
  } catch {
    /* storage blocked: nothing to remember */
  }
  if (!on) queue?.clear();
}

/* ---------------- sending ---------------- */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
let accessToken: string | null = null;
let hiding = false;

async function sendBatch(events: TrackEvent[]): Promise<void> {
  if (!events.length || trackingOff() || isOwnComputer(window.location.hostname)) return;
  if (hiding && SUPABASE_URL && SUPABASE_KEY && typeof fetch === "function") {
    // The page is going away: a keepalive request outlives it, supabase-js's fetch may not.
    await fetch(`${SUPABASE_URL}/rest/v1/rpc/track_events`, {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json", apikey: SUPABASE_KEY, authorization: `Bearer ${accessToken ?? SUPABASE_KEY}` },
      body: JSON.stringify({ p_events: events }),
    }).catch(() => undefined);
    return;
  }
  await supabase.rpc("track_events", { p_events: events }).then(
    () => undefined,
    () => undefined,
  );
}

let queue: TrackQueue | null = null;
let installed = false;

function getQueue(): TrackQueue {
  if (!queue) {
    queue = new TrackQueue({
      send: sendBatch,
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
    });
  }
  if (!installed) {
    installed = true;
    const flushHidden = () => {
      hiding = true;
      queue?.flush();
      hiding = false;
    };
    window.addEventListener("pagehide", flushHidden);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushHidden();
    });
    try {
      void supabase.auth.getSession().then(
        ({ data }) => {
          accessToken = data.session?.access_token ?? null;
        },
        () => undefined,
      );
      supabase.auth.onAuthStateChange((_e, session) => {
        accessToken = session?.access_token ?? null;
      });
    } catch {
      /* no auth: events go out signed out */
    }
  }
  return queue;
}

/** Count one thing that happened. Never throws, never waits. */
export function track(kind: TrackKind, fields?: TrackFields): void {
  try {
    if (!inBrowser() || import.meta.env.SSR || import.meta.env.DEV || trackingOff()) return;
    const f = cleanFields(fields);
    if (!f.path) f.path = normalizePath(window.location.pathname);
    getQueue().push({ kind, anon_id: anonId(), ...f });
    if (kind === "song_play" && f.song_id) void send("play", f.song_id);
  } catch {
    /* counting is best effort */
  }
}

/** Something trending counts (src/lib/trendSignals.ts). Signed in only, and never with usage counts off. */
export function signal(kind: SignalKind, songId: string | null | undefined): void {
  if (!songId || !inBrowser() || import.meta.env.SSR || import.meta.env.DEV || trackingOff()) return;
  void send(kind, songId);
}

/** A player says how far a song is, in seconds. Once enough was heard it counts as heard to the end. */
export function noteProgress(songId: string, seconds: number, length: number): void {
  if (heardEnough(songId, seconds, length)) signal("finish", songId);
}

/** Count a page view; the first one in a tab session also carries where the visit came from (host only). */
export function trackPageView(pathname: string): void {
  try {
    if (!inBrowser()) return;
    const fields: TrackFields = { path: normalizePath(pathname) };
    const ss = store("session");
    if (ss && !ss.getItem(REF_KEY)) {
      ss.setItem(REF_KEY, "1");
      const ref = referrerHost(document.referrer, window.location.host);
      if (ref) fields.ref = ref;
    }
    track("page_view", fields);
  } catch {
    /* best effort */
  }
}
