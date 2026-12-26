/**
 * ONUS chat: rooms and messages (migration 20261221090000_onus_chat_bridge.sql). Messages live in ONUS.
 * Rooms linked to a channel in the ONUS Discord server are kept in step by the bridge in the Pages worker
 * (POST /api/chat/sync, src/chat/routes.ts), which this screen pokes when a room opens, every 10 s while
 * it is on screen, and after a new message. Without the bridge the chat works the same inside ONUS.
 */
import { supabase } from "../supabase";
import { chatSyncUrl, type ChatMessage, type ChatRoom } from "./chatLogic";

export type { ChatMessage, ChatRoom } from "./chatLogic";

export const CHAT_MESSAGE_SELECT =
  "id, room_id, source, author_id, discord_author_name, discord_author_avatar_url, body, reply_to, created_at, edited_at, author:profiles!chat_messages_author_id_fkey(id,handle,display_name,avatar_url)";
const ROOM_SELECT = "id, slug, name, about, sort, enabled, discord_channel_id, linked_at";

export const chatKeys = {
  rooms: () => ["chat", "rooms"] as const,
  last: (roomIds: string) => ["chat", "last", roomIds] as const,
  room: (slug: string) => ["chat", "room", slug] as const,
  messages: (roomId: string | undefined) => ["chat", "messages", roomId] as const,
};

export async function listChatRooms(): Promise<ChatRoom[]> {
  const res = await supabase.from("chat_rooms").select(ROOM_SELECT).order("sort", { ascending: true });
  if (res.error) throw res.error;
  return (res.data ?? []) as ChatRoom[];
}

export async function getChatRoom(slug: string): Promise<ChatRoom | null> {
  const res = await supabase.from("chat_rooms").select(ROOM_SELECT).eq("slug", slug).maybeSingle();
  if (res.error) throw res.error;
  return (res.data as ChatRoom | null) ?? null;
}

/** The newest message in each room, for the room list. */
export async function lastMessages(rooms: ChatRoom[]): Promise<Record<string, ChatMessage | null>> {
  const out: Record<string, ChatMessage | null> = {};
  await Promise.all(
    rooms.map(async (r) => {
      const res = await supabase.from("chat_messages").select(CHAT_MESSAGE_SELECT).eq("room_id", r.id).order("created_at", { ascending: false }).limit(1);
      if (res.error) throw res.error;
      out[r.id] = ((res.data ?? [])[0] as unknown as ChatMessage | undefined) ?? null;
    }),
  );
  return out;
}

/** The newest 100 messages of a room, oldest first. */
export async function listChatMessages(roomId: string): Promise<ChatMessage[]> {
  const res = await supabase.from("chat_messages").select(CHAT_MESSAGE_SELECT).eq("room_id", roomId).order("created_at", { ascending: false }).limit(100);
  if (res.error) throw res.error;
  return ((res.data ?? []) as unknown as ChatMessage[]).reverse();
}

export async function sendChatMessage(roomId: string, authorId: string, body: string, replyTo: string | null): Promise<void> {
  const res = await supabase.from("chat_messages").insert({ room_id: roomId, author_id: authorId, source: "onus", body: body.trim(), reply_to: replyTo });
  if (res.error) throw res.error;
}

export async function deleteChatMessage(id: string): Promise<void> {
  const res = await supabase.rpc("chat_message_delete", { p_message: id });
  if (res.error) throw res.error;
}

export async function hideChatMessage(id: string, hidden: boolean): Promise<void> {
  const res = await supabase.rpc("chat_message_hide", { p_message: id, p_hidden: hidden });
  if (res.error) throw res.error;
}

export async function reportChatMessage(id: string, reason: string): Promise<void> {
  const res = await supabase.rpc("chat_report", { p_message: id, p_reason: reason.trim() });
  if (res.error) throw res.error;
}

/** Admins only (the same check as /admin/radio). null unlinks the room. */
export async function linkChatRoom(roomId: string, channelId: string | null): Promise<ChatRoom> {
  const res = await supabase.rpc("chat_room_link", { p_room: roomId, p_channel: channelId });
  if (res.error) throw res.error;
  return res.data as ChatRoom;
}

/**
 * Ask the bridge for one sync round. Best effort: any failure (no worker in local dev, bridge off, network)
 * is ignored, because the chat works without it. `sent`: this person just sent or removed a message, so pass it
 * to Discord now instead of waiting for a round.
 */
export async function pokeChatBridge(slug: string, sent = false): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const { url, cross } = chatSyncUrl(slug, window.location.hostname, sent);
    // no-cors: a plain "please sync" whose answer nobody reads
    await fetch(url, { method: "POST", headers: { accept: "application/json" }, ...(cross ? { mode: "no-cors" as const, credentials: "omit" as const } : {}) });
  } catch {
    /* the chat works without the bridge */
  }
}
