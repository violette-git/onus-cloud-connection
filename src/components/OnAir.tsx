import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { songOn, useSongPlayer } from "../app/context";
import { clearOnAir, useIsOnAir, useOnAir } from "../lib/onAir";
import { cx } from "./ui";
import { MadeTags } from "./MadeTags";

const BARS = [
  { h: 55, d: 0.9 },
  { h: 95, d: 1.25 },
  { h: 40, d: 1.05 },
  { h: 75, d: 1.4 },
  { h: 60, d: 1.15 },
];

/**
 * Five level bars. Fake on purpose: ONUS cannot hear the Suno player, so they only say "someone is
 * listening here". aria-hidden. They move only under the moving variant (no reduced motion asked),
 * stay as still bars of different heights otherwise, and are hidden in Simpler look.
 */
export function SignalBars({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cx("signal-bars inline-flex h-3.5 items-end gap-[2px]", className)}>
      {BARS.map((b, i) => (
        <span key={i} className="block w-[3px] origin-bottom bg-current moving:animate-eq" style={{ height: `${b.h}%`, animationDuration: `${b.d}s` }} />
      ))}
    </span>
  );
}

/** Flare tape for a song that is on air. The words say Listening, never Playing. */
export function ListeningTape({ className }: { className?: string }) {
  return <span className={cx("tape listening-tape bg-flare", className)}>Listening</span>;
}

export type SongMark = "playing" | "paused" | "open" | null;
/**
 * What may be said about a song on its plate. In the app the player knows for a song with its own file. For one in
 * another site's player nobody can say if it sounds, unless the phone does, so its mark only says where it is.
 */
export function useSongMark(id: string): SongMark {
  const app = useSongPlayer();
  const onAir = useIsOnAir(id);
  const now = app ? songOn(app) : null;
  if (now) return now.id === id && now.state !== "idle" ? now.state : null;
  return onAir ? "playing" : null;
}
const MARKS = { playing: "Listening", paused: "Paused", open: "In player" };
export function MarkTape({ mark, className }: { mark: SongMark; className?: string }) {
  return mark && <span className={cx("tape listening-tape whitespace-nowrap bg-flare", className)}>{MARKS[mark]}</span>;
}

/**
 * The header strip while a song is marked as listening: the title links back to its page, and
 * Clear ends it (it also ends when another player is clicked, or after 8 minutes). The polite live
 * region is always in the page, so the change is announced once.
 */
export function OnAirStrip() {
  const song = useOnAir();
  return (
    <>
      <p className="sr-only" aria-live="polite">
        {song ? `Listening: ${song.title}` : ""}
      </p>
      {song && (
        <div className="border-t border-ink-600 bg-ink-900">
          <div className="container-onus flex min-h-11 items-center gap-3 py-1">
            <span className="flex shrink-0 items-center gap-2 text-flare-text" aria-hidden>
              <span className="h-2 w-2 rounded-full bg-flare" />
              <SignalBars />
            </span>
            <span className="label shrink-0 text-flare-text">Listening</span>
            <Link to={song.href} className="min-w-0 truncate text-sm font-semibold text-fg underline-offset-4 hover:text-accent-text hover:underline">
              {song.title}
            </Link>
            <MadeTags id={song.id} className="hidden shrink-0 sm:inline-flex" />
            <button
              type="button"
              onClick={clearOnAir}
              aria-label={`Clear listening: ${song.title}`}
              className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-sm border-[1.5px] border-line px-2.5 font-mono text-xs font-semibold uppercase text-fg-soft hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Clear
            </button>
          </div>
        </div>
      )}
    </>
  );
}
