import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { MessagesSquare, Radio } from "lucide-react";
import { supabase } from "../../lib/supabase";
import { SONG_SELECT } from "../../lib/selects";
import type { Song } from "../../lib/types";
import { displayName } from "../../lib/format";
import { SignalBars } from "../OnAir";
import { Button, cx } from "../ui";
import { SendSongButton } from "../send/SendSongButton";
import { CommentTree } from "./CommentTree";
import { SongVoteBar } from "./SongVoteBar";
import { MadeTags } from "../MadeTags";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The song row, shared with the song page cache (same key and select). */
function useSong(id: string | null) {
  return useQuery({
    queryKey: ["song", id ?? ""],
    enabled: Boolean(id),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("id", id!).maybeSingle();
      if (error) throw error;
      return data as Song | null;
    },
  });
}

/**
 * The conversation for whatever is on air: votes, reactions, heat and the comment thread for the
 * current ONUS song. When the song changes it swaps, unless the listener is in the middle of
 * writing a comment here: then it waits and offers a button, so nothing vanishes under them.
 */
export function NowPlayingRoom({ songId, voteBar = true }: { songId: string | null; voteBar?: boolean }) {
  const live = songId && UUID.test(songId) ? songId : null;
  const [shown, setShown] = useState<string | null>(live);
  const [held, setHeld] = useState(false);
  const box = useRef<HTMLElement>(null);
  const lastHeight = useRef(0);
  const [minH, setMinH] = useState<number | undefined>(undefined);

  /** Someone is writing here: a comment box has focus or has words in it. */
  const writing = () => {
    const el = box.current;
    if (!el) return false;
    const active = typeof document !== "undefined" ? document.activeElement : null;
    if (active && el.contains(active) && active.tagName === "TEXTAREA") return true;
    return [...el.querySelectorAll("textarea")].some((t) => t.value.trim().length > 0);
  };

  // Follow the radio, unless the listener is in the middle of writing a comment here.
  useEffect(() => {
    if (live === shown) {
      setHeld(false);
      return;
    }
    if (shown && writing()) {
      setHeld(true);
      return;
    }
    swapTo(live);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  const swapTo = (id: string | null) => {
    // Hold the old height for a moment so the page below does not jump while the new song loads.
    if (lastHeight.current) setMinH(lastHeight.current);
    setShown(id);
    setHeld(false);
  };

  useEffect(() => {
    if (minH === undefined) return;
    const t = window.setTimeout(() => setMinH(undefined), 1500);
    return () => window.clearTimeout(t);
  }, [minH]);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      lastHeight.current = el.offsetHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const song = useSong(shown);
  const next = useSong(held ? live : null);
  const s = song.data;

  return (
    <section
      ref={box}
      aria-labelledby="now-room-heading"
      className="card relative overflow-visible p-4 sm:p-5"
      style={minH ? { minHeight: minH } : undefined}
    >
      <div className="flex items-center gap-2">
        <span className="tape bg-flare">
          <Radio className="h-3 w-3" aria-hidden /> On air
        </span>
        <h2 id="now-room-heading" className="normal-case text-lg font-[750]">
          Talk about this song
        </h2>
      </div>

      {/* Announce the swap once, politely. */}
      <p className="sr-only" aria-live="polite">
        {s ? `Comments for ${s.title}` : shown ? "" : "No ONUS song on air right now"}
      </p>

      {held && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-accent/40 bg-accent-soft px-3 py-2">
          <p className="text-sm text-fg">
            {live ? (
              <>
                Now on air: <span className="font-semibold">{next.data?.title ?? "the next song"}</span>. You can stay here as long as you like.
              </>
            ) : (
              "That song has finished. You can stay here as long as you like."
            )}
          </p>
          <Button size="sm" variant="secondary" onClick={() => swapTo(live)}>
            {live ? "Go to the song on air" : "Close this song"}
          </Button>
        </div>
      )}

      {!shown ? (
        <div className="mt-4 flex items-center gap-3 rounded-card border border-dashed border-ink-600 px-4 py-6">
          <span className="stamp" aria-hidden>
            <MessagesSquare className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-fg">Comments show up here when an ONUS song is on air</p>
            <p className="text-sm text-fg-muted">Stay tuned. The next ONUS song brings its own conversation with it.</p>
          </div>
        </div>
      ) : song.isLoading ? (
        <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading the song on air">
          <div className="skeleton h-6 w-2/3" />
          <div className="skeleton h-9 w-1/2" />
          <div className="skeleton h-24 w-full" />
        </div>
      ) : !s ? (
        <p className="mt-4 text-sm text-fg-muted">{song.isError ? "Could not load this song's comments right now." : "This song is not on ONUS anymore, so it has no comments here."}</p>
      ) : (
        <div key={s.id} className="moving:animate-fade-in">
          <div className="mt-3 flex min-w-0 items-center gap-2">
            <SignalBars className="shrink-0 text-flare-text" />
            {/* relative: the tags' hidden words are cut off with the line, or a long title makes the page wider than a phone. */}
            <p className="relative min-w-0 truncate text-base">
              <Link to={`/songs/${s.id}`} className="font-semibold text-fg hover:text-accent-text">
                {s.title}
              </Link>
              <MadeTags id={s.id} song={s} className="ml-2 inline-flex align-middle" />
              {s.owner && (
                <>
                  <span className="text-fg-subtle"> by </span>
                  <Link to={`/u/${s.owner.handle}`} className="text-fg-soft hover:text-accent-text">
                    {displayName(s.owner)}
                  </Link>
                </>
              )}
            </p>
          </div>
          {voteBar && <SongVoteBar songId={s.id} ownerId={s.owner_id} compact className="mt-3" />}
          <SendSongButton song={s} className="mt-3" />
          <CommentTree songId={s.id} ownerId={s.owner_id} compact moments="radio" headingLevel={3} className={cx("mt-5 border-t border-ink-700 pt-4")} />
        </div>
      )}
    </section>
  );
}
