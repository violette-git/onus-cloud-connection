/** The admin page for the public API (/admin/api). Demo builds answer from scripts/mock-admin.mjs, like the rest of the console. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../supabase";
import { ADMIN_DEMO, adminKeys } from "./admin";

export interface ApiSettings {
  enabled: boolean;
  per_key_daily: number;
  total_daily: number;
  per_key_minute: number;
  updated_at: string;
}
export type ApiKeyState = "on" | "off_owner" | "off_admin" | "banned";
export interface AdminApiKey {
  id: string;
  owner_id: string;
  handle: string;
  name: string;
  hint: string;
  created_at: string;
  last_used_on: string | null;
  /** Its own limit. Null = the usual one. */
  daily_cap: number | null;
  reason: string | null;
  off_at: string | null;
  calls_today: number;
  calls_7d: number;
  state: ApiKeyState;
}
export interface AdminApiOverview {
  settings: ApiSettings;
  days: Array<{ day: string; calls: number; keys: number }>;
  opted_out: number;
  keys_total: number;
  keys: AdminApiKey[];
}

export const adminApiKey = [...adminKeys.all, "api"] as const;

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (ADMIN_DEMO) return (await import("./adminDemo")).demoRpc(name, args) as Promise<T>;
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}

export const fetchApiOverview = () => call<AdminApiOverview>("admin_api_overview");

/** Leaves out what doesn't change. */
export const setApiSettings = (p: { enabled?: boolean; perKeyDaily?: number; totalDaily?: number; perKeyMinute?: number }) =>
  call<ApiSettings>("admin_api_settings_set", { p_enabled: p.enabled ?? null, p_per_key_daily: p.perKeyDaily ?? null, p_total_daily: p.totalDaily ?? null, p_per_key_minute: p.perKeyMinute ?? null });
export const switchApiKeyOff = (p: { id: string; reason: string | null }) => call<null>("admin_api_key_off", { p_id: p.id, p_reason: p.reason });
export const switchApiKeyOn = (id: string) => call<null>("admin_api_key_on", { p_id: id });
export const setApiKeyCap = (p: { id: string; cap: number | null }) => call<null>("admin_api_key_cap", { p_id: p.id, p_cap: p.cap });

/** Every change refreshes the whole console, the audit log too. */
export function useApiWrite<A, R>(fn: (a: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => void qc.invalidateQueries({ queryKey: adminKeys.all }) });
}
