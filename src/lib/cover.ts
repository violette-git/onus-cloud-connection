/**
 * Song covers from Suno, on the page side.
 *
 * A song row carries cover_url once the ONUS worker found its cover on the public Suno song page
 * (POST /api/song-cover/<id>, src/cover/route.ts). This file asks for that lookup:
 *   - right after a song is added (requestSongCover, not waiting), and
 *   - lazily when a song without a cover is shown and was not checked in the last day.
 * Each song is asked at most once per page visit, two at a time, and the database itself allows one
 * real lookup per song a day. Covers found here show at once, without reloading the song.
 */
import { useEffect, useSyncExternalStore } from "react";

export interface CoverSong {
  id: string;
  cover_url?: string | null;
  cover_checked_at?: string | null;
  suno_song_id?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Same host rule as the worker and the database: only Suno's image host. */
const COVER = /^https:\/\/cdn[0-9]?\.suno\.ai\/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$/;
const MAX_PER_VISIT = 40;
const AT_ONCE = 2;

const found = new Map<string, string>();
const asked = new Set<string>();
const queue: string[] = [];
const listeners = new Set<() => void>();
let running = 0;
let version = 0;

function emit() {
  version++;
  for (const l of listeners) l();
}

export function safeCoverUrl(url: string | null | undefined): string | null {
  return typeof url === "string" && url.length <= 400 && COVER.test(url) && !url.includes("..") ? url : null;
}

/** True when this song may need a lookup now (no cover, a Suno song id, not checked in a day). */
export function coverDue(song: CoverSong, now = Date.now()): boolean {
  if (!UUID.test(song.id)) return false;
  if (safeCoverUrl(song.cover_url)) return false;
  if (song.suno_song_id !== undefined && (song.suno_song_id === null || !UUID.test(song.suno_song_id))) return false;
  if (song.cover_checked_at) {
    const t = Date.parse(song.cover_checked_at);
    if (Number.isFinite(t) && now - t < DAY_MS) return false;
  }
  return true;
}

async function run(id: string): Promise<void> {
  try {
    const res = await fetch(`/api/song-cover/${id}`, { method: "POST", headers: { accept: "application/json" } });
    if (!res.ok) return;
    const body = (await res.json()) as { cover_url?: unknown };
    const url = safeCoverUrl(typeof body.cover_url === "string" ? body.cover_url : null);
    if (url) {
      found.set(id, url);
      emit();
    }
  } catch {
    /* No cover this time: the plate stays. */
  }
}

function pump() {
  while (running < AT_ONCE && queue.length) {
    const id = queue.shift()!;
    running++;
    void run(id).finally(() => {
      running--;
      pump();
    });
  }
}

/** Ask the worker to look up this song's Suno cover (once per visit). */
export function requestSongCover(id: string): void {
  if (typeof window === "undefined" || !UUID.test(id)) return;
  const key = id.toLowerCase();
  if (asked.has(key) || asked.size >= MAX_PER_VISIT) return;
  asked.add(key);
  queue.push(key);
  pump();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/**
 * The cover to show for a song (its row's cover_url, or one found during this visit), or null.
 * When the song may need a lookup, asks for one in the background.
 */
export function useSongCover(song: CoverSong | null | undefined): string | null {
  useSyncExternalStore(subscribe, () => version, () => 0);
  const own = song ? safeCoverUrl(song.cover_url) : null;
  const live = song ? found.get(song.id.toLowerCase()) ?? null : null;
  const due = Boolean(song && !own && !live && coverDue(song));
  const id = song?.id;
  useEffect(() => {
    if (due && id) requestSongCover(id);
  }, [due, id]);
  return own ?? live;
}
