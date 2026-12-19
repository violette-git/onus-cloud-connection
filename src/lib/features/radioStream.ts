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
import { parseStreamNow, type StreamNow } from "./streamNow";

export { parseStreamNow, pickHistoryEntry, streamShowing } from "./streamNow";
export type { StreamNow, StreamHistoryEntry, StreamKind, StreamShowing } from "./streamNow";

export const STREAM_BASE = ((import.meta.env.VITE_RADIO_STREAM_URL as string | undefined) || "https://radio.onus.social").replace(/\/+$/, "");
export const STREAM_HLS_URL = `${STREAM_BASE}/hls/master.m3u8`;
export const STREAM_NOW_URL = `${STREAM_BASE}/now`;
/** How often the page asks the stream what is on (ms). */
export const STREAM_POLL_MS = 10_000;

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
