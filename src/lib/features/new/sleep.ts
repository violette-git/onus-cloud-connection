/**
 * The sleep timer's rules: when it ends, how the sound goes down, and what it says. No imports, so sleep.test.mjs
 * loads this file directly. src/lib/sleepTimer.ts joins it to the players.
 */

/** Minutes a person can pick. */
export const SLEEP_CHOICES = [15, 30, 45, 60, 90] as const;
/** The sound goes down over the last part, then the player pauses. */
export const SLEEP_FADE_MS = 20_000;
/** Closer to its end than this, a song that gives way to another one has ended; before that somebody changed it. */
const ENDED_MS = 3_000;
/** A song with no known end (the live stream) is over when the next one is heard: then a short way down. */
const SHORT_FADE_MS = 4_000;
/** "End of this song" is about the song being heard: after this long with nothing playing it is forgotten. */
const FORGET_MS = 10 * 60_000;

export interface SleepState {
  /** When the sound stops (clock time, ms). Null when it is off, or while a song's end is not known. */
  at: number | null;
  endOfSong: boolean;
}
export const SLEEP_OFF: SleepState = { at: null, endOfSong: false };
export const sleepOn = (s: SleepState): boolean => s.at !== null || s.endOfSong;

/** How loud the player may be, 0 to 1, with this much time left. */
export const sleepLevel = (leftMs: number): number => Math.max(0, Math.min(1, leftMs / SLEEP_FADE_MS));

/** The time left in words: "42 min", "1 hr 5 min", "50 sec". */
export function sleepLeftText(leftMs: number): string {
  const s = Math.max(0, Math.ceil(leftMs / 1000));
  if (s < 60) return `${s} sec`;
  const min = Math.ceil(s / 60);
  if (min < 60) return `${min} min`;
  return min % 60 ? `${Math.floor(min / 60)} hr ${min % 60} min` : `${min / 60} hr`;
}

/** What the timer says while it runs. */
export function sleepText(s: SleepState, now: number): string | null {
  if (s.endOfSong) return "at the end of this song";
  return s.at === null ? null : `in ${sleepLeftText(s.at - now)}`;
}

/** The song in a player: anything that tells it from the next one, and how long it still goes on (null: not known). */
export interface SleepSong {
  key: string;
  leftMs: number | null;
}
/** The player that sounds now, as the timer sees it. */
export interface SleepTarget {
  playing: () => boolean;
  song: () => SleepSong | null;
  /** 0 to 1 of the listener's own volume. */
  level: (v: number) => void;
  /** Pause, never close. */
  pause: () => void;
}

interface Options {
  /** The player that sounds, or null when nothing does. Asked every time, so it may change. */
  target: () => SleepTarget | null;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export interface SleepTimer {
  get: () => SleepState;
  subscribe: (fn: () => void) => () => void;
  set: (minutes: number) => void;
  endOfSong: () => void;
  clear: () => void;
  /** Looks at the clock now, for a page that slept. */
  check: () => void;
}

/** Works from the end time, never from counted ticks, so a page the browser slows down still stops on time. */
export function createSleepTimer({ target, now = Date.now, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = (id) => clearTimeout(id as never) }: Options): SleepTimer {
  let state = SLEEP_OFF;
  let song: SleepSong | null = null;
  let shortFade = false;
  let heardAt = 0;
  let timer: unknown = null;
  /** The player that was turned down, to turn it up again. */
  let low: SleepTarget | null = null;
  const listeners = new Set<() => void>();

  const put = (next: SleepState) => {
    if (next.at === state.at && next.endOfSong === state.endOfSong) return;
    state = next;
    listeners.forEach((fn) => fn());
  };
  const loud = () => {
    low?.level(1);
    low = null;
  };
  const stop = () => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    song = null;
    shortFade = false;
  };
  const end = (t: SleepTarget | null) => {
    stop();
    // Paused first and turned up after, so nothing is heard at full volume on the way out.
    if (t?.playing()) t.pause();
    loud();
    put(SLEEP_OFF);
  };

  const check = () => {
    if (!sleepOn(state)) return;
    const t = target();
    if (t?.playing()) heardAt = now();
    else if (state.endOfSong && now() - heardAt > FORGET_MS) return end(null);
    if (state.endOfSong && !shortFade) {
      const cur = t?.song() ?? null;
      if (song && (!cur || cur.key !== song.key || !t?.playing())) {
        // By the clock, not by the last look: a page that slept past the end is past it.
        if (state.at !== null && state.at - now() < ENDED_MS) return end(t);
        if (cur && cur.key !== song.key && song.leftMs === null && t?.playing()) {
          shortFade = true;
          put({ at: now() + SHORT_FADE_MS, endOfSong: true });
        }
      }
      if (cur) song = cur;
      if (!shortFade) {
        const left = t?.playing() ? (cur?.leftMs ?? null) : null;
        // The end of a song is worked out again every time (someone may have moved in it), so small differences stay quiet.
        const at = left === null ? null : now() + left;
        if (at === null || state.at === null || Math.abs(at - state.at) > 1_500) put({ at, endOfSong: true });
        if (left !== null && left <= 300) return end(t);
        if (left !== null && t) fadeTo(t, sleepLevel(left));
        else loud();
      }
    }
    if (state.at !== null && (shortFade || !state.endOfSong)) {
      const left = state.at - now();
      if (left <= 0) return end(t);
      if (t?.playing()) fadeTo(t, shortFade ? left / SHORT_FADE_MS : sleepLevel(left));
      else loud();
    }
    const left = state.at === null ? 1_000 : state.at - now();
    if (timer !== null) clearTimer(timer);
    timer = setTimer(check, left <= SLEEP_FADE_MS ? Math.max(20, Math.min(200, left)) : Math.min(1_000, left - SLEEP_FADE_MS));
  };
  const fadeTo = (t: SleepTarget, share: number) => {
    if (low && low !== t) loud();
    const v = Math.max(0, Math.min(1, share));
    if (v >= 1 && !low) return;
    t.level(v);
    low = v < 1 ? t : null;
  };

  return {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    set(minutes) {
      stop();
      put({ at: now() + Math.max(0, minutes) * 60_000, endOfSong: false });
      check();
    },
    endOfSong() {
      stop();
      heardAt = now();
      put({ at: null, endOfSong: true });
      check();
    },
    clear() {
      stop();
      loud();
      put(SLEEP_OFF);
    },
    check,
  };
}
