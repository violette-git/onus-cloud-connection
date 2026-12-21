import { ExternalLink } from "lucide-react";
import type { VideoRow } from "../lib/types";
import { aiLevelInfo } from "../lib/tools";
import { videoAspect, videoEmbedUrl, videoToolLabel, videoWatchUrl } from "../lib/features/videos";
import { YouTubeEmbed } from "./YouTubeEmbed";
import { cx } from "./ui";

const PROVIDER_LABEL: Record<VideoRow["provider"], string> = { youtube: "YouTube", tiktok: "TikTok", vimeo: "Vimeo" };

/** "Made with Runway · Fully AI" under a video, or nothing when neither is set. */
export function VideoCredits({ video, className }: { video: Pick<VideoRow, "made_with" | "ai_level">; className?: string }) {
  const tool = video.made_with && video.made_with !== "none" ? videoToolLabel(video.made_with) : null;
  const level = aiLevelInfo(video.ai_level);
  const parts = [tool ? `Made with ${tool}` : video.made_with === "none" ? "No AI video tool" : null, level?.label ?? null].filter(Boolean);
  if (!parts.length) return null;
  return <p className={cx("text-xs text-fg-subtle", className)}>{parts.join(" · ")}</p>;
}

/**
 * Any ONUS video with its official player: YouTube (privacy-enhanced), TikTok's embed player (tall)
 * or Vimeo's player. Rows with no usable id render nothing rather than a broken frame.
 */
export function VideoEmbed({ video, className, credits = true }: { video: VideoRow; className?: string; credits?: boolean }) {
  const provider = video.provider ?? "youtube";
  if (provider === "youtube") {
    if (!video.youtube_id) return null;
    return (
      <div className={className}>
        <YouTubeEmbed id={video.youtube_id} title={video.title} />
        {credits && <VideoCredits video={video} className="mt-1.5 px-1" />}
      </div>
    );
  }
  const src = videoEmbedUrl(video);
  if (!src) return null;
  const tall = videoAspect(video) === "tall";
  const watch = videoWatchUrl(video);
  const label = PROVIDER_LABEL[provider];
  return (
    <div className={className}>
      <div className={cx("overflow-hidden rounded-card border border-ink-600 bg-ink-900", tall && "mx-auto max-w-[340px]")}>
        <div className={cx("relative w-full", tall ? "aspect-[9/16]" : "aspect-video")}>
          <iframe
            src={src}
            title={`${label} video: ${video.title}`}
            loading="lazy"
            allow={provider === "tiktok" ? "fullscreen" : "autoplay; fullscreen; picture-in-picture; clipboard-write"}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-ink-600 px-4 py-2.5">
          <span className="min-w-0 truncate text-sm font-medium text-fg-soft">{video.title}</span>
          {watch && (
            <a href={watch} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-accent-text hover:underline">
              {label} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          )}
        </div>
      </div>
      {credits && <VideoCredits video={video} className={cx("mt-1.5 px-1", tall && "mx-auto max-w-[340px]")} />}
    </div>
  );
}
