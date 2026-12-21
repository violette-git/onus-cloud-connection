import { useSyncExternalStore } from "react";

/**
 * "On air": the song someone last clicked or tabbed into. Suno's player is a cross-origin iframe,
 * so ONUS cannot know if sound is playing; it only knows focus went into the player (the window
 * blurs and document.activeElement becomes that iframe). So the wording is always "Listening",
 * never "Playing". Kept in memory only: no storage, no polling, no third-party calls.
 */
export interface OnAirSong {
  /** The ONUS song id. */
  id: string;
  title: string;
  /** Where the header chip links back to. */
  href: string;
}

const LIMIT_MS = 8 * 60 * 1000;
let current: OnAirSong | null = null;
let timer: number | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setOnAir(song: OnAirSong) {
  if (current && current.id === song.id && current.href === song.href) return;
  current = song;
  window.clearTimeout(timer);
  timer = window.setTimeout(clearOnAir, LIMIT_MS);
  emit();
}

export function clearOnAir() {
  window.clearTimeout(timer);
  if (!current) return;
  current = null;
  emit();
}

/** Clears the mark only if it is on this song (its player was closed). */
export function clearOnAirIf(id: string) {
  if (current?.id === id) clearOnAir();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function useOnAir(): OnAirSong | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

/** True when this song is the one marked as listening. */
export function useIsOnAir(id: string | undefined): boolean {
  const now = useOnAir();
  return Boolean(id && now?.id === id);
}
