/**
 * Edit, delete, emoji and "reply to this one", the same for all four kinds of ONUS messages (migration
 * 20261230230000_onus_message_actions.sql): between two people, in a group, in a chat room and at a party.
 */
import { supabase } from "../supabase";

export * from "./new/messageMarks";

export type TalkKind = "dm" | "group" | "room" | "party";

async function call(fn: string, args: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw error;
}

export const editMessage = (kind: TalkKind, id: string, body: string) => call("message_edit", { p_kind: kind, p_id: id, p_body: body });
export const deleteMessage = (kind: TalkKind, id: string) => call("message_delete", { p_kind: kind, p_id: id });
export const reactMessage = (kind: TalkKind, id: string, emoji: string, on: boolean) => call("message_react", { p_kind: kind, p_id: id, p_emoji: emoji, p_on: on });
/** `where` is the other person, the group or the party. Chat rooms set reply_to themselves (sendChatMessage). */
export const answerMessage = (kind: Exclude<TalkKind, "room">, where: string, body: string, song: string | null, reply: string) =>
  call("message_answer", { p_kind: kind, p_where: where, p_body: body, p_song: song, p_reply: reply });

/** Up to when you read each conversation while "Seen" was off (migration 20261231060000_onus_seen.sql). */
export async function quietReads(): Promise<Map<string, number>> {
  const { data } = await supabase.from("quiet_reads").select("other_id,at");
  return new Map((data ?? []).map((r: { other_id: string; at: string }) => [r.other_id, Date.parse(r.at)]));
}
