import { useSyncExternalStore } from "react";
import type { AlertKind } from "./features/new/waiting";

/** Which slips drop in while ONUS is open, and whether they show a message's words. Kept on this device only. */
export type AlertPrefs = Record<AlertKind | "words", boolean>;

const KEY = "onus:alerts";
const EVENT = "onus:alerts-change";
const ALL: AlertPrefs = { messages: true, talk: true, likes: true, rest: true, words: true };
let cache: AlertPrefs | null = null;

export function readAlertPrefs(): AlertPrefs {
  if (cache) return cache;
  if (typeof window === "undefined") return ALL;
  let saved: Partial<AlertPrefs> = {};
  try {
    saved = (JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<AlertPrefs> | null) ?? {};
  } catch {
    /* storage is off: everything shows */
  }
  const on = (k: keyof AlertPrefs) => saved[k] !== false;
  cache = { messages: on("messages"), talk: on("talk"), likes: on("likes"), rest: on("rest"), words: on("words") };
  return cache;
}

function save(next: AlertPrefs) {
  cache = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* the choice still counts until the page reloads */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = null;
    cb();
  };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAlertPrefs(): [AlertPrefs, (part: Partial<AlertPrefs>) => void] {
  return [useSyncExternalStore(subscribe, readAlertPrefs, () => ALL), (part) => save({ ...readAlertPrefs(), ...part })];
}
