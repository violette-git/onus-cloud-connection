/**
 * ONUS chat: the pure parts the chat screen uses (no network). Tested by `npm run test:chat`.
 */

export interface ChatAuthor {
  id?: string;
  handle: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface ChatMessage {
  id: string;
  room_id: string;
  source: "onus" | "discord";
  author_id: string | null;
  discord_author_name: string | null;
  discord_author_avatar_url: string | null;
  body: string;
  reply_to: string | null;
  created_at: string;
  edited_at: string | null;
  reactions?: Array<{ emoji: string; user_id: string; created_at: string }>;
  author?: ChatAuthor | null;
}

export interface ChatRoom {
  id: string;
  slug: string;
  name: string;
  about: string | null;
  sort: number;
  enabled: boolean;
  discord_channel_id: string | null;
  linked_at: string | null;
}

export const CHAT_MAX = 2000;
/** How often an open room asks the bridge to sync while it is on screen. */
export const CHAT_SYNC_MS = 10_000;
export const DISCORD_CHANNEL_ID = /^[0-9]{15,22}$/;

/** Who wrote it, as the screen shows it. Discord people have no ONUS profile, so no link. */
export function messageAuthor(m: ChatMessage): { name: string; avatar: ChatAuthor; profileHandle: string | null; fromDiscord: boolean } {
  if (m.source === "discord") {
    const name = m.discord_author_name?.trim() || "Discord user";
    return { name, avatar: { handle: name, display_name: name, avatar_url: m.discord_author_avatar_url }, profileHandle: null, fromDiscord: true };
  }
  const a = m.author ?? null;
  const name = a ? a.display_name?.trim() || `@${a.handle}` : "ONUS member";
  return { name, avatar: a ?? { handle: "onus", display_name: name, avatar_url: null }, profileHandle: a?.handle ?? null, fromDiscord: false };
}

/** Oldest first, no repeats, without the people the viewer blocked. */
export function visibleMessages(list: ChatMessage[], blocked: ReadonlySet<string>): ChatMessage[] {
  const seen = new Set<string>();
  const out: ChatMessage[] = [];
  for (const m of list) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    if (m.author_id && blocked.has(m.author_id)) continue;
    out.push(m);
  }
  return out.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

/** What the composer checks before sending. Returns an error to show, or null. */
export function composerError(text: string): string | null {
  const t = text.trim();
  if (!t) return "Write a message first.";
  if (t.length > CHAT_MAX) return `Keep messages under ${CHAT_MAX} characters.`;
  return null;
}

/** Enter sends, Shift and Enter is a new line, and never while an input method is composing. */
export function enterSends(e: { key: string; shiftKey: boolean; isComposing?: boolean }): boolean {
  return e.key === "Enter" && !e.shiftKey && !e.isComposing;
}

/** A short quote of a message for a reply line. */
export function snippet(body: string, max = 80): string {
  const one = body.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

/** The admin's channel id field: digits only, or empty to unlink. Returns the value to save or an error. */
export function parseChannelInput(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const v = raw.trim();
  if (!v) return { ok: true, value: null };
  if (!DISCORD_CHANNEL_ID.test(v)) return { ok: false, error: "A Discord channel id is a long number, like 112233445566778899." };
  return { ok: true, value: v };
}

/**
 * Where to ask for a sync with Discord. onus.social holds the Discord settings; the app opens
 * app.onus.social or a *.onus-2rv.pages.dev address, which have none, so from there the chat asks onus.social itself.
 */
export function chatSyncUrl(slug: string, host: string, sent = false): { url: string; cross: boolean } {
  const path = `/api/chat/sync?room=${encodeURIComponent(slug)}${sent ? "&sent=1" : ""}`;
  const cross = host === "app.onus.social" || host.endsWith(".onus-2rv.pages.dev");
  return { url: cross ? `https://onus.social${path}` : path, cross };
}
