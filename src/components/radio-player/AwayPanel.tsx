/**
 * "While you were away": the best songs a station played since this listener last had it on. Only the list and its
 * words; WhileAway.tsx says what a press on play does. It stands under the player and never moves it.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import { airedAgo, missedLine, type Away, type MissedSong } from "../../lib/features/away";
import { SongCoverPlate } from "../CoverPlate";
import { MadeTags } from "../MadeTags";
import { Button, cx } from "../ui";

/** Every play button in the list: a finger's size, and lit while its song is on. */
export const playKeyClass = (on: boolean): string =>
  cx(
    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
    on ? "border-accent bg-accent text-accent-fg" : "border-line text-fg hover:border-fg hover:bg-ink-800",
  );

export function AwayPanel({ away, station, playKey, onPlayAll, className }: { away: Away; station: string; playKey: (song: MissedSong) => ReactNode; onPlayAll: (songs: MissedSong[]) => void; className?: string }) {
  const [hidden, setHidden] = useState(false);
  const said = useRef<HTMLParagraphElement>(null);
  // The button that was pressed is gone with the list, so the focus lands on what happened.
  useEffect(() => {
    if (hidden) said.current?.focus({ preventScroll: true });
  }, [hidden]);
  const { loading, missed } = away;
  if (!missed && !loading)
    return hidden ? (
      <p ref={said} tabIndex={-1} role="status" className="sr-only">
        Hidden. The next list comes the next time you're away.
      </p>
    ) : null;
  const now = Date.now();
  return (
    <section id="away" aria-labelledby="away-h" data-testid="away-panel" className={className} aria-busy={loading || undefined}>
      <h2 id="away-h" tabIndex={-1} className="text-2xl font-[750] focus:outline-none">
        While you were away
      </h2>
      <span className="tape-rule" aria-hidden />
      {!missed ? (
        <div className="mt-4 space-y-3" aria-hidden>
          <div className="skeleton h-5 w-2/3" />
          <div className="skeleton h-[272px] w-full" />
        </div>
      ) : (
        <>
          <p className="mt-3 text-fg-soft">{missedLine(missed, station)}</p>
          <ol className="away-list mt-4 grid border-t border-ink-600 sm:grid-cols-2 sm:gap-x-8">
            {missed.songs.map((s) => (
              <li key={s.id} className="flex min-w-0 items-center gap-3 border-b border-ink-600 py-3" data-testid="away-song">
                <Link to={`/songs/${s.id}`} tabIndex={-1} aria-hidden className="shrink-0">
                  <SongCoverPlate song={s} title={s.title} tags={false} className="w-14" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/songs/${s.id}`} className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere] hover:text-accent-text hover:underline">
                    {s.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
                    <MadeTags id={s.id} song={s} />
                    {s.handle && (
                      <Link to={`/u/${s.handle}`} className="min-w-0 truncate font-mono hover:text-fg hover:underline">
                        @{s.handle}
                      </Link>
                    )}
                    <span className="whitespace-nowrap">{airedAgo(s.at, now)}</span>
                  </div>
                </div>
                {playKey(s)}
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={() => onPlayAll(missed.songs)}>
              <Play className="h-4 w-4 fill-current" aria-hidden /> Play them all
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setHidden(true);
                away.hide();
              }}
            >
              Not now
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
