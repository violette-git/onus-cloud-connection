/** The founding artist badge: the stamp on a profile, and how many are left for a first song. */
import { useQuery } from "@tanstack/react-query";
import { fetchFoundingLeft, foundingKeys } from "../../lib/features/founding";
import { foundingLeftLine, foundingNo } from "../../lib/features/new/badges";
import { MARK_A, MARK_B, MARK_H, MARK_W } from "../../lib/mark";
import { cx } from "../ui";

function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox={`0 0 ${MARK_W} ${MARK_H}`} className={className} aria-hidden focusable="false">
      <path d={MARK_A} fill="currentColor" />
      <path d={MARK_B} fill="currentColor" />
    </svg>
  );
}

/** "Founding artist No. 7" as a printed ticket: acid ink, a torn edge, then the number. One line at any width. */
export function FoundingStamp({ rank }: { rank: number | null }) {
  const no = foundingNo(rank);
  return (
    <span
      title="One of the first 100 artists with a song on ONUS"
      data-testid="founding-stamp"
      className="inline-flex min-h-9 select-none items-stretch whitespace-nowrap rounded-cut-sm bg-accent font-display text-[0.9375rem] font-extrabold uppercase leading-none tracking-[0.03em] text-accent-fg stretch-75 bold:-rotate-1 bold:shadow-print simple:normal-case simple:tracking-normal"
    >
      <span className="flex items-center gap-2 pl-3 pr-2.5">
        <Mark className="h-4 w-auto shrink-0" /> Founding artist
      </span>
      {no && <span className="flex items-center border-l-2 border-dashed border-accent-fg/50 pl-2.5 pr-3 tabular-nums">{no}</span>}
      <span className="sr-only">, one of the first 100 artists with a song on ONUS</span>
    </span>
  );
}

/** "93 founding artist badges left". Nothing while it loads, when it can't be read and once all 100 are given. */
export function FoundingLeft({ className }: { className?: string }) {
  const q = useQuery({ queryKey: foundingKeys.left, queryFn: fetchFoundingLeft, retry: false, staleTime: 300_000 });
  const line = foundingLeftLine(q.data);
  if (!line) return null;
  return (
    <p data-testid="founding-left" className={cx("flex items-start gap-2.5 text-sm text-fg-soft", className)}>
      <Mark className="mt-0.5 h-4 w-auto shrink-0 text-accent-text" />
      <span>
        <strong className="font-semibold text-fg">{line}</strong>. Add your first song to get yours.
      </span>
    </p>
  );
}
