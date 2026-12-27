/**
 * The sleep timer: stops whichever player sounds at a time the listener picks. It lives outside the pages, so it goes on
 * while they change. The rules are in features/new/sleep.ts; the players join with registerSleepTarget.
 * Inside the phone app the phone's own player keeps the time (setSleepDriver), so it works with the screen off.
 */
import { useEffect, useState, useSyncExternalStore } from "react";
import { createSleepTimer, sleepOn, sleepText, type SleepState, type SleepTarget, type SleepTimer } from "./features/new/sleep";
import { playLock } from "./playLock";

export { SLEEP_CHOICES, sleepLeftText } from "./features/new/sleep";
export type { SleepSong, SleepState, SleepTarget } from "./features/new/sleep";

/** Players by their id in the play lock. Asked in turn, so one that knows no id of its own can say whose turn it is. */
const targets = new Map<string, { target: SleepTarget; mine: (owner: string | null) => boolean }>();

/** A player joins with what the timer needs of it. Returns a function that takes it out again. */
export function registerSleepTarget(id: string, target: SleepTarget, mine: (owner: string | null) => boolean = (owner) => owner === id): () => void {
  const entry = { target, mine };
  targets.set(id, entry);
  return () => {
    if (targets.get(id) === entry) targets.delete(id);
  };
}

/** Every player in the play lock stops, whatever it is. */
export function stopEverything(): void {
  playLock.claim("sleep-timer");
  playLock.release("sleep-timer");
}

/** A player that only knows how to stop (a video, another site's player): the play lock stops it. */
const others: SleepTarget = {
  playing: () => playLock.owner() !== null,
  song: () => null,
  level: () => undefined,
  pause: stopEverything,
};

function sounding(): SleepTarget | null {
  const owner = playLock.owner();
  for (const { target, mine } of targets.values()) if (mine(owner)) return target;
  return owner ? others : null;
}

export type SleepDriver = Pick<SleepTimer, "get" | "subscribe" | "set" | "endOfSong" | "clear"> & {
  /** Can "End of this song" be offered now? */
  hasSong: () => boolean;
};

/** A timer that runs in the page. */
export function pageDriver(target: () => SleepTarget | null): SleepDriver {
  const timer = createSleepTimer({ target });
  // A hidden page's clock may be slowed down: look at the time as soon as it is back.
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", timer.check);
  return { ...timer, hasSong: () => target()?.song() != null };
}

let driver: SleepDriver = pageDriver(sounding);
let drop: () => void = () => undefined;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((fn) => fn());
const follow = () => {
  drop();
  drop = driver.subscribe(tell);
};
follow();

/** The phone app hands the timer to the phone's own player. */
export function setSleepDriver(next: SleepDriver): void {
  driver.clear();
  driver = next;
  follow();
  tell();
}

export interface Sleep {
  state: SleepState;
  on: boolean;
  /** Milliseconds left, or null when it is off or the song's end is not known. */
  left: number | null;
  /** "in 12 min", "at the end of this song". Null when it is off. */
  text: string | null;
  hasSong: boolean;
  set: (minutes: number) => void;
  /** Ten more minutes on a running timer. */
  more: () => void;
  endOfSong: () => void;
  clear: () => void;
}

export function useSleep(): Sleep {
  const state = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => driver.get(),
    () => driver.get(),
  );
  const on = sleepOn(state);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [on, state]);
  // Right after a change the ticking clock is up to a second old.
  const t = Math.max(now, on ? Date.now() : 0);
  const left = state.at === null ? null : Math.max(0, state.at - t);
  return {
    state,
    on,
    left,
    text: sleepText(state, t),
    hasSong: driver.hasSong(),
    set: (minutes) => driver.set(minutes),
    more: () => driver.set((left ?? 0) / 60_000 + 10),
    endOfSong: () => driver.endOfSong(),
    clear: () => driver.clear(),
  };
}
