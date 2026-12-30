/** What a moment of a song (1:23) needs from the players, the radio too: where the song is now, and to play it from there. */
import { useQueryClient } from "@tanstack/react-query";
import { useEmbedPlayer } from "./embedPlayer";
import { ownMoment } from "./features/new/moments";
import { useRadioPlace } from "./radioPlace";
import { SONG_SELECT } from "./selects";
import { useSongFile } from "./songFiles";
import { supabase } from "./supabase";
import type { Song } from "./types";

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
  const player = useEmbedPlayer();
  const audio = useSongFile(player ? songId : null);
  const qc = useQueryClient();
  const here = player?.file?.songId === songId ? player : null;
  const radio = useRadioPlace();
  const onAir = () => (here ? null : radio(songId));
  return {
    canPlay: Boolean(player && audio),
    now: () => here?.where().at ?? onAir()?.at ?? null,
    own: () => {
      if (here) return ownMoment(here.where().at, here.where().length || null, here.playing);
      const r = onAir();
      return r?.heard ? r.at : null;
    },
    length: () => here?.where().length || onAir()?.length || null,
    playFrom: (seconds) => {
      if (!player || !audio) return;
      const play = (s: Song | null | undefined) => player.playFile({ songId, title: s?.title ?? "This song", audio, handle: s?.owner?.handle, cover_url: s?.cover_url }, seconds);
      const known = qc.getQueryData<Song>(["song", songId]);
      if (known || here) return play(known);
      void supabase.from("songs").select(SONG_SELECT).eq("id", songId).maybeSingle().then(({ data }) => play(data as Song | null));
    },
  };
}
