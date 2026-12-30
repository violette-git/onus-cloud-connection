/**
 * Who sees the tour for new members, and when. It opens by itself once, on the first visit to the front page of an
 * account made after the tour went live. Whether someone has seen it is kept on their account, so the website and the
 * app never both ask. Anyone can take it again from Help.
 */
import { useSyncExternalStore } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

/** Accounts made before this know their way around: the tour never opens by itself for them. */
export const TOUR_FROM = Date.parse("2026-12-30T07:40:00Z");
/** Someone who signed up and stayed away longer than this is not stopped at the door either. */
const NEW_FOR = 14 * 86_400_000;
const FIELD = "onus_tour";
const kept = (id: string) => `onus:tour:${id}`;

export function tourIsDue(user: User | null, now: number): boolean {
  if (!user) return false;
  const made = Date.parse(user.created_at ?? "");
  if (!Number.isFinite(made) || made < TOUR_FROM || now - made > NEW_FOR) return false;
  if (user.user_metadata?.[FIELD]) return false;
  try {
    return window.localStorage.getItem(kept(user.id)) === null;
  } catch {
    return true;
  }
}

/** Seen, whether they took it or skipped it. */
export function markTourSeen(user: User | null): void {
  if (!user) return;
  try {
    window.localStorage.setItem(kept(user.id), "1");
  } catch {
    /* Private window: the account below still has it. */
  }
  if (user.user_metadata?.[FIELD]) return;
  // Best effort: when it fails, this device still remembers.
  void supabase.auth.updateUser({ data: { [FIELD]: new Date().toISOString().slice(0, 10) } }).catch(() => undefined);
}

let open = false;
const hear = new Set<() => void>();
export function setTourOpen(on: boolean): void {
  if (open === on) return;
  open = on;
  hear.forEach((fn) => fn());
}
const listen = (fn: () => void) => {
  hear.add(fn);
  return () => void hear.delete(fn);
};
export const useTourOpen = (): boolean => useSyncExternalStore(listen, () => open, () => false);
