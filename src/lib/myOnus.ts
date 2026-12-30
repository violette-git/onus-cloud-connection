/**
 * What a person uses ONUS for. This is the one list of things they can switch off for themselves, and the one place that
 * answers "does this address show in my menus?". Every menu, footer, card and row asks useShows().
 *
 * Off only means out of the way: the page still opens from a link, nothing is deleted, and other people still see what
 * this person posted. The choice is kept on the account (my_onus, migration 20261230180000), so the website and the app
 * match. It is separate from the owner's switches in lib/flags.ts, which turn a thing off for everyone.
 *
 * A new optional page needs one line here. An address that is not listed always shows.
 */
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "./supabase";

export type Optional = { key: string; name: string; about: string; at: string[] };

export const GROUPS: Array<{ title: string; items: Optional[] }> = [
  {
    title: "Make with other people",
    items: [
      { key: "collabs", name: "Collabs", about: "Songs that need a hand, and asking for one", at: ["/collabs"] },
      { key: "rooms", name: "Rooms", about: "Songs being made out loud, take by take", at: ["/rooms"] },
      { key: "requests", name: "Song requests", about: "Songs people want made", at: ["/requests"] },
      { key: "recipes", name: "Prompt recipes", about: "Prompts to copy or fork", at: ["/recipes"] },
      { key: "relays", name: "Prompt relays", about: "One prompt, passed around", at: ["/relays"] },
      { key: "swap", name: "Review swap", about: "Three reviews for you, then three back", at: ["/swap"] },
    ],
  },
  {
    title: "For your own songs",
    items: [
      { key: "versions", name: "Two versions", about: "Let listeners pick between two versions", at: ["/versions"] },
      { key: "releases", name: "Release planner", about: "The steps up to the day a song comes out", at: ["/releases"] },
      { key: "radio_hours", name: "Book the radio", about: "A first play, or an hour of your picks", at: ["/radio-hours"] },
      { key: "seals", name: "Sealed songs", about: "Songs given as gifts", at: ["/seals"] },
    ],
  },
  {
    title: "People and places",
    items: [
      { key: "forum", name: "Forum", about: "Longer talks, by topic", at: ["/forum"] },
      { key: "chat", name: "Chat rooms", about: "Quick talk with everyone. Your own messages always stay", at: ["/chat"] },
      { key: "parties", name: "Listening parties", about: "The same song at the same second", at: ["/parties"] },
      { key: "crews", name: "Crews", about: "Small groups with their own chart", at: ["/crews"] },
      { key: "scenes", name: "City scenes", about: "A city's top 10", at: ["/scenes"] },
      { key: "mentors", name: "Mentors", about: "Help from artists who did it before", at: ["/mentors"] },
    ],
  },
  {
    title: "Listen, vote and guess",
    items: [
      { key: "mood", name: "Mood radio", about: "Pick a feeling, hear songs that sound like it", at: ["/mood"] },
      { key: "shoutouts", name: "Dedications", about: "Send a song to someone on the radio", at: ["/shoutouts"] },
      { key: "battles", name: "Song battles", about: "Two songs meet on the radio, you pick the winner", at: ["/battles"] },
      { key: "challenges", name: "Weekly challenge", about: "One theme, one week", at: ["/challenges"] },
      { key: "curators", name: "Curators", about: "Listeners who pick songs for everyone", at: ["/curators"] },
      { key: "guess", name: "ONUS Guess", about: "Guess how a song was made", at: ["/guess", "/game"] },
      { key: "lineups", name: "Take Lineups", about: "Hear the takes blind, vote for the keeper", at: ["/lineups"] },
      { key: "detective", name: "Prompt Detective", about: "Guess the style tags behind a song", at: ["/detective"] },
      { key: "vault", name: "Happy Accident Vault", about: "Moments nobody asked the AI for", at: ["/vault"] },
    ],
  },
];

const ALL = GROUPS.flatMap((g) => g.items);

/** The switch that an address belongs to, or null when it always shows. */
export function optionalAt(to: string): Optional | null {
  const path = to.replace(/[?#].*$/, "").replace(/(.)\/+$/, "$1");
  return ALL.find((o) => o.at.some((a) => path === a || path.startsWith(`${a}/`))) ?? null;
}

const kept = (id: string) => `onus:my-onus:${id}`;
/** Last known choice on this device, so nothing blinks in and out while the account answers. */
function remembered(id: string | undefined): string[] | undefined {
  try {
    const v: unknown = JSON.parse((id && window.localStorage.getItem(kept(id))) || "null");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : undefined;
  } catch {
    return undefined;
  }
}
function remember(id: string, off: string[]) {
  try {
    window.localStorage.setItem(kept(id), JSON.stringify(off));
  } catch {
    /* Private window: the account still has it. */
  }
}

const NONE: string[] = [];
/** One save at a time, in the order they were pressed. */
let saving: Promise<unknown> = Promise.resolve();

/** What this person switched off, and how to change it. Signed out, or when the answer fails: everything shows. */
export function useMyOnus() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const id = user?.id;
  const q = useQuery({
    queryKey: ["my-onus", id],
    enabled: Boolean(id),
    retry: 1,
    staleTime: 60_000,
    placeholderData: () => remembered(id),
    queryFn: async (): Promise<string[]> => {
      const { data, error } = await supabase.from("my_onus").select("off").eq("user_id", id!).maybeSingle();
      if (error) throw error;
      const off = (data as { off: string[] } | null)?.off ?? [];
      remember(id!, off);
      return off;
    },
  });
  const off = id ? (q.data ?? NONE) : NONE;
  const change = async (keys: string[], on: boolean): Promise<void> => {
    if (!id) return;
    const key = ["my-onus", id];
    await qc.cancelQueries({ queryKey: key });
    const now = qc.getQueryData<string[]>(key) ?? off;
    const next = on ? now.filter((k) => !keys.includes(k)) : [...new Set([...now, ...keys])];
    qc.setQueryData(key, next);
    remember(id, next);
    const save = saving.then(async () => {
      const { error } = await supabase.from("my_onus").upsert({ user_id: id, off: next });
      if (error) throw error;
    });
    saving = save.catch(() => undefined);
    try {
      await save;
    } catch (e) {
      void qc.invalidateQueries({ queryKey: key });
      throw e;
    }
  };
  return { off, change, ready: Boolean(id) && q.data !== undefined, error: q.isError ? q.error : null, retry: () => void q.refetch() };
}

/** Asks "does this address show in my menus?" */
export function useShows(): (to: string) => boolean {
  const { off } = useMyOnus();
  return useCallback(
    (to) => {
      const o = off.length ? optionalAt(to) : null;
      return !o || !off.includes(o.key);
    },
    [off],
  );
}
