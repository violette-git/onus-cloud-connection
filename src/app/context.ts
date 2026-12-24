/** The app's song player as other pages see it. Kept apart from the player itself, so the website loads only this. */
import { createContext, useContext, type ComponentType } from "react";
import type { Song } from "../lib/types";
import type { QueueTrack, SongQueue } from "./queue";

export type Repeat = "off" | "one" | "all";

export interface SongPlayer {
  queue: SongQueue;
  /** The song loaded, playing or paused. */
  song: QueueTrack | null;
  playing: boolean;
  /** Seconds. */
  position: number;
  duration: number;
  repeat: Repeat;
  shuffled: boolean;
  /** What the listener used last: the small player and the lock screen are about this one. */
  source: "radio" | "song";
  /** True when the car or a voice ask started songs this app did not queue: they play, but the queue is not ours to change. */
  borrowed: boolean;
  /**
   * Plays a list from one song on, or from its first playable one with null (a random one on shuffle).
   * Songs with no file are left out. False when the tapped one has none, or none has.
   */
  playSongs: (songs: Song[], startId: string | null, from: string) => Promise<boolean>;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  previous: () => void;
  jump: (id: string) => void;
  seek: (seconds: number) => void;
  setRepeat: (r: Repeat) => void;
  setShuffled: (on: boolean) => void;
  /** Adds a song after the one playing ("next") or at the end ("last"). */
  add: (song: Song, where: "next" | "last") => Promise<void>;
  remove: (id: string) => void;
  move: (id: string, by: -1 | 1) => void;
  /** The app's own song rows, so every song list of the website turns into tap-to-play rows here. */
  Rows: ComponentType<{ songs: Song[]; from: string; numbered?: boolean }>;
}

export const SongPlayerContext = createContext<SongPlayer | null>(null);

/** The app's song player, or null on the website (which has none). */
export function useSongPlayer(): SongPlayer | null {
  return useContext(SongPlayerContext);
}
export function useSongs(): SongPlayer {
  const v = useContext(SongPlayerContext);
  if (!v) throw new Error("useSongs needs SongPlayerProvider (the app's layout).");
  return v;
}

/** The list a song row sits in, so pressing play lines the rest up behind it. Null for a row on its own. */
export const SongListContext = createContext<{ songs: Song[]; from: string } | null>(null);
