import { useSongButton, type SongState } from "../../lib/embedPlayer";
import type { Song } from "../../lib/types";

/** A song's play button in a message. `cantPlay` runs when nothing here can play it. The app has its own version of this file. */
export function useSongPress(song: Song, cantPlay: () => void): { state: SongState; press: () => void } {
  const bar = useSongButton(song);
  return { state: bar?.state ?? "idle", press: bar?.press ?? cantPlay };
}
