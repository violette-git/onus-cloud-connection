/** A small round play button for a song in a list. It plays in the bar at the bottom of the site. */
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { stateWord, useSongButton } from "../../lib/embedPlayer";
import { StateIcon } from "../PlayCard";
import { playKeyClass } from "./AwayPanel";

export interface PlayKeySong {
  id: string;
  title: string;
  cover_url: string | null;
  handle: string | null;
}
export function PlayKey({ song }: { song: PlayKeySong }) {
  const bar = useSongButton({ id: song.id, title: song.title, cover_url: song.cover_url, owner: song.handle ? { handle: song.handle, display_name: null, avatar_url: null } : null });
  if (!bar)
    return (
      <Link to={`/songs/${song.id}`} className={playKeyClass(false)} aria-label={`Open ${song.title}`}>
        <ArrowUpRight className="h-5 w-5" aria-hidden />
      </Link>
    );
  return (
    <button type="button" onClick={bar.press} className={playKeyClass(bar.state !== "idle")} aria-label={`${stateWord[bar.state]} ${song.title}`}>
      <StateIcon state={bar.state} className="h-5 w-5" />
    </button>
  );
}
