/**
 * The bar that plays songs (components/EmbedPlayer.tsx), as the rest of the site sees it. Two kinds of song:
 *   - one with its own file on ONUS: ONUS's player, so every button knows whether it plays and can pause it;
 *   - one without: another site's player in a frame. That player tells the page nothing and takes no orders, so
 *     no button here says it plays or is paused. It says "open", and a press shows where the controls are.
 */
import { createContext, useContext } from "react";
import { embedOf, type EmbedPlay } from "./embedPlay";
import { useSongFile } from "./songFiles";
import type { Song } from "./types";

/** A song with its own file. */
export interface FilePlay {
  songId: string;
  title: string;
  audio: string;
  handle?: string | null;
  cover_url?: string | null;
}
export type SongState = "idle" | "playing" | "paused" | "open";

export interface EmbedPlayer {
  /** Another site's player in the bar now. */
  embed: EmbedPlay | null;
  /** A song from its own file in the bar now, and whether it sounds. */
  file: FilePlay | null;
  playing: boolean;
  play: (embed: EmbedPlay) => void;
  /** With `from`, it starts at that second, also when it is the song that is on. */
  playFile: (file: FilePlay, from?: number) => void;
  /** Where the song in the bar is, in seconds. The length is 0 until it is known. */
  where: () => { at: number; length: number };
  /** Plays these one after another. Any other song ends the list. */
  playAll: (files: FilePlay[]) => void;
  /** Pause or go on. Only for a song with its own file. */
  toggle: () => void;
  stop: () => void;
  /** Points at the bar: its controls get the focus and light up for a moment. */
  show: () => void;
}

export const EmbedPlayerContext = createContext<EmbedPlayer | null>(null);

/** Null where there is no bar (a page drawn on its own): players then open in place, as they always did. */
export const useEmbedPlayer = (): EmbedPlayer | null => useContext(EmbedPlayerContext);

/** What the bar is doing with this song. */
export function songState(p: EmbedPlayer | null, songId: string | null | undefined): SongState {
  if (!p || !songId) return "idle";
  if (p.file?.songId === songId) return p.playing ? "playing" : "paused";
  return p.embed?.songId === songId ? "open" : "idle";
}
export const useSongState = (songId: string | null | undefined): SongState => songState(useEmbedPlayer(), songId);

export interface SongButton {
  state: SongState;
  /** It plays from its own file on ONUS. */
  own: boolean;
  press: () => void;
}
/** What a press does, in a word. */
export const stateWord: Record<SongState, string> = { idle: "Play", paused: "Play", playing: "Pause", open: "Show the player for" };

/** The button of a link that is no ONUS song with a file (a sample, a forum link). Null when it can't play in the bar. */
export function useEmbedButton(embed: EmbedPlay | null): SongButton | null {
  const player = useEmbedPlayer();
  if (!player || !embed) return null;
  const open = player.embed?.key === embed.key;
  return { state: open ? "open" : "idle", own: false, press: () => (open ? player.show() : player.play(embed)) };
}

type Playable = Pick<Song, "id" | "title"> & Partial<Pick<Song, "suno_url" | "suno_song_id" | "made_with" | "source_url" | "cover_url" | "owner">>;

/** A song's play button, wherever it stands: its own file when it has one, else its site's player. */
export function useSongButton(song: Playable): SongButton | null {
  const player = useEmbedPlayer();
  const audio = useSongFile(player ? song.id : null);
  if (!player) return null;
  const state = songState(player, song.id);
  if (state !== "idle") return { state, own: state !== "open", press: state === "open" ? player.show : player.toggle };
  if (audio) return { state, own: true, press: () => player.playFile({ songId: song.id, title: song.title, audio, handle: song.owner?.handle, cover_url: song.cover_url }) };
  const embed = embedOf({ suno_url: null, suno_song_id: null, source_url: null, ...song } as Parameters<typeof embedOf>[0]);
  return embed ? { state, own: false, press: () => player.play(embed) } : null;
}
