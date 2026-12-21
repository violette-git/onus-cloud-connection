/**
 * Song covers, on the page side.
 *
 * Before Dec 21 2026 the ONUS worker read covers from public Suno song pages. That lookup is off now:
 * this file never asks for one and makes no network call. A song shows the cover_url already stored on
 * its row (Suno's image host only), or the generated plate.
 */

export interface CoverSong {
  id: string;
  cover_url?: string | null;
  cover_checked_at?: string | null;
  suno_song_id?: string | null;
}

/** Same host rule as the database: only Suno's image host. */
const COVER = /^https:\/\/cdn[0-9]?\.suno\.ai\/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$/;

export function safeCoverUrl(url: string | null | undefined): string | null {
  return typeof url === "string" && url.length <= 400 && COVER.test(url) && !url.includes("..") ? url : null;
}

/** The cover to show for a song: its stored cover_url, or null for the generated plate. */
export function useSongCover(song: CoverSong | null | undefined): string | null {
  return song ? safeCoverUrl(song.cover_url) : null;
}
