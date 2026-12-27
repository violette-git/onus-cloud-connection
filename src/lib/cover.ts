/**
 * Song covers, on the page side.
 *
 * Before Dec 21 2026 the ONUS worker read covers from public Suno song pages. That lookup is off now:
 * this file never asks for one and makes no network call. A song shows the cover_url already stored on
 * its row (on Suno's image host, or a picture uploaded to ONUS), or the generated plate.
 */

export interface CoverSong {
  id: string;
  cover_url?: string | null;
  cover_checked_at?: string | null;
  suno_song_id?: string | null;
}

/** Same rule as the database (songs_cover_url_suno_image): Suno's image host, or an uploaded picture on ONUS. */
const OURS = /^https:\/\/onus\.social\/api\/picture\/[0-9a-f]{32}\.jpg$/;
const COVER = /^https:\/\/cdn[0-9]?\.suno\.ai\/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$/;

export function safeCoverUrl(url: string | null | undefined): string | null {
  return typeof url === "string" && url.length <= 400 && (OURS.test(url) || COVER.test(url)) && !url.includes("..") ? url : null;
}

/** The cover to show for a song: its stored cover_url, or null for the generated plate. */
export function useSongCover(song: CoverSong | null | undefined): string | null {
  return song ? safeCoverUrl(song.cover_url) : null;
}
