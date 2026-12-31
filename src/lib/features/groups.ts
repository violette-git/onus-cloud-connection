/** Group messages (migration 20261228000000_onus_group_messages.sql). */
import { displayName } from "../format";
import { supabase } from "../supabase";
import type { ProfileMini, Song } from "../types";
import type { Mark } from "./messageActions";
import { nameList } from "./sendSong";
import type { AskResult, Friend } from "./sharedPlaylists";

export const GROUP_ROOM = 20;
export const GROUP_NAME_MAX = 60;

export interface GroupPerson extends ProfileMini {
  id: string;
}

/** Someone in the group you have open. */
export interface GroupMember extends GroupPerson {
  joined_at?: string;
  /** When they last looked. Empty when they or you have "Seen" off. */
  seen_at?: string | null;
}

export interface GroupMessage {
  id: string;
  /** say = a message, in and out = `about` joined or left, name = the group got the name in body. */
  what: "say" | "in" | "out" | "name";
  sender: GroupPerson | null;
  about: GroupPerson | null;
  body: string;
  hidden: boolean;
  has_song: boolean;
  song: Song | null;
  created_at: string;
  /** Taken away by its writer. */
  deleted?: boolean;
  edited?: boolean;
  /** The message it answers. */
  reply?: string | null;
  marks?: Mark[];
}

export interface GroupTalk {
  group: { id: string; name: string | null; owner_id: string | null; quiet: boolean; blocked: boolean };
  people: GroupMember[];
  messages: GroupMessage[];
}

export interface GroupRow {
  id: string;
  name: string | null;
  owner_id: string | null;
  quiet: boolean;
  at: string;
  count: number;
  people: GroupPerson[];
  last: Pick<GroupMessage, "what" | "body" | "has_song" | "hidden" | "deleted" | "sender" | "about" | "created_at"> | null;
  unread: number;
}

export const groupKeys = {
  list: (uid: string | undefined) => ["groups", uid] as const,
  talk: (uid: string | undefined, id: string) => ["group", uid, id] as const,
  friends: (id: string | null) => ["group-friends", id] as const,
};

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

export const groupList = async () => (await call<GroupRow[] | null>("group_list")) ?? [];
export const groupLook = (id: string, after: string | null) => call<GroupTalk>("group_look", { p_group: id, p_after: after });
export const groupFriends = async (id: string | null) => (await call<Friend[] | null>("group_friends", { p_group: id })) ?? [];
export const groupSay = (id: string, body: string, song: string | null) => call<string>("group_say", { p_group: id, p_body: body, p_song: song });
export const groupRename = (id: string, name: string) => call<null>("group_rename", { p_group: id, p_name: name });
export const groupQuiet = (id: string, on: boolean) => call<null>("group_quiet", { p_group: id, p_on: on });
/** Without `who` you leave for good. With it, you take that person out. */
export const groupLeave = (id: string, who: string | null = null) => call<null>("group_leave", { p_group: id, p_who: who });
export const groupReport = (message: string, reason: string) => call<null>("group_report", { p_message: message, p_reason: reason });

type PutIn = { id: string; added: string[]; refused: AskResult["refused"] };
export const groupStart = (who: string[], name: string) => call<PutIn>("group_start", { p_who: who, p_name: name });
export async function groupAdd(id: string, who: string[]): Promise<AskResult> {
  const r = await call<PutIn>("group_add", { p_group: id, p_who: who });
  return { done: r.added, refused: r.refused };
}

/** Its name, or the names of the others when it has none. */
export function groupTitle(name: string | null, others: GroupPerson[]): string {
  return name || (others.length ? nameList(others.map((p) => displayName(p))) : "Just you");
}

/** The line in the middle of the talk for someone joining, leaving, or a new name. */
export function groupLine(m: Pick<GroupMessage, "what" | "sender" | "about" | "body">, me: string | undefined): string {
  const who = (p: GroupPerson | null, start: boolean) => (p && p.id === me ? (start ? "You" : "you") : displayName(p));
  if (m.what === "in") return `${who(m.sender, true)} added ${who(m.about, false)}`;
  if (m.what === "out") return m.sender?.id === m.about?.id ? `${who(m.about, true)} left` : `${who(m.sender, true)} took ${who(m.about, false)} out`;
  return m.body ? `${who(m.sender, true)} named the group ${m.body}` : `${who(m.sender, true)} took the group's name away`;
}

/** A look brings the whole talk or only what is new or changed, with a little overlap: one list, each message once, oldest first. */
export function mergeTalk(was: GroupTalk | undefined, now: GroupTalk): GroupTalk {
  if (!was) return now;
  const byId = new Map(was.messages.map((m) => [m.id, m]));
  for (const m of now.messages) byId.set(m.id, m);
  return { ...now, messages: [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)) };
}
