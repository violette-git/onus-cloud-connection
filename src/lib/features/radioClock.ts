/**
 * The pure parts of the ONUS Radio shared clock: the shapes radio_now() and radio_channel_now()
 * answer with, and the math that puts every listener on the same second. No runtime imports (only
 * the channel parser, which is pure too), so the site (radio.ts re-exports all of this), the Discord
 * player (activity/) and node tests can load it.
 *
 *   offset = (client clock + skew) - item start      where skew = server clock - client clock
 */
import { parseChannelExtras, type RadioBlockRef } from "./radioChannels";

export interface RadioTrackInfo {
  id: string;
  song_id: string;
  title: string;
  handle: string | null;
  audio_key: string;
  content_type: string;
  duration_ms: number;
  first_upload: boolean;
  /** Explicit lyrics (song files migration; missing before it). */
  explicit?: boolean;
  /** The smaller copy for phones and cars (song files migration), or null. A wav always has one. */
  car_audio_key?: string | null;
  /** The song's cover from its Suno page (song covers migration), or null. */
  cover_url?: string | null;
}

export interface RadioItem {
  id: number;
  kind: "song" | "host";
  starts_ms: number;
  ends_ms: number;
  /** For a break: what the host says. For a song: the break line that introduced it. */
  line: string | null;
  /** Who talks in this break, or introduced this song (missing on an older schedule). */
  host?: { id: string; name: string } | null;
  track: RadioTrackInfo;
  /** A dedication or a voice message that comes with this song. */
  shout?: { id: string; kind: "dedication" | "call"; from: string | null; to: string | null; note: string | null; audio?: string | null } | null;
}

export interface RadioNow {
  server_now_ms: number;
  on_air: boolean;
  track_count: number;
  host: { name: string };
  items: RadioItem[];
  /** The channel this schedule is for (channels migration; missing before it). */
  channel?: { id: string; name: string; live: boolean } | null;
  /** The time block on air and the next one (channels migration). */
  block?: RadioBlockRef | null;
  next_block?: RadioBlockRef | null;
}

/** radio_now() plus how far this device's clock is behind the server's (ms; negative when ahead). */
export interface RadioSync {
  now: RadioNow;
  skewMs: number;
  syncedAt: number;
}

/* ------------------------------------------------------------------ clock */


/** Server minus client, from one round trip: assume the server answered halfway through it. */
export function estimateSkew(serverMs: number, sentAt: number, receivedAt: number): number {
  return Math.round(serverMs - (sentAt + receivedAt) / 2);
}

/** The item on the air at station time t, or the next one when the station is between items. */
export function itemAt(items: RadioItem[], t: number): { item: RadioItem; index: number; started: boolean } | null {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    if (it.ends_ms > t) return { item: it, index: i, started: it.starts_ms <= t };
  }
  return null;
}

/** Seconds into an item at station time t (never negative). */
export function offsetSeconds(item: RadioItem, t: number): number {
  return Math.max(0, (t - item.starts_ms) / 1000);
}

/** "3:07" */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "in about 3 minutes" style wording for when an item starts. */
export function startsIn(ms: number): string {
  if (ms < 45_000) return "next";
  const m = Math.round(ms / 60_000);
  return m <= 1 ? "in about a minute" : `in about ${m} minutes`;
}

/** The worker's address for a track's audio. */
export function audioUrl(key: string): string {
  return `/radio/audio/${key.replace(/^radio\//, "")}`;
}

/** The key a listener's browser plays: a WAV's smaller copy when it has one (the full WAV is very large). */
export function playKey(track: { audio_key: string; content_type: string; car_audio_key?: string | null }): string {
  return track.content_type === "audio/wav" && track.car_audio_key ? track.car_audio_key : track.audio_key;
}


/** Reads one radio_now() / radio_channel_now() answer and the round trip it took. Throws on a shape ONUS does not know. */
export function readSync(data: unknown, sentAt: number, receivedAt: number): RadioSync {
  const now = data as RadioNow | null;
  if (!now || !Array.isArray(now.items)) throw new Error("The radio sent an answer ONUS did not understand.");
  const extras = parseChannelExtras(now);
  return { now: { ...now, ...extras }, skewMs: estimateSkew(Number(now.server_now_ms), sentAt, receivedAt), syncedAt: receivedAt };
}
