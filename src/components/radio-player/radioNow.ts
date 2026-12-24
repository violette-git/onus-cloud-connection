/**
 * Pure parts of the site-wide radio player: which route is the Radio page, what is on air in a few
 * plain fields, and when the mini player shows. No runtime imports, so the node test
 * (src/components/radio-player/radioNow.test.mjs) can load this file directly.
 */
import type { StreamShowing } from "../../lib/features/streamNow";

/** What is on the radio right now, in plain fields. */
export interface RadioNowInfo {
  /** The ONUS song on air (or coming up after a host break), or null. */
  songId: string | null;
  title: string | null;
  /** "@handle" when the song is by an ONUS member, else a free-text credit, else null. */
  artist: string | null;
  /** True while the listener is tuned in and the station is on the air. */
  playing: boolean;
}

export const NOTHING_ON: RadioNowInfo = { songId: null, title: null, artist: null, playing: false };

/** True on the Radio page itself (/radio, with or without a trailing slash), and on the app's station page. */
export function isRadioPath(pathname: string): boolean {
  return /^\/radio(\/station)?$/.test(pathname.replace(/\/+$/, ""));
}

/** The title shown for a stream item without one. */
export function streamFallbackTitle(kind: StreamShowing["kind"]): string {
  return kind === "voice" ? "On the mic" : kind === "live" ? "Live on air" : "The ONUS stream";
}

/** Now playing from the live stream. */
export function streamNowInfo(showing: StreamShowing | null, tunedIn: boolean): RadioNowInfo {
  if (!showing) return { ...NOTHING_ON, playing: tunedIn };
  return {
    songId: showing.song_id,
    title: showing.title ?? streamFallbackTitle(showing.kind),
    artist: showing.handle ? `@${showing.handle}` : (showing.artist ?? null),
    playing: tunedIn,
  };
}

/** The few fields of a shared clock song this needs. */
export interface ClockSong {
  track: { song_id: string | null; title: string; handle: string | null };
}

/** Now playing from the shared clock: the song on air, or the one the host is introducing. */
export function clockNowInfo(song: ClockSong | null, tunedIn: boolean, onAir: boolean): RadioNowInfo {
  if (!song) return { ...NOTHING_ON, playing: tunedIn && onAir };
  return {
    songId: song.track.song_id ?? null,
    title: song.track.title,
    artist: song.track.handle ? `@${song.track.handle}` : null,
    playing: tunedIn && onAir,
  };
}

/** The mini player shows once the listener has tuned in this visit, everywhere but the Radio page. */
export function showMiniPlayer(engaged: boolean, pathname: string): boolean {
  return engaged && !isRadioPath(pathname);
}

/** Two answers are the same, so the context value can stay put and its readers do not redraw. */
export function sameNow(a: RadioNowInfo, b: RadioNowInfo): boolean {
  return a.songId === b.songId && a.title === b.title && a.artist === b.artist && a.playing === b.playing;
}
