import { ArrowBigDown, ArrowBigUp } from "lucide-react";
import { shortCount } from "../../lib/conversation";
import { cx } from "../ui";

/** Up and down arrows with the score between them, Reddit style. Both arrows are toggles. */
export function VoteArrows({
  ups,
  downs,
  mine,
  onVote,
  about,
  className,
}: {
  ups: number;
  downs: number;
  mine: number;
  onVote: (pressed: 1 | -1) => void;
  /** "Demo You's comment", for screen readers. */
  about: string;
  className?: string;
}) {
  const net = ups - downs;
  const arrow =
    "inline-flex h-8 w-8 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
  return (
    <div
      className={cx(
        "inline-flex items-center rounded-full border",
        mine === 1 ? "border-accent/50 bg-accent-soft" : mine === -1 ? "border-riso-sky/50 bg-riso-sky/10" : "border-ink-600 bg-ink-900",
        className,
      )}
      role="group"
      aria-label={`Votes on ${about}`}
    >
      <button
        type="button"
        onClick={() => onVote(1)}
        aria-pressed={mine === 1}
        aria-label={mine === 1 ? "Remove your upvote" : "Upvote"}
        className={cx(arrow, mine === 1 ? "text-accent-text" : "text-fg-muted hover:bg-ink-800 hover:text-accent-text")}
      >
        <ArrowBigUp className={cx("h-[18px] w-[18px]", mine === 1 && "fill-current")} aria-hidden />
      </button>
      <span
        className={cx(
          "min-w-[1.75rem] text-center font-mono text-xs font-semibold tabular-nums",
          mine === 1 ? "text-accent-text" : mine === -1 ? "text-riso-sky" : "text-fg-soft",
        )}
      >
        <span aria-hidden>{net === 0 && ups + downs === 0 ? "Vote" : shortCount(net)}</span>
        <span className="sr-only">{`${net} ${Math.abs(net) === 1 ? "point" : "points"}, ${ups} up and ${downs} down`}</span>
      </span>
      <button
        type="button"
        onClick={() => onVote(-1)}
        aria-pressed={mine === -1}
        aria-label={mine === -1 ? "Remove your downvote" : "Downvote"}
        className={cx(arrow, mine === -1 ? "text-riso-sky" : "text-fg-muted hover:bg-ink-800 hover:text-riso-sky")}
      >
        <ArrowBigDown className={cx("h-[18px] w-[18px]", mine === -1 && "fill-current")} aria-hidden />
      </button>
    </div>
  );
}
