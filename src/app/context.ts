/** The app's song player as other pages see it. Kept apart from the player itself, so the website loads only this. */
import { createContext, useContext, type ComponentType } from "react";
import type { Song } from "../lib/types";
import type { EmbedPlay } from "./embed";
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
  /** A song with no file on ONUS, playing in its own site's player at the bottom of the app (embed.ts). */
  embed: EmbedPlay | null;
  playEmbed: (embed: EmbedPlay) => void;
  stopEmbed: () => void;
  /** Whether that player sounds, or null where nobody can tell. Then no button says it plays or is paused. */
  embedSounds: boolean | null;
  /** Pause or go on in that player. Only where embedSounds is known. */
  toggleEmbed: () => void;
  /** Points at that player: it gets the focus and lights up for a moment. */
  showEmbed: () => void;
  /**
   * Plays a list from one song on, or from its first playable one with null (a random one on shuffle).
   * Songs with no file are left out of the queue. When the tapped one has none, or none has, it plays on its
   * own in its site's player. False when that can't be done either. `at` is the second the first one starts at.
   */
  playSongs: (songs: Song[], startId: string | null, from: string, at?: number) => Promise<boolean>;
  /** Plays one song from a second on. The queue stays when the song is in it. */
  playFrom: (songId: string, seconds: number) => Promise<void>;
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

/** The song on now, whichever way it plays. Null while the radio is the one in use. */
export function songOn(p: SongPlayer): { id: string | null; state: PlayState } {
  if (p.embed) return { id: p.embed.songId, state: embedState(p) };
  return p.source === "song" && p.song ? { id: p.song.id, state: p.playing ? "playing" : "paused" } : { id: null, state: "idle" };
}
/** "open": in another site's player, which alone knows whether it sounds. */
export type PlayState = "idle" | "playing" | "paused" | "open";
export const embedState = (p: SongPlayer): PlayState => (!p.embed ? "idle" : p.embedSounds === null ? "open" : p.embedSounds ? "playing" : "paused");
/** A press on the song that is on: pause or go on, or show the player that has those buttons. */
export const pressSongOn = (p: SongPlayer): void => (!p.embed ? p.toggle() : p.embedSounds === null ? p.showEmbed() : p.toggleEmbed());
/** What a press does, in a word. */
export const stateWord: Record<PlayState, string> = { idle: "Play", paused: "Play", playing: "Pause", open: "Show the player for" };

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
