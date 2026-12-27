/** What a moment of a song (1:23) needs from the app's player: where the song is now, and to play it from there. */
import { useSongPlayer } from "../app/context";
import { usePlayables } from "../app/songs";

export interface MomentPlayer {
  /** The song has its own file here, so a press can play it from any second. */
  canPlay: boolean;
  /** The second it is at, or null when it is not the song that is on or nobody can tell. */
  now: () => number | null;
  /** Its length in seconds, once known. */
  length: () => number | null;
  playFrom: (seconds: number) => void;
}

export function useMomentPlayer(songId: string): MomentPlayer {
  const app = useSongPlayer();
  const files = usePlayables(app ? [songId] : []);
  const file = files.data?.get(songId);
  const here = app && !app.embed && app.source === "song" && app.song?.id === songId ? app : null;
  return {
    canPlay: Boolean(app && file),
    now: () => here?.position ?? null,
    length: () => here?.duration || (file?.duration_ms ?? 0) / 1000 || null,
    playFrom: (seconds) => void app?.playFrom(songId, seconds),
  };
}
