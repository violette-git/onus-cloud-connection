import { useEffect, useRef, type RefObject } from "react";
import { ExternalLink, Music2 } from "lucide-react";
import { parseSunoUrl, sunoEmbedUrl } from "../lib/suno";
import { clearOnAirIf, setOnAir, type OnAirSong } from "../lib/onAir";
import { useClickToLoad } from "../lib/usePlayLock";
import { track } from "../lib/track";
import { PlayCard } from "./PlayCard";
import { embedState, pressSongOn, useSongPlayer } from "../app/context";
import { sunoEmbed } from "../app/embed";
import { cx } from "./ui";

/**
 * Marks a song as "listening" when focus goes into its player, by mouse or keyboard. The player is
 * cross-origin, so the only signal is that the window blurs and the iframe becomes the active element.
 */
function useMarkOnAir(ref: RefObject<HTMLIFrameElement | null>, song: OnAirSong | undefined) {
  const id = song?.id;
  const title = song?.title;
  const href = song?.href;
  useEffect(() => {
    if (!id || !title || !href) return;
    let t: number | undefined;
    const check = () => {
      window.clearTimeout(t);
      // activeElement updates just after the blur event.
      t = window.setTimeout(() => {
        if (ref.current && document.activeElement === ref.current) setOnAir({ id, title, href });
      }, 0);
    };
    const frame = ref.current;
    window.addEventListener("blur", check);
    frame?.addEventListener("focus", check);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("blur", check);
      frame?.removeEventListener("focus", check);
    };
  }, [ref, id, title, href]);
}

/**
 * Official Suno embed player, with a plain link below as a fallback. Suno's player cannot be paused from
 * the page, so it loads only when the listener presses Play (one sound at a time on ONUS), and goes
 * back to the Play card when another player starts. In the phone app the player opens at the bottom of the
 * app instead, starts from that one press and stays while you move between pages (src/app/EmbedDock.tsx).
 */
export function SunoEmbed({
  id,
  url,
  title,
  className,
  onAir,
  playCountId,
}: {
  id: string;
  url?: string;
  title?: string;
  className?: string;
  onAir?: OnAirSong;
  /** The ONUS song id to count a play for (defaults to onAir's). Pressing Play here is the play we can see. */
  playCountId?: string;
}) {
  const href = url ?? `https://suno.com/song/${id}`;
  const frame = useRef<HTMLIFrameElement>(null);
  const onAirId = onAir?.id;
  const { loaded, load } = useClickToLoad("suno", () => {
    if (onAirId) clearOnAirIf(onAirId);
  });
  useMarkOnAir(frame, loaded ? onAir : undefined);
  // Keyboard users keep their place: focus moves from the Play card into the player that replaced it.
  useEffect(() => {
    if (loaded) frame.current?.focus();
  }, [loaded]);
  const app = useSongPlayer();
  const countId = playCountId ?? onAir?.id;
  const inApp = app ? sunoEmbed(id, title ?? "This song", countId ?? null) : null;
  const on = Boolean(inApp && app?.embed?.key === inApp.key);
  const play = () => {
    if (app && inApp) return on ? pressSongOn(app) : app.playEmbed(inApp);
    load();
    if (onAir) setOnAir(onAir);
    if (countId) track("song_play", { song_id: countId, props: { player: "suno" } });
  };
  return (
    <div className={cx("overflow-hidden rounded-card border border-ink-600 bg-ink-900", className)}>
      <div className="bg-ink-850">
        {loaded ? (
          <iframe
            ref={frame}
            src={sunoEmbedUrl(id)}
            width="100%"
            height="240"
            allow="autoplay; encrypted-media; fullscreen"
            title={title ? `Suno player: ${title}` : "Suno player"}
            className="block w-full border-0"
          />
        ) : (
          <PlayCard title={title ?? "This song"} source="Suno" onPlay={play} state={on && app ? embedState(app) : "idle"} />
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-ink-600 px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-2 text-xs text-fg-subtle">
          <Music2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">Player not loading? Listen on Suno instead.</span>
        </span>
        <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent-text hover:underline">
          Open on Suno <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
    </div>
  );
}

/** For links where the song id is unknown (short links, other suno.com pages). */
export function SunoLinkCard({ url, label, className }: { url: string; label?: string; className?: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cx(
        "group flex items-center gap-3 rounded-card border border-ink-600 bg-ink-900 px-4 py-3 transition-colors hover:border-ink-500 hover:bg-ink-800",
        className,
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center border-[1.5px] border-line text-fg-soft">
        <Music2 className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-fg">{label ?? "Listen on Suno"}</span>
        <span className="block truncate text-xs text-fg-subtle">{url.replace(/^https:\/\//, "")}</span>
      </span>
      <ExternalLink className="h-4 w-4 shrink-0 text-fg-subtle transition-colors group-hover:text-fg" aria-hidden />
    </a>
  );
}

/** Picks the embed when the song id is known, otherwise a link card. */
export function SunoMedia({
  url,
  songId,
  title,
  label,
  onAir,
  playCountId,
}: {
  url: string;
  songId?: string | null;
  title?: string;
  label?: string;
  onAir?: OnAirSong;
  playCountId?: string;
}) {
  const parsed = parseSunoUrl(url);
  const id = songId ?? (parsed?.kind === "song" ? parsed.id : null);
  if (id) return <SunoEmbed id={id} url={url} title={title} onAir={onAir} playCountId={playCountId} />;
  return <SunoLinkCard url={url} label={label} />;
}
