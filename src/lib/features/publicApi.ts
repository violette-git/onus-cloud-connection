/**
 * The public API seen from the site: a person's own "may other apps look me up" switch, and their keys.
 * Database: supabase/migrations/20261227180000_onus_public_api.sql. The API itself: src/publicApi/routes.ts.
 */
import { supabase } from "../supabase";

export const KEY_NAME_MAX = 60;

export interface ApiKey {
  id: string;
  name: string;
  /** The key's last 4 characters: all ONUS can show of it later. */
  hint: string;
  created_at: string;
  last_used_on: string | null;
  calls_today: number;
  daily_cap: number;
  off_at: string | null;
  off_by: "owner" | "admin" | null;
  /** Why ONUS switched it off, when it did. */
  reason: string | null;
}
export interface MyApiKeys {
  /** False while the whole API is switched off. */
  open: boolean;
  per_key_daily: number;
  per_key_minute: number;
  max_keys: number;
  keys: ApiKey[];
}
export interface NewApiKey {
  id: string;
  name: string;
  hint: string;
  /** The whole key. ONUS keeps only a fingerprint of it, so this is the one time it can be shown. */
  key: string;
}

export const publicApiKeys = {
  sharing: (uid: string) => ["public-api", "sharing", uid] as const,
  mine: (uid: string) => ["public-api", "keys", uid] as const,
};

/** On until the person turns it off. */
export async function fetchApiSharing(uid: string): Promise<boolean> {
  const { data, error } = await supabase.from("artist_permissions").select("public_api").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  return (data as { public_api?: boolean } | null)?.public_api !== false;
}

export async function setApiSharing(on: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc("public_api_set", { p_on: on });
  if (error) throw error;
  return data === true;
}

export async function fetchMyApiKeys(): Promise<MyApiKeys> {
  const { data, error } = await supabase.rpc("api_keys_mine");
  if (error) throw error;
  const d = data as Partial<MyApiKeys> | null;
  return { open: d?.open === true, per_key_daily: d?.per_key_daily ?? 1000, per_key_minute: d?.per_key_minute ?? 60, max_keys: d?.max_keys ?? 2, keys: Array.isArray(d?.keys) ? d.keys : [] };
}

export async function createApiKey(name: string): Promise<NewApiKey> {
  const { data, error } = await supabase.rpc("api_key_create", { p_name: name });
  if (error) throw error;
  return data as NewApiKey;
}

export async function revokeApiKey(id: string): Promise<void> {
  const { error } = await supabase.rpc("api_key_revoke", { p_id: id });
  if (error) throw error;
}
