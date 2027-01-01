/**
 * Songs with no audio file on ONUS, as the app plays them: in the other site's own player, in one box at
 * the bottom of the app (EmbedDock.tsx) that stays while you move between pages. ONUS never touches the
 * sound: it only opens the official player and asks it to start.
 *
 * What Suno's player lets a page do (tried Dec 25 2026): start by itself with ?autoplay=1, and shrink to a
 * low bar. It tells the page nothing and takes no commands, so pausing is a press in its own box, ONUS can
 * only close it, and at the end it starts the song over instead of letting the next one play.
 */
import { parseMusicLink } from "../lib/musicLinks";
import { parseSunoUrl, sunoEmbedUrl } from "../lib/suno";
import type { Song } from "../lib/types";

export interface EmbedPlay {
  /** Tells one player from another: the same song twice has the same key. */
  key: string;
  /** The ONUS song, when it is one. */
  songId: string | null;
  title: string;
  /** Whose player it is, in words. */
  site: string;
  src: string;
  /** Pixels. */
  height: number;
  /** Only Suno's player needs what a sandbox takes away. */
  sandbox: boolean;
  /** The cover, for the phone's own controls. */
  art?: string | null;
}

/** The height Suno's player still shows the cover, the play button and the time bar at. */
export const SUNO_BAR = 104;
/** Taller players than this would cover the page they are played from, so they stay on their own page. */
const TALLEST = 260;
/** YouTube asks for 200 or more. */
const VIDEO = 203;

export function sunoEmbed(id: string, title: string, songId: string | null): EmbedPlay {
  return { key: `suno:${id}`, songId, title, site: "Suno", src: sunoEmbedUrl(id, true), height: SUNO_BAR, sandbox: false };
}

/** The sites whose player can be asked to start by itself, and how. The others open here and wait for a press. */
const START: Partial<Record<string, [string, string]>> = { youtube: ["autoplay", "1"], soundcloud: ["auto_play", "true"], deezer: ["autoplay", "true"] };

export function linkEmbed(url: string | null | undefined, title: string, songId: string | null): EmbedPlay | null {
  const link = parseMusicLink(url);
  if (!link?.embed || link.height === "square" || (typeof link.height === "number" && link.height > TALLEST)) return null;
  const src = new URL(link.embed);
  const start = START[link.site];
  if (start) src.searchParams.set(...start);
  if (link.site === "youtube") src.searchParams.set("playsinline", "1");
  return { key: `${link.site}:${link.embed}`, songId, title, site: link.label, src: src.href, height: link.height === "video" ? VIDEO : link.height, sandbox: true };
}

/** How a song without a file can play here, or null when it only opens on its own page or site. */
export function embedOf(song: Pick<Song, "id" | "title" | "suno_url" | "suno_song_id" | "made_with" | "source_url"> & { cover_url?: string | null }): EmbedPlay | null {
  if ((song.made_with ?? "suno") === "suno" && song.suno_url) {
    const link = parseSunoUrl(song.suno_url);
    const id = song.suno_song_id ?? (link?.kind === "song" ? link.id : null);
    return id ? { ...sunoEmbed(id, song.title, song.id), art: song.cover_url } : null;
  }
  return song.made_with === "udio" ? null : linkEmbed(song.source_url, song.title, song.id);
}
