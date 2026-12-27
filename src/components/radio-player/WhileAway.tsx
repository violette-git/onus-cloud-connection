/**
 * "While you were away" in the app: under the player on Listen, and on the station page. Its songs go to the app's
 * player as a queue. AwayNote is the label on the cover that leads there, because the player fills the first screen.
 */
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { pressSongOn, songOn, stateWord, useSongPlayer } from "../../app/context";
import { fetchSongsByIds } from "../../app/songs";
import { useAway, type MissedSong } from "../../lib/features/away";
import { useRadioVisit } from "../../lib/radioVisits";
import { StateIcon } from "../PlayCard";
import { useToast } from "../Toast";
import { AwayPanel, playKeyClass } from "./AwayPanel";
import { useRadioPlayer } from "./RadioPlayerProvider";

const FROM = "While you were away";

function PlayKey({ song, onPlay }: { song: MissedSong; onPlay: () => void }) {
  const player = useSongPlayer();
  // The website's own frame has no such player: there the song's page plays it.
  if (!player)
    return (
      <Link to={`/songs/${song.id}`} className={playKeyClass(false)} aria-label={`Open ${song.title}`}>
        <ArrowUpRight className="h-5 w-5" aria-hidden />
      </Link>
    );
  const now = songOn(player);
  const state = now.id === song.id ? now.state : "idle";
  return (
    <button type="button" onClick={state === "idle" ? onPlay : () => pressSongOn(player)} className={playKeyClass(state !== "idle")} aria-label={`${stateWord[state]} ${song.title}`}>
      <StateIcon state={state} className="h-5 w-5" />
    </button>
  );
}

export function WhileAway({ className }: { className?: string }) {
  const radio = useRadioPlayer();
  const { channelId, channelName, lineupQuery, native, nativeState, tunedIn } = radio;
  // Before the station list and the phone answer, nobody knows which station this is, or whether it was on all along.
  const ready = (lineupQuery.isSuccess || lineupQuery.isError) && (!native || nativeState !== null);
  useRadioVisit(channelId, ready, { sounding: tunedIn, alongside: native && tunedIn });
  const away = useAway(channelId);
  const player = useSongPlayer();
  const toast = useToast();
  const navigate = useNavigate();
  const ids = (away.missed?.songs ?? []).map((s) => s.id);
  const full = useQuery({ queryKey: ["app-away-songs", ids.join()], enabled: ids.length > 0, queryFn: () => fetchSongsByIds(ids), staleTime: 5 * 60_000 });
  const play = async (id: string | null) => {
    if (!player) return navigate(`/songs/${id ?? ids[0]}`);
    const songs = full.data ?? (await fetchSongsByIds(ids).catch(() => []));
    if (songs.length && (await player.playSongs(songs, id, FROM))) return;
    if (id) navigate(`/songs/${id}`);
    else toast.show("None of these songs can play here. Tap one to open its page.");
  };
  return <AwayPanel away={away} station={channelName} playKey={(song) => <PlayKey song={song} onPlay={() => void play(song.id)} />} onPlayAll={() => void play(null)} className={className} />;
}

export function AwayNote() {
  const { channelId } = useRadioPlayer();
  const { missed } = useAway(channelId);
  if (!missed) return null;
  const go = () => {
    const title = document.getElementById("away-h");
    const still = document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    title?.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
    title?.focus({ preventScroll: true });
  };
  return (
    <button type="button" className="oa-awaynote" onClick={go}>
      <span>{missed.songs.length} songs while you were away</span>
      <ArrowDown aria-hidden />
    </button>
  );
}
