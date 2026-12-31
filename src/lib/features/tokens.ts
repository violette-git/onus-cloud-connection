/** ONUS tokens (tokens_of, my_tokens, token_rules in migration 20261231190000). Everything answers null while the owner's switch is off. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../supabase";
import { readMine, type MyTokens, type TokenRule } from "./new/tokens";

export * from "./new/tokens";

export const tokenKeys = {
  all: ["tokens"] as const,
  of: (id: string) => ["tokens", "of", id] as const,
  mine: (id: string) => ["tokens", "mine", id] as const,
  rules: ["tokens", "rules"] as const,
  request: (id: string) => ["tokens", "request", id] as const,
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return (data ?? null) as T | null;
}

export interface TokensOf {
  total: number;
  /** Song requests they filled. */
  filled: number;
}

export const useTokensOf = (id: string) => useQuery({ queryKey: tokenKeys.of(id), queryFn: () => call<TokensOf>("tokens_of", { p_user: id }), enabled: Boolean(id), staleTime: 60_000, retry: false });
export const useMyTokens = (uid: string | undefined) =>
  useQuery({ queryKey: tokenKeys.mine(uid ?? ""), queryFn: async (): Promise<MyTokens | null> => readMine(await call("my_tokens")), enabled: Boolean(uid), staleTime: 30_000, retry: false });
export const useTokenRules = () => useQuery({ queryKey: tokenKeys.rules, queryFn: () => call<TokenRule[]>("token_rules"), staleTime: 10 * 60_000, retry: false });
export const useRequestTokens = (id: string, on: boolean) => useQuery({ queryKey: tokenKeys.request(id), queryFn: () => call<number>("tokens_for_request", { p_request: id }), enabled: on, staleTime: 60_000, retry: false });

export interface AdminTokenLine {
  id: number;
  title: string;
  amount: number;
  at: string;
  from: string | null;
  gone_at: string | null;
  gone_why: "gone" | "admin" | null;
}
export const fetchAdminTokens = (id: string) => call<{ on: boolean; total: number; lines: AdminTokenLine[] }>("admin_tokens", { p_user: id });
export const takeTokens = (line: number, reason: string) => call<null>("admin_token_take", { p_line: line, p_reason: reason });

/* The total this person saw last on this device, for "12 since you were last here". */
const seenKey = (uid: string) => `onus:tokens:seen:${uid}`;
export function lastSeenTotal(uid: string): number | null {
  try {
    const raw = window.localStorage.getItem(seenKey(uid));
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
export function rememberTotal(uid: string, total: number) {
  try {
    window.localStorage.setItem(seenKey(uid), String(total));
  } catch {
    /* private window */
  }
}
