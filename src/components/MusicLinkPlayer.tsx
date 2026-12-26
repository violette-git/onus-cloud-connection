/**
 * The official player for a song's link on a music site (src/lib/musicLinks.ts). Nothing from the other
 * site loads until the listener presses Play (a click-to-load card), which also stops any other player
 * on the page; when another player starts, this one is taken away again.
 */
import { ExternalLink, Play } from "lucide-react";
import { parseMusicLink } from "../lib/musicLinks";
import { useClickToLoad } from "../lib/usePlayLock";
import { embedState, pressSongOn, useSongPlayer } from "../app/context";
import { linkEmbed } from "../app/embed";
import { PlayCard } from "./PlayCard";
import { cx } from "./ui";

export function MusicLinkPlayer({ url, title, songId, className }: { url: string; title: string; songId?: string; className?: string }) {
  const link = parseMusicLink(url);
  const { loaded, load } = useClickToLoad(`link-${link?.site ?? "none"}`);
  const app = useSongPlayer();
  if (!link || !link.embed) return null;
  // The phone app plays it at the bottom of the app, where it stays while you move between pages.
  const inApp = app ? linkEmbed(url, title, songId ?? null) : null;
  if (app && inApp) {
    const on = app.embed?.key === inApp.key;
    return <PlayCard title={title} source={link.label} state={on ? embedState(app) : "idle"} onPlay={() => (on ? pressSongOn(app) : app.playEmbed(inApp))} className={className} />;
  }
  const boxStyle = link.height === "video" ? { aspectRatio: "16 / 9" } : link.height === "square" ? { height: 560 } : { height: link.height };
  return (
    <div className={cx("bg-ink-850", className)}>
      {loaded ? (
        <iframe
          src={link.embed}
          title={`${title} on ${link.label}`}
          className="block w-full border-0"
          style={boxStyle}
          loading="lazy"
          allow="autoplay; encrypted-media; clipboard-write; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
        />
      ) : (
        <button
          type="button"
          onClick={load}
          className="flex w-full items-center gap-3 px-4 py-4 text-left text-sm text-fg-soft transition hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent text-accent-fg">
            <Play className="ml-0.5 h-5 w-5" aria-hidden />
          </span>
          <span>
            <span className="block font-semibold text-fg">Play on ONUS with {link.label}'s player</span>
            <span className="block text-xs text-fg-muted">{`The player loads from ${link.label} when you press play.`}</span>
          </span>
        </button>
      )}
    </div>
  );
}

/** "Open on SoundCloud" (or the site's name) for any song link. */
export function musicLinkLabel(url: string | null | undefined): string | null {
  return parseMusicLink(url)?.label ?? null;
}

export function OpenOnSite({ url, fallback }: { url: string; fallback: string }) {
  const label = musicLinkLabel(url) ?? fallback;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent-text hover:underline">
      Open on {label} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}
