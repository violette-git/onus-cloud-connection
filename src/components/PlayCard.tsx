import { ArrowDown, Pause, Play } from "lucide-react";
import { stateWord, type SongState } from "../lib/embedPlayer";
import { cx } from "./ui";

/** Play, Pause, or an arrow to the player at the bottom when only that one knows whether the song sounds. */
export function StateIcon({ state, className }: { state: SongState; className: string }) {
  if (state === "open") return <ArrowDown className={className} aria-hidden />;
  if (state === "playing") return <Pause className={cx("fill-current", className)} aria-hidden />;
  return <Play className={cx("ml-0.5", className)} aria-hidden />;
}

/**
 * The click-to-load card that stands in for a Suno or TikTok player until the listener presses Play.
 * Only one player sounds at a time on ONUS, and these players cannot be paused from the page, so
 * they load on that press and go back to this card when something else starts playing.
 * A real button: Tab reaches it, Enter or Space presses it, and the focus ring shows.
 */
export function PlayCard({
  title,
  source,
  onPlay,
  className,
  tall = false,
  state = "idle",
}: {
  title: string;
  /** Whose player loads, like "Suno" or "TikTok". "ONUS" for a song's own file. */
  source: string;
  onPlay: () => void;
  className?: string;
  /** Fill a tall box (TikTok) instead of a short row. */
  tall?: boolean;
  /** What the bar at the bottom (EmbedPlayer.tsx) is doing with this song. */
  state?: SongState;
}) {
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={state === "idle" && source !== "ONUS" ? `Play ${title} (loads the ${source} player)` : `${stateWord[state]} ${title}`}
      className={cx(
        "group flex w-full items-center gap-4 bg-ink-850 px-4 text-left transition-colors hover:bg-ink-800",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring",
        tall ? "h-full flex-col justify-center py-6 text-center" : "py-5",
        className,
      )}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition-transform group-hover:scale-105">
        <StateIcon state={state} className="h-5 w-5" />
      </span>
      <span className={cx("min-w-0", tall ? "max-w-full" : "flex-1")}>
        <span className="block truncate text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-fg-subtle">{state === "open" ? `Play and pause in the ${source} player below` : state === "playing" ? "Playing" : state === "paused" ? "Paused" : source === "ONUS" ? "Plays on ONUS" : `Press play to load the ${source} player`}</span>
      </span>
    </button>
  );
}
