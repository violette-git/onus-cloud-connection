/**
 * What waits for a person inside ONUS: the counts, and what arrived a moment ago (migration
 * 20261228220000_onus_whats_waiting.sql). Only the sorting and folding lives here, so it can be tested alone.
 */
import type { AppNotification, ProfileMini } from "../../types";

/** The same four kinds as alerts on the phone (push_prefs): one set of words for both. */
export type AlertKind = "messages" | "talk" | "likes" | "rest";
export const ALERT_KINDS = [
  ["messages", "Messages", "From people and from your groups. A quiet group stays quiet."],
  ["talk", "Comments, replies and tags", undefined],
  ["likes", "Likes and reposts", undefined],
  ["rest", "Everything else", "Follows, invites, requests, collabs and the radio."],
] as const satisfies ReadonlyArray<readonly [AlertKind, string, string | undefined]>;

const TALK = new Set(["comment", "reply", "tag", "forum_reply"]);
const LIKES = new Set(["song_like", "post_like", "repost", "seal_reaction"]);
export const alertKind = (kind: string): AlertKind => (kind === "message" || kind === "group_message" ? "messages" : TALK.has(kind) ? "talk" : LIKES.has(kind) ? "likes" : "rest");

/** One thing that arrived: a notification with its song's title, or a message. */
export interface Arrival extends Omit<Partial<AppNotification>, "kind"> {
  id: string;
  kind: string;
  created_at: string;
  actor?: (ProfileMini & { id?: string }) | null;
  song_title?: string | null;
  body?: string;
  has_song?: boolean;
  group_name?: string | null;
}

export interface Waiting {
  at: string;
  messages: number;
  notes: number;
  from: string[];
  kinds: string[];
  news: Arrival[];
}
export const NOTHING: Waiting = { at: "", messages: 0, notes: 0, from: [], kinds: [], news: [] };

export const countText = (n: number): string => (n > 99 ? "99+" : String(n));
/** Where the bell goes: to the side that has something new, messages first. */
export const waitingTo = (w: Pick<Waiting, "messages" | "notes">): string => (w.messages > 0 ? "/inbox" : "/notifications");
export const waitingWords = (w: Pick<Waiting, "messages" | "notes">): string => {
  const parts = [w.messages ? `${w.messages} unread ${w.messages === 1 ? "message" : "messages"}` : "", w.notes ? `${w.notes} new ${w.notes === 1 ? "notification" : "notifications"}` : ""].filter(Boolean);
  return parts.length ? parts.join(" and ") : "nothing new";
};

/** The kinds that wait, in a few words for the tile: "Comments, likes". */
export function kindWords(kinds: string[]): string {
  const has = (f: (k: string) => boolean) => kinds.some(f);
  const words = [
    has((k) => alertKind(k) === "talk") && "comments",
    has((k) => alertKind(k) === "likes") && "likes",
    has((k) => k === "follow") && "follows",
    has((k) => alertKind(k) === "rest" && k !== "follow") && "updates",
  ].filter((w): w is string => Boolean(w));
  const line = words.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** Many people doing one small thing is one line: likes of a song or a post, and new followers. */
const foldKey = (n: { id: string; kind: string; song_id?: string | null; post_id?: string | null }): string => {
  if (n.kind === "song_like" && n.song_id) return `song_like:${n.song_id}`;
  if (n.kind === "post_like" && n.post_id) return `post_like:${n.post_id}`;
  return n.kind === "follow" ? "follow" : n.id;
};

export interface Fold<T> {
  key: string;
  /** The newest one, which speaks for the rest. */
  n: T;
  all: T[];
  /** Everyone in it once, the newest first. */
  people: ProfileMini[];
  fresh: boolean;
}

/** Folds a list that is newest first. New and old never share a line, and neither do two different days of old ones. */
export function foldNotes<T extends { id: string; kind: string; created_at: string; song_id?: string | null; post_id?: string | null; actor?: ProfileMini | null }>(list: T[], fresh: (n: T) => boolean): Fold<T>[] {
  const out = new Map<string, Fold<T>>();
  for (const n of list) {
    const isNew = fresh(n);
    const key = `${isNew ? "new" : new Date(n.created_at).toDateString()}:${foldKey(n)}`;
    const was = out.get(key);
    if (!was) out.set(key, { key, n, all: [n], people: n.actor ? [n.actor] : [], fresh: isNew });
    else {
      was.all.push(n);
      if (n.actor && !was.people.some((p) => p.handle === n.actor!.handle)) was.people.push(n.actor);
    }
  }
  return [...out.values()];
}

/** What arrived together, as few slips as it takes: one for each conversation, one for all likes of a song. Oldest first. */
export function foldArrivals(news: Arrival[]): Fold<Arrival>[] {
  const mail = new Map<string, Fold<Arrival>>();
  const notes: Arrival[] = [];
  for (const n of [...news].sort((a, b) => b.created_at.localeCompare(a.created_at))) {
    if (alertKind(n.kind) !== "messages") {
      notes.push(n);
      continue;
    }
    const key = `talk:${n.group_id ?? n.actor?.handle ?? n.id}`;
    const was = mail.get(key);
    if (was) was.all.push(n);
    else mail.set(key, { key, n, all: [n], people: n.actor ? [n.actor] : [], fresh: true });
  }
  return [...mail.values(), ...foldNotes(notes, () => true)].sort((a, b) => a.n.created_at.localeCompare(b.n.created_at));
}

/** "Ada", "Ada and Bo", "Ada, Bo and 3 others". */
export function namesOf(names: string[]): string {
  if (names.length < 3) return names.join(" and ");
  const more = names.length - 2;
  return `${names[0]}, ${names[1]} and ${more} ${more === 1 ? "other" : "others"}`;
}

/** On a slip there is room for one name: "Ada and 3 others". */
export const shortNames = (names: string[]): string => (names.length < 3 ? names.join(" and ") : `${names[0]} and ${names.length - 1} others`);

/** The page someone is on already shows this one, so nothing has to drop in. */
export function onScreen(path: string, kind: AlertKind, to: string): boolean {
  const here = path.replace(/\/+$/, "").toLowerCase();
  if (/^\/auth(\/|$)/.test(here)) return true;
  return kind === "messages" ? here === "/inbox" || here === to.toLowerCase() : here === "/notifications";
}
