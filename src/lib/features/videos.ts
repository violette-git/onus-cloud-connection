/**
 * Music videos from YouTube, TikTok and Vimeo (migration 20261221063000_onus_challenges_curators_videos.sql).
 *
 * Official embed players only: YouTube's privacy-enhanced player (youtube-nocookie.com), TikTok's embed
 * player (tiktok.com/player/v1) and Vimeo's player (player.vimeo.com). A video can point at one of its
 * owner's own songs (videos.song_id, checked by a trigger) so it shows on that song's page, and records
 * the video tool (made_with) and the same 4-level AI label as songs (ai_level). Flow, Veo, Runway, Luma,
 * Kling and Pika have no public players: those videos are embedded from where the creator posted them.
 */
import { supabase } from "../supabase";
import type { VideoProvider, VideoRow, VideoTool } from "../types";
import { one, rows } from "./shared";
import { parseYouTubeId, youTubeEmbedUrl, youTubeWatchUrl } from "../youtube";
import { isTikTokShortLink, parseTikTokId, parseVimeo, tikTokEmbedUrl, vimeoEmbedUrl, vimeoWatchUrl } from "../videoLinks";

export const VIDEO_PROVIDERS: ReadonlyArray<{ id: VideoProvider; label: string; hint: string }> = [
  { id: "youtube", label: "YouTube", hint: "A youtube.com/watch, youtu.be or Shorts link" },
  { id: "tiktok", label: "TikTok", hint: "A tiktok.com/@name/video/ link (open short links first and copy the full address)" },
  { id: "vimeo", label: "Vimeo", hint: "A vimeo.com link to a public video" },
];

export const VIDEO_TOOLS: ReadonlyArray<{ id: VideoTool; label: string }> = [
  { id: "flow", label: "Flow (Google)" },
  { id: "veo", label: "Veo (Google)" },
  { id: "runway", label: "Runway" },
  { id: "luma", label: "Luma" },
  { id: "kling", label: "Kling" },
  { id: "pika", label: "Pika" },
  { id: "other", label: "Another tool" },
  { id: "none", label: "No AI video tool" },
];

export function videoToolLabel(id: VideoTool | null | undefined): string | null {
  return VIDEO_TOOLS.find((t) => t.id === id)?.label ?? null;
}

export type ParsedVideoLink =
  | { ok: true; provider: VideoProvider; id: string }
  | { ok: false; error: string };

/** Read any supported video link: which player it uses and its id, or a plain error sentence. */
export function parseVideoLink(input: string): ParsedVideoLink {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Paste the video link." };
  const yt = parseYouTubeId(raw);
  if (yt) return { ok: true, provider: "youtube", id: yt };
  const tt = parseTikTokId(raw);
  if (tt) return { ok: true, provider: "tiktok", id: tt };
  if (isTikTokShortLink(raw)) {
    return { ok: false, error: "That is a TikTok short link. Open it, then copy the full address (it has /video/ and a long number)." };
  }
  const vm = parseVimeo(raw);
  if (vm) {
    if (vm.unlisted) return { ok: false, error: "That Vimeo video is unlisted. Make it public on Vimeo, then paste its link." };
    return { ok: true, provider: "vimeo", id: vm.id };
  }
  return { ok: false, error: "Use a YouTube, TikTok or Vimeo video link." };
}

/** The official player address for a video row. */
export function videoEmbedUrl(v: Pick<VideoRow, "provider" | "youtube_id" | "external_id">): string | null {
  const provider = v.provider ?? "youtube";
  if (provider === "youtube") return v.youtube_id ? youTubeEmbedUrl(v.youtube_id) : null;
  if (!v.external_id) return null;
  return provider === "tiktok" ? tikTokEmbedUrl(v.external_id) : vimeoEmbedUrl(v.external_id);
}

/** Where "Open on ..." goes. TikTok needs the creator's name for its page, so it uses the player page. */
export function videoWatchUrl(v: Pick<VideoRow, "provider" | "youtube_id" | "external_id">): string | null {
  const provider = v.provider ?? "youtube";
  if (provider === "youtube") return v.youtube_id ? youTubeWatchUrl(v.youtube_id) : null;
  if (!v.external_id) return null;
  return provider === "tiktok" ? `https://www.tiktok.com/player/v1/${v.external_id}` : vimeoWatchUrl(v.external_id);
}

/** TikTok videos are tall (9:16); YouTube and Vimeo are wide (16:9) unless a Short. */
export function videoAspect(v: Pick<VideoRow, "provider">): "tall" | "wide" {
  return v.provider === "tiktok" ? "tall" : "wide";
}

export const videoKeys = {
  all: ["videos"] as const,
  forProfile: (profileId: string) => ["videos", "profile", profileId] as const,
  forSong: (songId: string) => ["videos", "song", songId] as const,
};

const VIDEO_COLUMNS = "id, owner_id, title, provider, youtube_id, external_id, song_id, made_with, ai_level, created_at";

export async function fetchProfileVideos(profileId: string, limit = 60): Promise<VideoRow[]> {
  return rows<VideoRow>(await supabase.from("videos").select(VIDEO_COLUMNS).eq("owner_id", profileId).order("created_at", { ascending: false }).limit(limit));
}

export async function fetchSongVideos(songId: string, limit = 12): Promise<VideoRow[]> {
  return rows<VideoRow>(await supabase.from("videos").select(VIDEO_COLUMNS).eq("song_id", songId).order("created_at", { ascending: false }).limit(limit));
}

export interface NewVideo {
  title: string;
  link: string;
  songId?: string | null;
  madeWith?: VideoTool | null;
  aiLevel?: VideoRow["ai_level"];
}

export async function addVideo(ownerId: string, input: NewVideo): Promise<VideoRow> {
  const parsed = parseVideoLink(input.link);
  if (!parsed.ok) throw new Error(parsed.error);
  const res = await supabase
    .from("videos")
    .insert({
      owner_id: ownerId,
      title: input.title.trim(),
      provider: parsed.provider,
      youtube_id: parsed.provider === "youtube" ? parsed.id : null,
      external_id: parsed.provider === "youtube" ? null : parsed.id,
      song_id: input.songId ?? null,
      made_with: input.madeWith ?? null,
      ai_level: input.aiLevel ?? null,
    })
    .select(VIDEO_COLUMNS)
    .single();
  return one<VideoRow>(res as { data: VideoRow | null; error: unknown }, "video");
}

export async function updateVideo(id: string, change: Partial<Pick<VideoRow, "title" | "song_id" | "made_with" | "ai_level">>): Promise<VideoRow> {
  const res = await supabase.from("videos").update(change).eq("id", id).select(VIDEO_COLUMNS).single();
  return one<VideoRow>(res as { data: VideoRow | null; error: unknown }, "video");
}

/** Several videos by id (featured items on a profile carry only the video id and its YouTube id). */
export async function fetchVideosByIds(ids: string[]): Promise<VideoRow[]> {
  if (!ids.length) return [];
  return rows<VideoRow>(await supabase.from("videos").select(VIDEO_COLUMNS).in("id", ids).limit(ids.length));
}
