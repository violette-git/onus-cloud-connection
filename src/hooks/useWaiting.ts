import { useSyncExternalStore } from "react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { NOTHING, type Arrival, type Waiting } from "../lib/features/new/waiting";
import { supabase } from "../lib/supabase";

export const WAITING = "waiting";
const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
/** The phone app is asleep while it is out of sight, and its alerts take over there. A website tab keeps its number right. */
const inApp = () => typeof document !== "undefined" && document.documentElement.hasAttribute("data-onus-app");

let since: { uid: string; at: string } | null = null;
const seen = new Set<string>();
const listeners = new Set<(news: Arrival[]) => void>();
/** Hears each thing that arrives while ONUS is open, once. */
export function onArrivals(fn: (news: Arrival[]) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

async function look(uid: string): Promise<Waiting> {
  const from = since?.uid === uid ? since.at : null;
  const { data, error } = await supabase.rpc("whats_waiting", from ? { p_since: from } : {});
  if (error) throw error;
  const w = data as Waiting | null;
  if (!w) return NOTHING;
  // Five seconds of overlap: something saved while the last look was running is not lost. seen keeps it to one slip.
  since = { uid, at: new Date(Date.parse(w.at) - 5000).toISOString() };
  const news = w.news.filter((n) => !seen.has(n.id));
  for (const n of news) seen.add(n.id);
  if (news.length) for (const fn of listeners) fn(news);
  return w;
}

/** Everything that waits, in one look every ten seconds for the whole of ONUS. */
export function useWaiting(): Waiting {
  const { user } = useAuth();
  const q = useQuery({
    queryKey: [WAITING, user?.id],
    enabled: Boolean(user),
    staleTime: 5000,
    refetchInterval: () => (hidden() ? 60_000 : 10_000),
    refetchIntervalInBackground: !inApp(),
    refetchOnWindowFocus: "always",
    retry: 0,
    queryFn: () => look(user!.id),
  });
  return (user && q.data) || NOTHING;
}

/** Looks again now, after something was read. */
export const lookAgain = (qc: QueryClient): Promise<void> => qc.invalidateQueries({ queryKey: [WAITING] });

/** True while the page can be seen. */
export function useInSight(): boolean {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener("visibilitychange", cb);
      return () => document.removeEventListener("visibilitychange", cb);
    },
    () => !hidden(),
    () => true,
  );
}
