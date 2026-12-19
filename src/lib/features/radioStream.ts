/**
 * The ONUS server stream (the tape deck at home feeding Cloudflare). When the stream's /now says
 * `fresh: true` (the deck is on air, and both the deck's switch and the admin switch are on), the
 * Radio page plays the HLS stream. Otherwise, or if anything about the stream fails, the page keeps
 * the shared-clock radio (radio.ts) exactly as before.
 *
 *   GET <base>/now               now-playing JSON from the Worker
 *   GET <base>/hls/master.m3u8   HLS playlist (R2 through the Cloudflare cache)
 *
 * The switch the admin flips lives in public.radio_settings (row id 1); radio_set_stream() changes it.
 */
import { supabase } from "../supabase";

export const STREAM_BASE = ((import.meta.env.VITE_RADIO_STREAM_URL as string | undefined) || "https://radio.onus.social").replace(/\/+$/, "");
export const STREAM_HLS_URL = `${STREAM_BASE}/hls/master.m3u8`;
export const STREAM_NOW_URL = `${STREAM_BASE}/now`;
/** How often the page asks the stream what is on (ms). */
export const STREAM_POLL_MS = 10_000;

export interface StreamNow {
  /** The ONUS song on air; null during a host break (kind "voice") or anything that is not a song id. */
  song_id: string | null;
  title: string | null;
  handle: string | null;
  /** "song" or "voice" (an AI host break). Missing in older answers: treated as a song. */
  kind: "song" | "voice";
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
}

export interface RadioSettings {
  id: number;
  stream_enabled: boolean;
  updated_at: string | null;
  updated_by: string | null;
}

export const streamKeys = {
  now: ["radio", "stream", "now"] as const,
  settings: ["radio", "stream", "settings"] as const,
  admin: (uid: string) => ["radio", "stream", "admin", uid] as const,
};

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim().slice(0, 200) : null);
const SONG_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads /now. Anything that is not a clear JSON answer counts as "not fresh". */
export function parseStreamNow(body: unknown): StreamNow {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const kind = b.kind === "voice" ? "voice" : "song";
  const id = str(b.song_id);
  return {
    song_id: kind === "song" && id && SONG_UUID.test(id) ? id : null,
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
  };
}

export async function fetchStreamNow(signal?: AbortSignal): Promise<StreamNow> {
  const res = await fetch(STREAM_NOW_URL, { headers: { accept: "application/json" }, cache: "no-store", signal });
  if (!res.ok) throw new Error(`The stream answered ${res.status}.`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("json")) throw new Error("The stream sent an answer ONUS did not understand.");
  return parseStreamNow(await res.json());
}

/** Should listeners use the stream right now? Only a successful, fresh answer says yes. */
export function streamAllowed(now: StreamNow | undefined, isError: boolean): boolean {
  return !isError && now?.fresh === true;
}

export async function fetchRadioSettings(): Promise<RadioSettings | null> {
  const res = await supabase.from("radio_settings").select("id, stream_enabled, updated_at, updated_by").eq("id", 1).maybeSingle();
  if (res.error) throw res.error;
  return (res.data as RadioSettings | null) ?? null;
}

export async function fetchIsRadioAdmin(): Promise<boolean> {
  const res = await supabase.rpc("radio_is_admin");
  if (res.error) return false;
  return res.data === true;
}

export async function setRadioStream(on: boolean): Promise<RadioSettings> {
  const res = await supabase.rpc("radio_set_stream", { p_on: on });
  if (res.error) throw res.error;
  const row = (Array.isArray(res.data) ? res.data[0] : res.data) as RadioSettings | null;
  if (!row) throw new Error("The switch did not answer. Try again.");
  return row;
}

/** "12 s ago", "3 min ago" */
export function agoText(ms: number | null): string {
  if (ms == null) return "unknown";
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 90) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}
