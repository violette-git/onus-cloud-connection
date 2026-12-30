import { useState } from "react";
import { Link } from "react-router-dom";
import { Music2 } from "lucide-react";
import { displayName } from "../../lib/format";
import type { Song } from "../../lib/types";
import { SongCoverPlate } from "../CoverPlate";
import { MadeTagsView } from "../MadeTags";
import { StateIcon } from "../PlayCard";
import { SongMedia } from "../SongMedia";
import { cx } from "../ui";
import { useSongPress } from "./useSongPress";

const WORD = { idle: "Play", paused: "Play", playing: "Pause", open: "Show the player for" } as const;

/** The song a message carries: its cover, its name and a play button. */
export function SongInMessage({ song }: { song: Song | null | undefined }) {
  if (!song)
    return (
      <p className="flex items-center gap-2.5 rounded-card border border-dashed border-line bg-ink-900 px-3 py-3 text-sm text-fg-muted">
        <Music2 className="h-4 w-4 shrink-0" aria-hidden /> This song isn't on ONUS right now.
      </p>
    );
  return <Sent song={song} />;
}

function Sent({ song }: { song: Song }) {
  const [box, setBox] = useState(false);
  const { state, press } = useSongPress(song, () => setBox(true));
  return (
    <div data-testid="sent-song" className="w-[min(19rem,72vw)] rounded-card border-[1.5px] border-line bg-ink-900 p-2.5 text-fg">
      <div className="flex items-center gap-3">
        <Link to={`/songs/${song.id}`} tabIndex={-1} aria-hidden className="shrink-0">
          <SongCoverPlate song={song} title={song.title} tags={false} className="w-16" />
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/songs/${song.id}`} className="line-clamp-2 break-words font-display text-[0.9375rem] font-bold leading-snug text-fg hover:text-accent-text">
            {song.title}
          </Link>
          {song.owner && (
            <Link to={`/u/${song.owner.handle}`} className="block truncate text-xs text-fg-muted hover:text-fg">
              {displayName(song.owner)}
            </Link>
          )}
          <MadeTagsView song={song} className="mt-1" />
        </div>
        {!box && (
          <button
            type="button"
            onClick={press}
            aria-label={`${WORD[state]} ${song.title}`}
            className={cx(
              "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900",
              state === "playing" || state === "open" ? "border-accent bg-accent text-accent-fg" : "border-line text-fg hover:border-fg",
            )}
          >
            <StateIcon state={state} className="h-5 w-5" />
          </button>
        )}
      </div>
      {box && <SongMedia song={song} className="mt-3" />}
    </div>
  );
}
