/**
 * Comments on the seek bar: a small tick where each one points, and the words for a moment as the song passes.
 * Decoration on top of the comments themselves, so screen readers get none of it and Simpler look leaves it out.
 */
import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { useDisplayPrefs } from "../lib/displayPrefs";
import { marksOf, momentText, peekAt, peekPlan, tickPlaces, type Mark } from "../lib/features/new/moments";
import { convoKeys, fetchThread } from "./conversation/data";
import { cx } from "./ui";

const NONE: Mark[] = [];

/** The marks of a song, from the same read as its comments, so what is hidden or blocked there stays away here.
 *  `round`: when it changes they are read again (the radio plays the song once more, or its comments are more or fewer). */
export function useMomentMarks(songId: string, wanted: boolean, round?: string): Mark[] {
  const { user } = useAuth();
  const [prefs] = useDisplayPrefs();
  const on = wanted && !prefs.simple;
  const userId = user?.id ?? null;
  const q = useQuery({ queryKey: convoKeys.thread(songId, userId), queryFn: () => fetchThread(songId, userId), enabled: on, staleTime: 60_000, retry: 1 });
  const { refetch } = q;
  const last = useRef(round);
  useEffect(() => {
    if (last.current === round) return;
    last.current = round;
    if (on) void refetch({ cancelRefetch: false });
  }, [round, on, refetch]);
  return useMemo(() => (on && q.data ? marksOf(q.data.comments, q.data.scores) : NONE), [on, q.data]);
}

/** Give it a className that puts its sides where the middle of the handle stands at both ends of the bar. */
export function MomentTicks({ marks, length, className }: { marks: Mark[]; length: number; className?: string }) {
  const places = useMemo(() => tickPlaces(marks, length), [marks, length]);
  if (!places.length) return null;
  return (
    <span aria-hidden data-moment-ticks={places.length} className={cx("pointer-events-none absolute", className)}>
      {places.map((p) => (
        <span key={p} className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-flare" style={{ left: `${p * 100}%` }} />
      ))}
    </span>
  );
}

export function MomentPeek({ marks, at, playing, className }: { marks: Mark[]; at: number; playing: boolean; className?: string }) {
  const plan = useMemo(() => peekPlan(marks), [marks]);
  const m = playing ? peekAt(plan, at) : null;
  if (!m) return null;
  return (
    <div aria-hidden data-moment-peek className={cx("pointer-events-none", className)}>
      <p key={m.id} className="flex w-fit max-w-full items-baseline gap-2 rounded-sm bg-paper px-2.5 py-1 text-sm leading-snug text-accent-fg moving:animate-pop-in">
        <span className="shrink-0 font-mono text-xs font-semibold tabular-nums">{momentText(m.at)}</span>
        <span className="line-clamp-2 min-w-0 break-words">
          <b>{m.who}</b> {m.text}
        </span>
      </p>
    </div>
  );
}
