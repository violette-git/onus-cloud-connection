/**
 * When this device last had each station on, or its page open, so the Radio page can show what aired since. Kept on
 * this device. The times are read before they are written, so opening the page never hides the gap that led to it.
 */
import { useEffect, useSyncExternalStore } from "react";
import { awayKey, lastKey, readTime, wasAway } from "./features/new/away";

const NOTE_MS = 60_000;
type Store = "localStorage" | "sessionStorage";

function get(store: Store, key: string): string | null {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}
function put(store: Store, key: string, value: string | null) {
  try {
    if (value === null) window[store].removeItem(key);
    else window[store].setItem(key, value);
  } catch {
    /* private mode: every visit is the first */
  }
}

const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

/** The station is on, or its page is open. alongside: it was on all the time (the phone's own player), so there is no gap. */
export function noteRadio(channel: string, alongside = false) {
  const now = Date.now();
  const last = readTime(get("localStorage", lastKey(channel)), now);
  if (!alongside && wasAway(last, now)) {
    // Kept for this visit: a reload or another page in between must not take the list away.
    put("sessionStorage", awayKey(channel), String(last));
    tell();
  }
  put("localStorage", lastKey(channel), String(now));
}

/** Not now: gone until the next time away. */
export function hideAway(channel: string) {
  put("sessionStorage", awayKey(channel), null);
  tell();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
/** The time to catch up from, or null when nobody was away. */
export function useAwaySince(channel: string): number | null {
  return useSyncExternalStore(
    subscribe,
    () => readTime(get("sessionStorage", awayKey(channel)), Date.now()),
    () => null,
  );
}

/** Notes the station once a minute while it is on or its page is seen, and once more on the way out. */
export function useRadioVisit(channel: string, on: boolean, { sounding = false, alongside = false } = {}) {
  useEffect(() => {
    if (!on) return;
    const note = () => noteRadio(channel, alongside);
    const look = () => {
      if (sounding || document.visibilityState === "visible") note();
    };
    look();
    const id = window.setInterval(look, NOTE_MS);
    document.addEventListener("visibilitychange", note);
    window.addEventListener("pagehide", note);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", note);
      window.removeEventListener("pagehide", note);
      note();
    };
  }, [channel, on, sounding, alongside]);
}
