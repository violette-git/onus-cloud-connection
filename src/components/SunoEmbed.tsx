import { ExternalLink, Music2 } from "lucide-react";
import { parseSunoUrl, sunoEmbedUrl } from "../lib/suno";
import { cx } from "./ui";

/** Official Suno embed player, with a plain link below as a fallback. */
export function SunoEmbed({ id, url, title, className }: { id: string; url?: string; title?: string; className?: string }) {
  const href = url ?? `https://suno.com/song/${id}`;
  return (
    <div className={cx("overflow-hidden rounded-card border border-ink-600 bg-ink-900", className)}>
      <div className="bg-[radial-gradient(120%_80%_at_50%_0%,hsl(262_83%_62%/0.10),transparent_70%)]">
        <iframe
          src={sunoEmbedUrl(id)}
          width="100%"
          height="240"
          loading="lazy"
          allow="autoplay; encrypted-media; fullscreen"
          title={title ? `Suno player: ${title}` : "Suno player"}
          className="block w-full border-0"
        />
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
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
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
export function SunoMedia({ url, songId, title, label }: { url: string; songId?: string | null; title?: string; label?: string }) {
  const parsed = parseSunoUrl(url);
  const id = songId ?? (parsed?.kind === "song" ? parsed.id : null);
  if (id) return <SunoEmbed id={id} url={url} title={title} />;
  return <SunoLinkCard url={url} label={label} />;
}
