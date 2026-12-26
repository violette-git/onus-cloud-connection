/**
 * How loud a song is at every moment, measured ahead of time (measure.mjs) and served by the worker at
 * /radio/levels/<song id>. The visualizer (components/Signal.tsx) draws from this and from the place in the
 * song. It never listens to the player: in the Android app the phone makes the sound, not the page, and on
 * an iPhone a song sent through Web Audio can go silent with the screen off.
 */
import { useQuery } from "@tanstack/react-query";
import { BANDS, FPS } from "./measure.mjs";

const BYTES = BANDS / 2;

export class Levels {
  readonly moments: number;
  readonly seconds: number;
  private data: Uint8Array;
  constructor(data: Uint8Array) {
    this.data = data;
    this.moments = Math.floor(data.length / BYTES);
    this.seconds = this.moments / FPS;
  }
  private raw(band: number, moment: number): number {
    if (moment < 0 || moment >= this.moments) return 0;
    const v = this.data[moment * BYTES + (band >> 1)]!;
    return (band & 1 ? v >> 4 : v & 15) / 15;
  }
  /** 0 to 1, at any second of the song and anywhere between two bands. */
  at(band: number, t: number): number {
    const f = t * FPS;
    const i = Math.floor(f);
    const b = Math.min(BANDS - 1, Math.floor(band));
    const now = (n: number) => this.raw(n, i) * (1 - (f - i)) + this.raw(n, i + 1) * (f - i);
    return band === b || b === BANDS - 1 ? now(b) : now(b) * (1 - (band - b)) + now(b + 1) * (band - b);
  }
  private average(from: number, to: number, t: number): number {
    let sum = 0;
    for (let b = from; b <= to; b++) sum += this.at(b, t);
    return sum / (to - from + 1);
  }
  low(t: number): number {
    return this.average(0, 2, t);
  }
  high(t: number): number {
    return this.average(8, 11, t);
  }
  /** 1 when a kick lands, gone a third of a second later. */
  hit(t: number): number {
    let most = 0;
    for (let k = 0; k < 7; k++) {
      const u = t - k * 0.05;
      most = Math.max(most, (this.low(u) - this.low(u - 0.1)) * Math.exp(-k * 0.42));
    }
    return Math.min(1, most * 2.2);
  }
}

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
  const bytes = new Uint8Array(await res.arrayBuffer());
  return bytes.length >= BYTES * FPS ? new Levels(bytes) : null;
}

/** A song's levels: undefined while they load, null when it has none. */
export function useLevels(songId: string | null | undefined): Levels | null | undefined {
  const q = useQuery({ queryKey: ["song-levels", songId ?? ""], queryFn: () => fetchLevels(songId!), enabled: Boolean(songId), staleTime: 60 * 60_000, gcTime: 10 * 60_000, refetchOnWindowFocus: false, retry: 1 });
  return songId ? (q.isError ? null : q.data) : null;
}
