/**
 * Pure parts of the ONUS server stream: reading /now and picking what the listener hears right now.
 * No imports, so the node tests can load this file directly (scripts/stream-sync-test.mjs).
 *
 * The deck stamps every HLS segment with EXT-X-PROGRAM-DATE-TIME, and /now lists `history`: the last
 * few things that went on air, each with `started_at` (UTC epoch ms on the same clock). The player
 * knows the program time of the sample it is playing, so the page shows the history entry that was
 * on air at that moment, not the newest one. A skip then changes the title when the listener hears
 * the new song, not seconds before.
 */

export type StreamKind = "song" | "voice" | "live";

export interface StreamHistoryEntry {
  kind: StreamKind;
  /** Only a real ONUS song id (uuid); anything else is null. */
  song_id: string | null;
  title: string | null;
  /** Free-text credit, for host breaks and the live mic. */
  artist: string | null;
  handle: string | null;
  /** UTC epoch ms, same clock as the playlist's PROGRAM-DATE-TIME. */
  started_at: number;
}

export interface StreamNow {
  /** The ONUS song on air; null during a host break (kind "voice"), the live mic, or anything that is not a song id. */
  song_id: string | null;
  title: string | null;
  handle: string | null;
  /** "song", "voice" (an AI host break) or "live" (the live mic). Missing in older answers: treated as a song. */
  kind: StreamKind;
  /** Free-text credit line, for host breaks like "Hosts, voiced by elevenlabs.io". */
  artist: string | null;
  starts_ms: number | null;
  ends_ms: number | null;
  lead_ms: number | null;
  updated_ms: number | null;
  heartbeat_ms: number | null;
  heartbeat_age_ms: number | null;
  /** True only when listeners should use the stream. */
  fresh: boolean;
  server_now_ms: number | null;
  /** Length of one HLS segment in seconds, when the deck says. */
  segment_seconds: number | null;
  /** Oldest first, newest last, at most 8. Empty for older answers. */
  history: StreamHistoryEntry[];
  /** The channel the deck streams (channels format v1), or null in older answers. */
  channel: string | null;
  /** The deck's own time block, or null (the site then uses the clock's block). */
  block: { id: string; name: string; ends_ms: number | null } | null;
}

/** What the Radio page shows as now playing. */
export interface StreamShowing {
  kind: StreamKind;
  song_id: string | null;
  title: string | null;
  artist: string | null;
  handle: string | null;
  /** When it went on air, on the playlist's clock (UTC epoch ms), or null when only the top-level fields are known. */
  started_at?: number | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim().slice(0, 200) : null);
const SONG_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HISTORY_MAX = 8;

const kindOf = (v: unknown): StreamKind => (v === "voice" ? "voice" : v === "live" ? "live" : "song");
const songIdOf = (kind: StreamKind, v: unknown): string | null => {
  const id = str(v);
  return kind === "song" && id && SONG_UUID.test(id) ? id : null;
};

function parseHistory(v: unknown): StreamHistoryEntry[] {
  if (!Array.isArray(v)) return [];
  const out: StreamHistoryEntry[] = [];
  for (const raw of v.slice(-HISTORY_MAX * 2)) {
    if (!raw || typeof raw !== "object") continue;
    const e = raw as Record<string, unknown>;
    const started = num(e.started_at);
    if (started == null || started <= 0) continue;
    const kind = kindOf(e.kind);
    out.push({
      kind,
      song_id: songIdOf(kind, e.song_id),
      title: str(e.title),
      artist: str(e.artist),
      handle: kind === "song" ? str(e.handle) : null,
      started_at: started,
    });
  }
  out.sort((a, b) => a.started_at - b.started_at);
  return out.slice(-HISTORY_MAX);
}

/** Reads /now. Anything that is not a clear JSON answer counts as "not fresh". */
export function parseStreamNow(body: unknown): StreamNow {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const kind = kindOf(b.kind);
  const seg = num(b.segment_seconds);
  return {
    song_id: songIdOf(kind, b.song_id),
    title: str(b.title),
    handle: kind === "song" ? str(b.handle) : null,
    kind,
    artist: str(b.artist),
    starts_ms: num(b.starts_ms),
    ends_ms: num(b.ends_ms),
    lead_ms: num(b.lead_ms),
    updated_ms: num(b.updated_ms),
    heartbeat_ms: num(b.heartbeat_ms),
    heartbeat_age_ms: num(b.heartbeat_age_ms),
    fresh: b.fresh === true,
    server_now_ms: num(b.server_now_ms),
    segment_seconds: seg != null && seg > 0 && seg <= 60 ? seg : null,
    history: parseHistory(b.history),
    channel: str(b.channel)?.toLowerCase() ?? null,
    block: parseBlock(b.block),
  };
}

function parseBlock(v: unknown): StreamNow["block"] {
  if (!v || typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  const name = str(b.name);
  if (!name) return null;
  return { id: str(b.id) ?? name, name: name.slice(0, 60), ends_ms: num(b.ends_ms) };
}

/**
 * The history entry on air at program time `playingPdt`: the one with the largest started_at at or
 * before it. Before every entry, the oldest one (closest guess). Null when there is no history or
 * no program time yet.
 */
export function pickHistoryEntry(history: readonly StreamHistoryEntry[], playingPdt: number | null): StreamHistoryEntry | null {
  if (!history.length || playingPdt == null || !Number.isFinite(playingPdt)) return null;
  let best: StreamHistoryEntry | null = null;
  let oldest: StreamHistoryEntry = history[0]!;
  for (const e of history) {
    if (e.started_at < oldest.started_at) oldest = e;
    if (e.started_at <= playingPdt && (!best || e.started_at >= best.started_at)) best = e;
  }
  return best ?? oldest;
}

/** What to show as now playing, timed to the audio when it can be, else the top-level /now fields. */
export function streamShowing(now: StreamNow, playingPdt: number | null): StreamShowing {
  const top: StreamShowing = { kind: now.kind, song_id: now.song_id, title: now.title, artist: now.artist, handle: now.handle };
  const e = pickHistoryEntry(now.history, playingPdt);
  if (!e) return top;
  // History entries may not carry a handle; borrow the top-level one when it is the same song.
  const handle = e.handle ?? (e.song_id && e.song_id === now.song_id ? now.handle : null);
  return { kind: e.kind, song_id: e.song_id, title: e.title, artist: e.artist, handle, started_at: e.started_at };
}

/** How often a player asks the stream what is on (ms). */
export const STREAM_POLL_MS = 10_000;

/** Should listeners use the stream right now? Only a successful, fresh answer says yes. */
export function streamAllowed(now: StreamNow | undefined, isError: boolean): boolean {
  return !isError && now?.fresh === true;
}

/** hls.js settings for a low-delay live radio stream with 2 s segments, no LL-HLS parts (StreamPlayer and the Discord player). */
export const HLS_LIVE_CONFIG = {
  lowLatencyMode: false,
  liveSyncDurationCount: 2,
  liveMaxLatencyDurationCount: 5,
  maxLiveSyncPlaybackRate: 1.1,
  backBufferLength: 10,
  maxBufferLength: 12,
} as const;
