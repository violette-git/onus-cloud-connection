/**
 * ONUS Kids (migration 20261231070000_onus_kids.sql): what artists offer and what ONUS owners OK. The page children use is not
 * part of this app: it is public/kids/, a page of its own with no sign-in and no counting.
 */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../supabase";
import { useFlags } from "../flags";
import { adminKeys, rpc, useAdminWrite } from "./admin";

export const KIDS_AGES = ["5 and under", "6 to 8", "9 to 12"] as const;
export const KIDS_UP = ["everyone", "6 and up", "9 and up"] as const;
export type KidsTopic = "love" | "words" | "drink" | "fight" | "scary" | "faith";
export type KidsSet = "dance" | "sing" | "quiet" | "bed";
export const KIDS_SETS: Array<[KidsSet, string]> = [["dance", "Dance"], ["sing", "Sing"], ["quiet", "Quiet"], ["bed", "Bedtime"]];
/** Each topic: its name, the youngest group it can be in (kids_floor in the database holds the same), and words that hint at it. */
export const KIDS_TOPICS: Record<KidsTopic, { name: string; floor: number; look: RegExp }> = {
  love: { name: "Love and crushes", floor: 1, look: /\b(kiss\w*|crush\w*|boyfriend|girlfriend|in love|lovers?|heartbreak|dating|baby girl|babe)\b/gi },
  words: { name: "Rude words", floor: 1, look: /\b(dumb|stupid|shut up|sucks|hell|damn\w*|butt|ass|crap|bitch\w*|shit\w*|f+u+c+k\w*|idiot\w*)\b/gi },
  drink: { name: "Drinking, smoking, drugs", floor: 2, look: /\b(wine|beer|whiske?y|vodka|liquor|drunk|bottle|bar|smok\w*|cigarette\w*|weed|vap\w*|pills?|high)\b/gi },
  fight: { name: "Fighting and weapons", floor: 1, look: /\b(fight\w*|fought|sword\w*|gun\w*|punch\w*|cannon\w*|knife|knives|bullet\w*|shoot\w*|shot|war)\b/gi },
  scary: { name: "Scary or very sad", floor: 1, look: /\b(die[sd]?|dying|dead|death|kill\w*|blood\w*|ghost\w*|monster\w*|afraid|crying|grave\w*|demon\w*|not coming home|gone for good)\b/gi },
  faith: { name: "Faith", floor: 0, look: /\b(pray\w*|heaven|god|lord|jesus|allah|amen|bless\w*|church)\b/gi },
};
export const TOPIC_KEYS = Object.keys(KIDS_TOPICS) as KidsTopic[];
export const kidsFloor = (said: number, topics: KidsTopic[]) => Math.max(said, ...topics.map((t) => KIDS_TOPICS[t].floor));
export const topicsIn = (words: string) => TOPIC_KEYS.filter((t) => new RegExp(KIDS_TOPICS[t].look.source, "i").test(words));

export const REPORT_WORDS: Record<string, string> = {
  grown_up: "too grown-up for kids", sexual: "sexual content", swearing: "strong swearing", hate: "hate", self_harm: "self-harm",
  cover: "the title or cover isn't right", words: "the words don't match the song", other: "something else",
};

/** The way into Kids shows once at least one song plays there. A switch that is missing or still loading reads as no. */
export function useKidsDoor(): boolean {
  const { flags } = useFlags();
  return flags.kids_door === true && flags.kids === true;
}

/* ------------------------------------------------------------------ artists */

export type KidsState = "asking" | "waiting" | "on" | "passed" | "reported" | "changed";
export interface MyKidsSong {
  id: string; title: string; cover_url: string | null; file: boolean; explicit: boolean; lyrics: string; status: KidsState | null;
  said_age: number | null; said_topics: KidsTopic[] | null; age: number | null; why: string | null; second_used: boolean | null; second_look: boolean | null;
  from_title: string | null; from_handle: string | null;
}
export interface KidsAsk { id: string; title: string; from_title: string; handle: string; name: string; yes: boolean }

export const myKidsKey = ["kids", "mine"] as const;
export const fetchMyKids = () => rpc<{ songs: MyKidsSong[]; asks: KidsAsk[] }>("my_kids_songs");
export const kidsOffer = (p: { song: string; age: number; topics: KidsTopic[]; words: string; noWords: boolean; mine: boolean; from: string | null }) =>
  rpc<string>("kids_offer", { p_song: p.song, p_age: p.age, p_topics: p.topics, p_words: p.words, p_no_words: p.noWords, p_mine: p.mine, p_from: p.from });
export const kidsTakeOff = (song: string) => rpc<null>("kids_take_off", { p_song: song });
export const kidsSecondLook = (song: string) => rpc<null>("kids_second_look", { p_song: song });
export const kidsAnswer = (p: { song: string; yes: boolean }) => rpc<null>("kids_answer", { p_song: p.song, p_yes: p.yes });

/** The song an ONUS link points at. */
export async function songAt(link: string): Promise<{ id: string; title: string; owner: string } | null> {
  const id = /[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/i.exec(link)?.[0];
  if (!id) return null;
  const { data } = await supabase.from("songs").select("id,title,owner:profiles!songs_owner_id_fkey(handle)").eq("id", id).maybeSingle();
  const d = data as unknown as { id: string; title: string; owner: { handle: string } | null } | null;
  return d && { id: d.id, title: d.title, owner: d.owner?.handle ?? "" };
}

/* ------------------------------------------------------------------ ONUS owners */

export interface KidsItem {
  id: string; title: string; artist: string; handle: string; level: string | null; cover_url: string | null; state: KidsState; track: string | null; audio: string | null; ms: number | null;
  said_age: number; said_topics: KidsTopic[]; words: string; age: number | null; topics: KidsTopic[]; sets: KidsSet[]; art: string; why: string | null;
  from_title: string | null; from_handle: string | null; second_look: boolean; report_reason: string | null; was: string | null; at: string; decided_at: string | null;
}
export interface AdminKids { open: boolean; waiting: KidsItem[]; on: KidsItem[]; passed: KidsItem[]; asking: number }
export const adminKidsKey = [...adminKeys.all, "kids"] as const;
export const fetchAdminKids = () => rpc<AdminKids>("admin_kids");
const DOOR = [["feature_flags"]] as const;
export const useKidsOk = () =>
  useAdminWrite(
    (p: { item: KidsItem; age: number; topics: KidsTopic[]; sets: KidsSet[]; art: string }) =>
      rpc<null>("admin_kids_ok", { p_song: p.item.id, p_title: p.item.title, p_track: p.item.track, p_words: p.item.words, p_age: p.age, p_topics: p.topics, p_sets: p.sets, p_art: p.art }),
    DOOR,
  );
export const useKidsPass = () => useAdminWrite((p: { id: string; why: string }) => rpc<null>("admin_kids_pass", { p_song: p.id, p_why: p.why }), DOOR);
export const useKidsOff = () => useAdminWrite((id: string) => rpc<null>("admin_kids_off", { p_song: id }), DOOR);

/* ------------------------------------------------------------------ the drawn covers (public/kids/art.js, shared with the kids' page) */

export interface KidsArt { art: (s: { id: string; title: string; art: string; cover?: string | null }) => string; names: Record<string, string> }
let artLoad: Promise<KidsArt> | null = null;
function loadArt(): Promise<KidsArt> {
  const w = window as unknown as { KidsArt?: KidsArt };
  return (artLoad ??= new Promise<KidsArt>((yes, no) => {
    if (w.KidsArt) return yes(w.KidsArt);
    const s = document.createElement("script");
    s.src = "/kids/art.js";
    s.onload = () => (w.KidsArt ? yes(w.KidsArt) : no(new Error("no covers")));
    s.onerror = () => no(new Error("no covers"));
    document.head.append(s);
  }).catch((e) => {
    artLoad = null;
    throw e;
  }));
}
export function useKidsArt(): KidsArt | null {
  const [a, set] = useState<KidsArt | null>(null);
  useEffect(() => {
    let on = true;
    loadArt().then((x) => on && set(x), () => undefined);
    return () => void (on = false);
  }, []);
  return a;
}

export function useMyKids(on: boolean) {
  return useQuery({ queryKey: myKidsKey, queryFn: fetchMyKids, enabled: on });
}
/** A cover that was uploaded to ONUS: the only pictures that may show to children, because nothing else is asked for them. */
export const ownPicture = (url: string | null) => Boolean(url && /^https:\/\/onus\.social\/api\/picture\/[0-9a-f]{32}\.jpg$/.test(url));
