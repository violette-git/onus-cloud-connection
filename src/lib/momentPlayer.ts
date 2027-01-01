/** What a moment of a song (1:23) needs from the players, the radio too: where the song is now, and to play it from there. */
import { useSongPlayer } from "../app/context";
import { usePlayables } from "../app/songs";
import { ownMoment } from "./features/new/moments";
import { useRadioPlace } from "./radioPlace";

export interface MomentPlayer {
  /** The song has its own file here, so a press can play it from any second. */
  canPlay: boolean;
  /** The second it is at, or null when it is not the song that is on or nobody can tell. */
  now: () => number | null;
  /** The second a new comment gets by itself: where the song sounds here, on the radio too, or where it was paused. */
  own: () => number | null;
  /** Its length in seconds, once known. */
  length: () => number | null;
  playFrom: (seconds: number) => void;
}

export function useMomentPlayer(songId: string): MomentPlayer {
  const app = useSongPlayer();
  const files = usePlayables(app ? [songId] : []);
  const file = files.data?.get(songId);
  const here = app && !app.embed && app.source === "song" && app.song?.id === songId ? app : null;
  const radio = useRadioPlace();
  const onAir = () => (here ? null : radio(songId));
  return {
    canPlay: Boolean(app && file),
    now: () => here?.position ?? onAir()?.at ?? null,
    own: () => {
      if (here) return ownMoment(here.position, here.duration || null, here.playing);
      const r = onAir();
      return r?.heard ? r.at : null;
    },
    length: () => here?.duration || onAir()?.length || (file?.duration_ms ?? 0) / 1000 || null,
    playFrom: (seconds) => void app?.playFrom(songId, seconds),
  };
}
