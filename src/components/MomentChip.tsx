import { Play } from "lucide-react";
import { momentText } from "../lib/features/new/moments";
import { useMomentPlayer } from "../lib/momentPlayer";
import { cx } from "./ui";

/** A time in a song. A press plays the song from there; for a song ONUS can't play itself, and with `still`, it is only the time. */
export function MomentChip({ songId, seconds, still = false, className }: { songId: string; seconds: number; still?: boolean; className?: string }) {
  const player = useMomentPlayer(songId);
  const text = momentText(seconds);
  const face = "inline-flex min-h-[26px] items-center gap-1 rounded-sm px-2 font-mono text-xs font-semibold tabular-nums";
  if (still || !player.canPlay)
    return (
      <span className={cx("inline-flex min-h-[44px] shrink-0 items-center", className)}>
        <span className={cx(face, "bg-ink-700 text-fg-soft")}>
          <span className="sr-only">At </span>
          {text}
        </span>
      </span>
    );
  // The press area is a thumb wide; the chip you see is smaller.
  return (
    <button type="button" onClick={() => player.playFrom(seconds)} className={cx("group/moment inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center focus-visible:outline-none", className)}>
      <span className={cx(face, "bg-accent-soft text-accent-text group-hover/moment:bg-accent group-hover/moment:text-accent-fg group-focus-visible/moment:ring-2 group-focus-visible/moment:ring-accent-ring")}>
        <Play className="h-3 w-3 fill-current" aria-hidden />
        <span className="sr-only">Play from </span>
        {text}
      </span>
    </button>
  );
}
