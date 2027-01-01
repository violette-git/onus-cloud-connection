/** Listening parties, crews, city scenes, mentors and the invite chain (migration 20261227080000_onus_together.sql). */
import { supabase } from "../supabase";
import type { ProfileMini } from "../types";
import type { Mark } from "./messageActions";
import type { HourSong } from "./radioHours";

export * from "./new/party";

export type Person = Pick<ProfileMini, "handle" | "display_name" | "avatar_url"> & { id: string };
export type ChartSong = HourSong & { charting: boolean };
export interface PartyCard {
  id: string;
  title: string;
  host: Person;
  starts_at: string;
  ends_at: string;
  songs: number;
  cover: HourSong | null;
  here: number;
  coming: boolean;
}
export interface PartyMessage {
  id: number;
  key: string;
  body: string;
  at: string;
  who: Person;
  edited?: boolean;
  /** The key of the message it answers. */
  reply?: string | null;
  marks?: Mark[];
}
export interface PartyLook extends PartyCard {
  now_ms: number;
  start_ms: number;
  end_ms: number;
  mine: boolean;
  chat_open: boolean;
  list: Array<HourSong & { at_ms: number; duration_ms: number; audio_key: string | null }>;
  people: Person[];
  chat: PartyMessage[];
  gone: number[];
}
export interface Crew {
  id: string;
  name: string;
  about: string | null;
  mine: boolean;
  state: "asked" | "in" | null;
  people: Array<Person & { state: "asked" | "in"; starter: boolean }>;
  chart: ChartSong[];
}
export interface City {
  key: string;
  city: string;
  region: string;
}
export interface Scene extends City {
  open: boolean;
  mine: boolean;
  count: number | null;
  artists: Person[];
  chart: ChartSong[];
}
export interface Mentor extends Person {
  topics: string[];
  line: string | null;
  room: number;
  song: ChartSong | null;
  asked: "asked" | "on" | null;
}
export interface MentorMine {
  may: boolean;
  offer: { topics: string[]; line: string | null; room: number; open: boolean } | null;
  asks: Array<{ id: string; topic: string; note: string; state: "asked" | "on"; at: string; to_me: boolean; who: Person }>;
}
export interface Brought extends Person {
  by: string;
  step: number;
  since: string;
  songs: number;
  song: ChartSong | null;
}

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw error;
  return data as T;
}
export const togetherKeys = {
  parties: ["together", "parties"] as const,
  crews: ["together", "crews"] as const,
  scenes: ["together", "scenes"] as const,
  mentors: ["together", "mentors"] as const,
  chain: ["together", "chain"] as const,
};
export const fetchParties = () => call<PartyCard[]>("party_list");
export const createParty = (title: string, songs: string[], at: string | null) => call<string>("party_create", { p_title: title, p_songs: songs, p_at: at });
export const lookParty = (id: string, after: number) => call<PartyLook>("party_look", { p_id: id, p_after: after });
export const comeParty = (id: string, on: boolean) => call<boolean>("party_coming", { p_id: id, p_on: on });
export const sayParty = (id: string, body: string) => call<number>("party_say", { p_id: id, p_body: body });
export const endParty = (id: string) => call<null>("party_end", { p_id: id });
export const reportTogether = (type: "party" | "party_message" | "crew" | "mentor", target: string, reason: string) => call<null>("together_report", { p_type: type, p_target: target, p_reason: reason });

export const fetchCrews = () => call<Crew[]>("crew_list");
export const fetchCrew = (id: string) => call<Crew | null>("crew_get", { p_crew: id });
export const makeCrew = (name: string, about: string) => call<string>("crew_make", { p_name: name, p_about: about || null });
export const askCrew = (id: string, handle: string) => call<null>("crew_ask", { p_crew: id, p_handle: handle });
export const answerCrew = (id: string, yes: boolean) => call<null>("crew_answer", { p_crew: id, p_yes: yes });
export const leaveCrew = (id: string, who?: string) => call<null>("crew_leave", { p_crew: id, p_who: who ?? null });
export const endCrew = (id: string) => call<null>("crew_end", { p_crew: id });

export const fetchScenes = () => call<Array<City & { artists: number; top: ChartSong | null }>>("city_list");
export const fetchScene = (key: string) => call<Scene | null>("city_get", { p_key: key });
export const fetchMyCity = () => call<City | null>("city_mine");
export const setMyCity = (city: string, region: string) => call<string | null>("city_set", { p_city: city, p_region: region });

export const fetchMentors = (topic: string | null) => call<Mentor[]>("mentor_list", { p_topic: topic });
export const fetchMentorMine = () => call<MentorMine>("mentor_mine");
export const offerMentor = (o: { topics: string[]; line: string; room: number; open: boolean }) => call<null>("mentor_offer", { p_topics: o.topics, p_line: o.line || null, p_room: o.room, p_open: o.open });
export const askMentor = (id: string, topic: string, note: string) => call<null>("mentor_ask", { p_mentor: id, p_topic: topic, p_note: note });
export const answerMentor = (id: string, yes: boolean) => call<null>("mentor_answer", { p_id: id, p_yes: yes });
export const doneMentor = (id: string) => call<null>("mentor_done", { p_id: id });

export const fetchChain = () => call<Brought[]>("invite_chain");
export const invitedBy = () => call<string | null>("invite_from");
export const forgetInvite = () => call<null>("invite_forget");

/* The handle of whoever's link was used, kept on this device until there is an account. */
const INVITE = "onus:invited-by";
export function keepInvite(handle: string) {
  try {
    localStorage.setItem(INVITE, JSON.stringify({ handle, at: Date.now() }));
  } catch {
    /* no storage: the invite is not counted */
  }
}
export async function claimInvite(): Promise<void> {
  type Kept = { handle?: string; at?: number } | null;
  let kept: Kept;
  try {
    kept = JSON.parse(localStorage.getItem(INVITE) ?? "null") as Kept;
    if (kept) localStorage.removeItem(INVITE);
  } catch {
    return;
  }
  if (kept?.handle && kept.at && Date.now() - kept.at < 7 * 86_400_000) await call<boolean>("invite_claim", { p_handle: kept.handle });
}
