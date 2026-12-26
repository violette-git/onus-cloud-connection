/**
 * The ONUS player for other websites, seen from the site: the artist's own switch (artist_permissions, migration
 * 20261226220000_onus_bring_people_in.sql) and what the player may play. The player itself is src/embed.
 */
import { supabase } from "../supabase";
import { parseEmbedSong, type EmbedSong } from "./new/embed";

export * from "./new/embed";

/** What turning the switch on gives ONUS. The same words everywhere it is offered. */
export const SITE_PLAYER_GRANT = "You give ONUS a free, non-exclusive permission to play your song files in the ONUS player on other websites. Turn it off any time and it stops within a minute.";

export const sitePlayerKeys = {
  mine: (uid: string) => ["site-player", "mine", uid] as const,
  songs: ["site-player", "song"] as const,
  song: (id: string) => ["site-player", "song", id] as const,
};

/** Off until the artist has turned it on themselves. */
export async function fetchSitePlayer(uid: string): Promise<boolean> {
  const { data, error } = await supabase.from("artist_permissions").select("site_player").eq("user_id", uid).maybeSingle();
  if (error) throw error;
  return (data as { site_player: boolean } | null)?.site_player === true;
}

export async function setSitePlayer(on: boolean): Promise<boolean> {
  const { data, error } = await supabase.rpc("site_player_set", { p_on: on });
  if (error) throw error;
  return data === true;
}

/** What the player on another website would get for this song right now. */
export async function fetchEmbedSong(id: string): Promise<EmbedSong | null> {
  const { data, error } = await supabase.rpc("embed_song", { p_song: id });
  if (error) throw error;
  return parseEmbedSong(data);
}
