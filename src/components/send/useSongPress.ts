import { pressSongOn, songOn, useSongPlayer, type PlayState } from "../../app/context";
import type { Song } from "../../lib/types";

/** A song's play button in a message: it goes to the app's player. `cantPlay` runs when nothing here can play it. The website has its own version of this file. */
export function useSongPress(song: Song, cantPlay: () => void): { state: PlayState; press: () => void } {
  const app = useSongPlayer();
  const on = app ? songOn(app) : null;
  const here = on?.id === song.id;
  const press = async () => {
    if (!app) return cantPlay();
    if (here) return pressSongOn(app);
    if (!(await app.playSongs([song], song.id, "Messages"))) cantPlay();
  };
  return { state: here ? on!.state : "idle", press: () => void press() };
}
