/** "While you were away" on the Radio page. Its songs play in the bar at the bottom of the site, one after another. */
import { useQuery } from "@tanstack/react-query";
import { useEmbedPlayer, type FilePlay } from "../../lib/embedPlayer";
import { useAway } from "../../lib/features/away";
import { loadSongFile } from "../../lib/songFiles";
import { useRadioVisit } from "../../lib/radioVisits";
import { useToast } from "../Toast";
import { AwayPanel } from "./AwayPanel";
import { PlayKey } from "./PlayKey";
import { useRadioPlayer } from "./RadioPlayerProvider";

export function WhileAway({ className }: { className?: string }) {
  const { channelId, channelName, lineupQuery } = useRadioPlayer();
  // Before the station list answers the page can't know which station this is.
  useRadioVisit(channelId, lineupQuery.isSuccess || lineupQuery.isError);
  const away = useAway(channelId);
  const player = useEmbedPlayer();
  const toast = useToast();
  const songs = away.missed?.songs ?? [];
  // Asked for ahead of the press, because a browser only starts sound inside one.
  const files = useQuery({
    queryKey: ["song-file", "addresses", songs.map((s) => s.id).join()],
    enabled: songs.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<FilePlay[]> => {
      const audio = await Promise.all(songs.map((s) => loadSongFile(s.id)));
      return songs.flatMap((s, i) => (audio[i] ? [{ songId: s.id, title: s.title, audio: audio[i]!, handle: s.handle, cover_url: s.cover_url }] : []));
    },
  });
  const playAll = () => {
    if (player && files.data?.length) player.playAll(files.data);
    else toast.show(files.isLoading ? "Getting the songs ready. Press it again in a second." : "These songs can't play here right now. Open one to hear it on its page.");
  };
  return <AwayPanel away={away} station={channelName} playKey={(song) => <PlayKey song={song} />} onPlayAll={playAll} className={className} />;
}
