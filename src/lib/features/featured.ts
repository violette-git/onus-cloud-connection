/**
 * ONUS Featured (migration 20261226040000_onus_featured.sql): one song a month from each artist. The database
 * keeps the rule (one row per artist and calendar month); these calls only ask and show what it said.
 */
import { supabase } from "../supabase";
import { parseFeaturedMine, type FeaturedMine } from "./featuredWords";

export * from "./featuredWords";

export const featuredKeys = { all: ["featured"] as const, mine: (uid: string) => ["featured", "mine", uid] as const };

const read = (res: { data: unknown; error: unknown }): FeaturedMine => {
  if (res.error) throw res.error;
  const mine = parseFeaturedMine(res.data);
  if (!mine) throw new Error("ONUS Featured gave an answer this page can't read. Refresh the page and try again.");
  return mine;
};

export const fetchFeaturedMine = async (): Promise<FeaturedMine> => read(await supabase.rpc("featured_mine"));
export const addToFeatured = async (songId: string): Promise<FeaturedMine> => read(await supabase.rpc("featured_add", { p_song: songId }));
export const takeOffFeatured = async (songId: string): Promise<FeaturedMine> => read(await supabase.rpc("featured_remove", { p_song: songId }));
