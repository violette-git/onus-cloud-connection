/** Dedications and voice messages for the radio (migration 20261227060000_onus_shoutouts.sql, src/radio/calls.ts). */
import { supabase } from "../supabase";
import type { HourSong } from "./radioHours";

export * from "./new/shout";

export interface Shout {
  id: string;
  kind: "dedication" | "call";
  to: string | null;
  note: string | null;
  status: "waiting" | "approved" | "declined";
  created_at: string;
  song: HourSong | null;
  audio: string | null;
  /** When it is on, once that is known. */
  at: string | null;
  from?: string | null;
}
export const shoutKeys = { mine: (uid: string) => ["shoutouts", uid] as const, waiting: ["shoutouts", "waiting"] as const };

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export const fetchMyShouts = () => call<Shout[]>("radio_shouts_mine");
export const fetchWaitingShouts = () => call<Shout[]>("radio_shouts_waiting");
export const dedicate = (song: string, to: string, note: string) => call<string>("radio_dedicate", { p_song: song, p_to: to || null, p_note: note || null });
export const decideShout = (id: string, yes: boolean) => call<null>("radio_shout_decide", { p_id: id, p_yes: yes });
export const reportShout = (id: string) => call<null>("radio_shout_report", { p_id: id });

async function api(path: string, init: RequestInit = {}): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in first.");
  const res = await fetch(path, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "That did not work. Try again in a minute.");
  return res;
}
export async function sendCall(song: string, to: string, note: string, blob: Blob): Promise<void> {
  const q = new URLSearchParams({ song, own: "1", ...(to ? { to } : {}), ...(note ? { note } : {}) });
  await api(`/radio/call?${q}`, { method: "POST", headers: { "content-type": "audio/wav" }, body: blob });
}
export const dropShout = (id: string) => api(`/radio/call/drop?id=${id}`, { method: "POST" }).then(() => undefined);
/** The recording, for its sender and the people who run the radio. */
export const callFile = async (key: string): Promise<Blob> => (await api(`/radio/call/${key.replace(/^calls\//, "")}`)).blob();
