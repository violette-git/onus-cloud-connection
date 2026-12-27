/**
 * The sleep timer inside the phone app. The phone's own player keeps the time, so it works with the screen off and in the
 * car. A build of the app without that gets the page's timer, which can pause the player but not turn it down.
 */
import { SLEEP_OFF, type SleepState } from "../lib/features/new/sleep";
import { playLock } from "../lib/playLock";
import { pageDriver, setSleepDriver, stopEverything, type SleepDriver } from "../lib/sleepTimer";
import { nativePlayer, type NativePlayerState } from "../native/onusPlayer";

let last: NativePlayerState | null = null;
/** When it said so: it speaks once a second. */
let lastAt = 0;
const hear = (st: NativePlayerState | null) => {
  if (!st) return;
  last = st;
  lastAt = Date.now();
};
const songKey = (st: NativePlayerState) => st.songId || `${st.currentId ?? ""}|${st.title ?? ""}`;

function phoneDriver(): SleepDriver {
  let state: SleepState = SLEEP_OFF;
  const listeners = new Set<() => void>();
  const read = (st: NativePlayerState) => {
    const next: SleepState = { at: st.sleepAt ?? null, endOfSong: st.sleepEndOfSong === true };
    // The end of a song is worked out anew every second: a small difference is no news.
    const same = next.endOfSong === state.endOfSong && (next.at === null || state.at === null ? next.at === state.at : Math.abs(next.at - state.at) < 1500);
    if (same) return;
    // The phone's time is up. Another site's player in the page is not the phone's to stop, so the page does it.
    const over = state.at !== null && next.at === null && !next.endOfSong && Date.now() > state.at - 1500;
    if (over && playLock.owner() === "app-embed") stopEverything();
    state = next.at === null && !next.endOfSong ? SLEEP_OFF : next;
    listeners.forEach((fn) => fn());
  };
  const listen = (st: NativePlayerState | null) => {
    hear(st);
    if (st) read(st);
  };
  void nativePlayer.getState().then(listen).catch(() => undefined);
  void nativePlayer.onState(listen);
  const ask = (work: Promise<void>) => void work.then(() => nativePlayer.getState()).then(listen).catch(() => undefined);
  return {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    set: (minutes) => ask(nativePlayer.setSleep({ minutes })),
    endOfSong: () => ask(nativePlayer.setSleep({ endOfSong: true })),
    clear: () => ask(nativePlayer.clearSleep()),
    hasSong: () => Boolean(last?.currentId),
  };
}

function olderBuild(): SleepDriver {
  void nativePlayer.getState().then(hear).catch(() => undefined);
  void nativePlayer.onState(hear);
  return pageDriver(() => {
    const st = last;
    if (!st?.currentId) return null;
    return {
      playing: () => last?.playing === true,
      song: () => {
        if (!last?.currentId) return null;
        const since = last.playing ? Math.min(2000, Date.now() - lastAt) : 0;
        return { key: songKey(last), leftMs: last.duration > 0 ? Math.max(0, last.duration - last.position - since) : null };
      },
      level: () => undefined,
      pause: () => void nativePlayer.pause(),
    };
  });
}

let started = false;
/** Once, when the app's screens start on a phone. */
export function startPhoneSleep(): void {
  if (started) return;
  started = true;
  setSleepDriver(nativePlayer.canSleep() ? phoneDriver() : olderBuild());
}
