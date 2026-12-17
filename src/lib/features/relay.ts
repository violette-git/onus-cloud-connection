/** 8. Prompt Relay: each player adds one piece while seeing only the piece before theirs. */
import { supabase } from "../supabase";
import { RELAY_PIECE_SELECT, RELAY_PLAYER_SELECT, RELAY_SELECT } from "../selects";
import type { Relay, RelayPiece, RelayPieceKind, RelayPlayer, RelayStatus, RelayTurnView } from "../types";
import { check, one, rows } from "./shared";

export const relayKeys = {
  all: ["relays"] as const,
  list: (filter: { status?: RelayStatus; creatorId?: string } = {}) => ["relays", "list", filter] as const,
  detail: (id: string) => ["relays", "detail", id] as const,
  players: (id: string) => ["relays", "players", id] as const,
  pieces: (id: string) => ["relays", "pieces", id] as const,
  myTurn: (id: string, userId: string | undefined) => ["relays", "my-turn", id, userId] as const,
};

/** Whose turn it is: players in join order, the first `pieceCount` have played. */
export function currentTurnUserId(players: RelayPlayer[], relay: Pick<Relay, "status" | "piece_count">): string | null {
  if (relay.status !== "gathering") return null;
  const ordered = [...players].sort((a, b) => a.joined_at.localeCompare(b.joined_at) || a.user_id.localeCompare(b.user_id));
  return ordered[relay.piece_count]?.user_id ?? null;
}

export async function listRelays(filter: { status?: RelayStatus; creatorId?: string; limit?: number } = {}): Promise<Relay[]> {
  let q = supabase.from("relays").select(RELAY_SELECT).order("created_at", { ascending: false }).limit(filter.limit ?? 30);
  if (filter.status) q = q.eq("status", filter.status);
  if (filter.creatorId) q = q.eq("creator_id", filter.creatorId);
  return rows<Relay>(await q);
}

export async function getRelay(id: string): Promise<Relay | null> {
  return check<Relay>(await supabase.from("relays").select(RELAY_SELECT).eq("id", id).maybeSingle());
}

/** Players of several relays in one call, for list pages. */
export async function listPlayersFor(relayIds: string[]): Promise<RelayPlayer[]> {
  const ids = [...new Set(relayIds)];
  if (ids.length === 0) return [];
  return rows<RelayPlayer>(await supabase.from("relay_players").select("*").in("relay_id", ids));
}

export async function listPlayers(relayId: string): Promise<RelayPlayer[]> {
  return rows<RelayPlayer>(await supabase.from("relay_players").select(RELAY_PLAYER_SELECT).eq("relay_id", relayId).order("joined_at"));
}

/** Pieces you may read: your own, the whole chain for the last player, everything after the reveal. */
export async function listPieces(relayId: string): Promise<RelayPiece[]> {
  return rows<RelayPiece>(await supabase.from("relay_pieces").select(RELAY_PIECE_SELECT).eq("relay_id", relayId).order("position"));
}

/** Your turn state and the one piece right before yours. Null when signed out or the relay is gone. */
export async function getMyTurn(relayId: string): Promise<RelayTurnView | null> {
  const data = rows<RelayTurnView>(await supabase.rpc("relay_previous_piece", { p_relay: relayId }));
  return data[0] ?? null;
}

/** Start a relay. pieceKinds sets the order and the number of players (4 to 8). You take the first turn. */
export async function createRelay(userId: string, input: { title: string; pieceKinds: RelayPieceKind[] }): Promise<Relay> {
  if (input.pieceKinds.length < 4 || input.pieceKinds.length > 8) throw new Error("A relay has 4 to 8 pieces.");
  return one<Relay>(
    await supabase
      .from("relays")
      .insert({ creator_id: userId, title: input.title.trim(), piece_kinds: input.pieceKinds })
      .select(RELAY_SELECT)
      .single(),
    "relay",
  );
}

/** Change the title, or the piece order before anyone plays. */
export async function updateRelay(id: string, patch: { title?: string; pieceKinds?: RelayPieceKind[] }): Promise<void> {
  const row: Record<string, unknown> = {};
  if (patch.title !== undefined) row.title = patch.title.trim();
  if (patch.pieceKinds !== undefined) row.piece_kinds = patch.pieceKinds;
  const { error } = await supabase.from("relays").update(row).eq("id", id);
  if (error) throw error;
}

export async function deleteRelay(id: string): Promise<void> {
  const { error } = await supabase.from("relays").delete().eq("id", id);
  if (error) throw error;
}

export async function joinRelay(userId: string, relayId: string): Promise<void> {
  const { error } = await supabase.from("relay_players").insert({ relay_id: relayId, user_id: userId });
  if (error) throw error;
}

/** Leave (yourself) or remove a player (the starter). Only players who have not added a piece yet. */
export async function leaveRelay(relayId: string, userId: string): Promise<void> {
  const { error } = await supabase.from("relay_players").delete().eq("relay_id", relayId).eq("user_id", userId);
  if (error) throw error;
}

/** Add your piece on your turn. Returns its position. */
export async function addPiece(relayId: string, text: string): Promise<number> {
  const { data, error } = await supabase.rpc("relay_add_piece", { p_relay: relayId, p_text: text.trim() });
  if (error) throw error;
  return data as number;
}

/** The starter ends a stalled relay (2 or more pieces); the last player then makes the song. */
export async function wrapUpRelay(relayId: string): Promise<void> {
  const { error } = await supabase.rpc("relay_wrap_up", { p_relay: relayId });
  if (error) throw error;
}

/** The last player posts the Suno link; the whole chain is revealed and credited. */
export async function finishRelay(relayId: string, sunoUrl: string): Promise<void> {
  const { error } = await supabase.rpc("relay_finish", { p_relay: relayId, p_suno_url: sunoUrl.trim() });
  if (error) throw error;
}
