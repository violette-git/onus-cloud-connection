import { Play, Square } from "lucide-react";
import { cx } from "./ui";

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
  on = false,
}: {
  title: string;
  /** Whose player loads, like "Suno" or "TikTok". */
  source: string;
  onPlay: () => void;
  className?: string;
  /** Fill a tall box (TikTok) instead of a short row. */
  tall?: boolean;
  /** This one is playing in the bar at the bottom (EmbedPlayer.tsx), and a press stops it. */
  on?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={on ? `Stop ${title}` : `Play ${title} (loads the ${source} player)`}
      className={cx(
        "group flex w-full items-center gap-4 bg-ink-850 px-4 text-left transition-colors hover:bg-ink-800",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring",
        tall ? "h-full flex-col justify-center py-6 text-center" : "py-5",
        className,
      )}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition-transform group-hover:scale-105">
        {on ? <Square className="h-5 w-5 fill-current" aria-hidden /> : <Play className="ml-0.5 h-5 w-5" aria-hidden />}
      </span>
      <span className={cx("min-w-0", tall ? "max-w-full" : "flex-1")}>
        <span className="block truncate text-sm font-medium text-fg">{title}</span>
        <span className="block text-xs text-fg-subtle">{on ? `Playing in the ${source} player below` : `Press play to load the ${source} player`}</span>
      </span>
    </button>
  );
}
