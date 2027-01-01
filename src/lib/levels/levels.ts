/**
 * How loud a song is at every moment, measured ahead of time (measure.mjs) and served by the worker at
 * /radio/levels/<song id>. The visualizer (components/Signal.tsx) draws from this and from the place in the
 * song. It never listens to the player: in the Android app the phone makes the sound, not the page, and on
 * an iPhone a song sent through Web Audio can go silent with the screen off.
 */
import { useQuery } from "@tanstack/react-query";
import { readLevels, type Levels } from "./decode";

export { Levels } from "./decode";

/** What is sounding: its levels, the second of it that is heard now, and how far through that is (0 to 1). */
export interface Sound {
  levels: Levels;
  t: number;
  p: number;
  /** Really sounding now, not paused or loading. */
  on: boolean;
  /** The radio station it plays on: each one moves its own way. */
  station?: string;
}

async function fetchLevels(songId: string): Promise<Levels | null> {
  const res = await fetch(`/radio/levels/${songId}`);
  // Not measured yet, or a song without a file of its own.
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("octet-stream")) throw new Error(`The levels answered ${res.status}.`);
  return readLevels(new Uint8Array(await res.arrayBuffer()));
}

/** A song's levels: undefined while they load, null when it has none. */
export function useLevels(songId: string | null | undefined): Levels | null | undefined {
  const q = useQuery({ queryKey: ["song-levels", songId ?? ""], queryFn: () => fetchLevels(songId!), enabled: Boolean(songId), staleTime: 60 * 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 });
  return songId ? (q.isError ? null : q.data) : null;
}
