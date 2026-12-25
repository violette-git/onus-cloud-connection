/**
 * Plays songs in another site's own player (Suno's, mostly) from one press, in a bar at the bottom that stays
 * from page to page. It sits above the pages on purpose: a frame that leaves the page goes silent, and one
 * that is moved starts over. The radio's bar gives its place to this one while it is open.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Music2, X } from "lucide-react";
import type { EmbedPlay } from "../lib/embedPlay";
import { EmbedPlayerContext, useEmbedPlayer } from "../lib/embedPlayer";
import { clearOnAirIf, setOnAir } from "../lib/onAir";
import { playLock } from "../lib/playLock";
import { track } from "../lib/track";

const LOCK_ID = "embed-bar";

export function EmbedPlayerProvider({ children }: { children: ReactNode }) {
  const [embed, setEmbed] = useState<EmbedPlay | null>(null);
  const now = useRef<EmbedPlay | null>(null);
  const stop = useCallback(() => {
    const e = now.current;
    if (!e) return;
    now.current = null;
    setEmbed(null);
    if (e.songId) clearOnAirIf(e.songId);
    playLock.release(LOCK_ID);
  }, []);
  // These players can't be paused from the page, so when anything else starts this one goes away.
  useEffect(() => playLock.register(LOCK_ID, stop), [stop]);
  const play = useCallback(
    (e: EmbedPlay) => {
      if (now.current?.key === e.key) return;
      stop();
      now.current = e;
      setEmbed(e);
      playLock.claim(LOCK_ID);
      if (!e.songId) return;
      setOnAir({ id: e.songId, title: e.title, href: `/songs/${e.songId}` });
      track("song_play", { song_id: e.songId, props: { player: e.site === "Suno" ? "suno" : "link" } });
    },
    [stop],
  );
  const value = useMemo(() => ({ embed, play, stop }), [embed, play, stop]);
  return <EmbedPlayerContext.Provider value={value}>{children}</EmbedPlayerContext.Provider>;
}

export function EmbedBar() {
  const player = useEmbedPlayer();
  const e = player?.embed;
  if (!e) return null;
  const key = "inline-flex h-11 items-center justify-center gap-1.5 rounded-sm px-2.5 font-mono text-xs font-semibold uppercase text-fg-soft hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
  return (
    <>
      {/* Room at the end of the page for the bar, so nothing is hidden under it. */}
      <div aria-hidden className="box-content pb-[env(safe-area-inset-bottom)]" style={{ height: e.height + 17 }} />
      <section aria-label={`Playing in ${e.site}'s player: ${e.title}`} className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-600 bg-ink-950 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(0_0_0/0.45)]">
        <div className="mx-auto flex max-w-6xl items-center gap-1 p-2 sm:gap-2 sm:px-6">
          <div className="relative min-w-0 flex-1 overflow-hidden rounded-card bg-ink-850" style={{ height: e.height }}>
            {/* Seen through the frame until the player has drawn itself. */}
            <p role="status" className="absolute inset-y-0 left-4 flex items-center text-sm font-medium text-fg-soft">
              Opening {e.site}'s player
            </p>
            <iframe
              key={e.key}
              src={e.src}
              title={`${e.title} on ${e.site}`}
              className="relative block h-full w-full border-0"
              allow="autoplay; encrypted-media; clipboard-write; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox={e.sandbox ? "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation" : undefined}
            />
          </div>
          <div className="flex shrink-0 flex-col">
            <button type="button" onClick={player.stop} aria-label={`Stop ${e.title} and close its player`} className={key}>
              <X className="h-5 w-5" aria-hidden /> <span className="hidden sm:inline">Close</span>
            </button>
            {e.songId && (
              <Link to={`/songs/${e.songId}`} aria-label={`Song page: ${e.title}`} className={key}>
                <Music2 className="h-5 w-5" aria-hidden /> <span className="hidden sm:inline">Song page</span>
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
