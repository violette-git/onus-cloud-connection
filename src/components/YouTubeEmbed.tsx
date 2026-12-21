import { useRef } from "react";
import { ExternalLink } from "lucide-react";
import { youTubePlayerUrl, youTubeWatchUrl } from "../lib/youtube";
import { useEmbedLock } from "../lib/usePlayLock";
import { cx } from "./ui";

/**
 * Privacy-enhanced YouTube player (youtube-nocookie.com), 16:9. Its player API is on, so when the video
 * plays everything else on ONUS stops, and it pauses when something else starts.
 */
export function YouTubeEmbed({ id, title, className }: { id: string; title: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const src = youTubePlayerUrl(id, typeof window === "undefined" ? null : window.location.origin);
  const { onLoad } = useEmbedLock(frame, "youtube", src);
  return (
    <div className={cx("overflow-hidden rounded-card border border-ink-600 bg-ink-900", className)}>
      <div className="relative aspect-video w-full">
        <iframe
          ref={frame}
          src={src}
          onLoad={onLoad}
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
