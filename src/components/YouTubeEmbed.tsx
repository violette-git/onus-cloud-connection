import { ExternalLink } from "lucide-react";
import { youTubeEmbedUrl, youTubeWatchUrl } from "../lib/youtube";
import { cx } from "./ui";

/** Privacy-enhanced YouTube player (youtube-nocookie.com), 16:9. */
export function YouTubeEmbed({ id, title, className }: { id: string; title: string; className?: string }) {
  return (
    <div className={cx("overflow-hidden rounded-card border border-ink-600 bg-ink-900", className)}>
      <div className="relative aspect-video w-full">
        <iframe
          src={youTubeEmbedUrl(id)}
          title={`YouTube video: ${title}`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-ink-600 px-4 py-2.5">
        <span className="min-w-0 truncate text-sm font-medium text-fg-soft">{title}</span>
        <a href={youTubeWatchUrl(id)} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent-text hover:underline">
          YouTube <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>
    </div>
  );
}
