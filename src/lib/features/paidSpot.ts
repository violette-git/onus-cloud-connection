/**
 * The one paid spot (migration 20261230200000): a small still card marked "Paid ad" or "Paid link".
 * Off is off twice: the database answers nothing while the switch is off, and here a missing or unread switch counts as off.
 * Nothing is counted, nothing is sent to the sponsor, and the picture comes from ONUS itself.
 */
import { useCallback, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { playLock } from "../playLock";
import { useFlags } from "../flags";
import { supabase } from "../supabase";

export interface PaidSpot {
  id: string;
  kind: "ad" | "link";
  name: string;
  line: string;
  link_text: string;
  url: string;
  picture: string | null;
}
export const SPOT_LABEL: Record<PaidSpot["kind"], string> = { ad: "Paid ad", link: "Paid link" };
export const SPOT_KEY = ["paid-spot"] as const;

/** Whether ONUS has ads at all: true only when the owner's switch was read and is on. The privacy page goes by the same switch. */
export function useAdsOn(): { on: boolean; known: boolean } {
  const { flags, loaded } = useFlags();
  return { on: loaded && flags.paid_spot === true, known: loaded };
}

/** True while any player on ONUS makes sound (the radio, a song, a Suno player, a video). */
export const useMusicOn = () => useSyncExternalStore(playLock.subscribe, () => playLock.owner() !== null, () => false);

/* "Hide" keeps one date on this device, because the person asked for it. */
const HIDE_KEY = "onus:spot-hidden-until";
const HIDE_MS = 30 * 864e5;
const hideListeners = new Set<() => void>();
let hiddenHere = 0; // holds when this browser keeps nothing
const hiddenUntil = () => {
  try {
    return Math.max(hiddenHere, Number(window.localStorage.getItem(HIDE_KEY)) || 0);
  } catch {
    return hiddenHere;
  }
};
export function useSpotHidden(): [boolean, () => void] {
  const hidden = useSyncExternalStore(
    (cb) => (hideListeners.add(cb), () => void hideListeners.delete(cb)),
    () => hiddenUntil() > Date.now(),
    () => true,
  );
  const hide = useCallback(() => {
    hiddenHere = Date.now() + HIDE_MS;
    try {
      window.localStorage.setItem(HIDE_KEY, String(hiddenHere));
    } catch {
      /* private mode: hidden until this tab closes */
    }
    hideListeners.forEach((l) => l());
  }, []);
  return [hidden, hide];
}

export function usePaidSpot(on: boolean) {
  return useQuery({
    queryKey: SPOT_KEY,
    enabled: on,
    staleTime: 10 * 60_000,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("paid_spot_now");
      if (error) throw error;
      return (data as PaidSpot | null) ?? null;
    },
  });
}
