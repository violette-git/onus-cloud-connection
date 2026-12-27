/** A small round play button for a song in a list. In the app it plays in the app's own player. */
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { pressSongOn, songOn, stateWord, useSongPlayer } from "../../app/context";
import { fetchSongsByIds } from "../../app/songs";
import { StateIcon } from "../PlayCard";
import { playKeyClass } from "./AwayPanel";

export interface PlayKeySong {
  id: string;
  title: string;
  cover_url: string | null;
  handle: string | null;
}
export function PlayKey({ song, onPlay, from = "ONUS Radio" }: { song: PlayKeySong; onPlay?: () => void; from?: string }) {
  const player = useSongPlayer();
  const navigate = useNavigate();
  // The website's own frame has no such player: there the song's page plays it.
  if (!player)
    return (
      <Link to={`/songs/${song.id}`} className={playKeyClass(false)} aria-label={`Open ${song.title}`}>
        <ArrowUpRight className="h-5 w-5" aria-hidden />
      </Link>
    );
  const now = songOn(player);
  const state = now.id === song.id ? now.state : "idle";
  const play = async () => {
    const songs = await fetchSongsByIds([song.id]).catch(() => []);
    if (!(songs.length && (await player.playSongs(songs, song.id, from)))) navigate(`/songs/${song.id}`);
  };
  return (
    <button type="button" onClick={state === "idle" ? (onPlay ?? (() => void play())) : () => pressSongOn(player)} className={playKeyClass(state !== "idle")} aria-label={`${stateWord[state]} ${song.title}`}>
      <StateIcon state={state} className="h-5 w-5" />
    </button>
  );
}
