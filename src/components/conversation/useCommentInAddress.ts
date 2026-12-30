import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { commentInHash } from "../../lib/features/new/tags";

/**
 * /songs/<id>#comment-<id> and /posts/<id>#comment-<id> (from an alert): brings that comment into view once the
 * comments are here, and lights it up for a moment. A comment that is gone leads to the comments as a whole.
 */
export function useCommentInAddress(comments: ReadonlyArray<{ id: string }> | undefined, open?: (id: string) => void) {
  const { hash, key } = useLocation();
  const done = useRef<string | null>(null);
  const reveal = useRef(open);
  reveal.current = open;
  const ready = comments !== undefined;
  const list = useRef(comments);
  list.current = comments;

  useEffect(() => {
    const id = commentInHash(hash);
    if (!id || !ready || done.current === key) return;
    done.current = key;
    const here = Boolean(list.current?.some((c) => c.id === id));
    if (here) reveal.current?.(id);
    const el = () => document.getElementById(here ? `comment-${id}` : "comments");
    // The page above the comments is still filling in: go there again while it moves, but never against the reader.
    let theirs = false;
    const stop = () => (theirs = true);
    const events = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    events.forEach((e) => window.addEventListener(e, stop, { passive: true, once: true }));
    const go = (last: boolean) => () => {
      if (!theirs) el()?.scrollIntoView({ block: here ? "center" : "start" });
      if (last && here) el()?.setAttribute("data-found", "");
    };
    const timers = [60, 400, 1000, 1800].map((ms, i) => window.setTimeout(go(i === 0), ms));
    timers.push(window.setTimeout(() => el()?.removeAttribute("data-found"), 5000));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      events.forEach((e) => window.removeEventListener(e, stop));
    };
  }, [hash, key, ready]);
}
