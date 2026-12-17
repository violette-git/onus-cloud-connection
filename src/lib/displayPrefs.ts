import { useSyncExternalStore } from "react";

/**
 * Display choices that make ONUS calmer or easier to read. They are kept on this
 * device only (localStorage), not in the account, and applied as data attributes
 * on <html> so plain CSS can react to them.
 */
export interface DisplayPrefs {
  /** Stop animations, slides and hover lifts. */
  reduceMotion: boolean;
  /** Drop decorative glows and echoes, underline every link, add a little text spacing. */
  simple: boolean;
  /** Make text about 12 percent larger. */
  largeText: boolean;
}

const KEY = "onus:display";
const EVENT = "onus:display-change";
export const DEFAULT_PREFS: DisplayPrefs = { reduceMotion: false, simple: false, largeText: false };

let cache: DisplayPrefs | null = null;

export function readPrefs(): DisplayPrefs {
  if (cache) return cache;
  if (typeof window === "undefined") return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<DisplayPrefs>) : {};
    cache = {
      reduceMotion: parsed.reduceMotion === true,
      simple: parsed.simple === true,
      largeText: parsed.largeText === true,
    };
  } catch {
    cache = DEFAULT_PREFS;
  }
  return cache;
}

export function applyPrefs(p: DisplayPrefs) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  const set = (name: string, on: boolean, value = "on") => {
    if (on) html.setAttribute(name, value);
    else html.removeAttribute(name);
  };
  set("data-motion", p.reduceMotion, "reduce");
  set("data-simple", p.simple);
  set("data-text", p.largeText, "large");
}

export function savePrefs(next: DisplayPrefs) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Private mode or full storage: the choice still applies until the page reloads. */
  }
  applyPrefs(next);
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    applyPrefs(readPrefs());
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useDisplayPrefs(): [DisplayPrefs, (patch: Partial<DisplayPrefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, readPrefs, () => DEFAULT_PREFS);
  const update = (patch: Partial<DisplayPrefs>) => savePrefs({ ...readPrefs(), ...patch });
  return [prefs, update];
}
