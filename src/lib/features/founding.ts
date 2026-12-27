/** How many of the 100 founding artist badges are left (migration 20261226221000_onus_bring_people_in.sql). */
import { supabase } from "../supabase";

export const foundingKeys = { left: ["founding", "left"] as const };

export async function fetchFoundingLeft(): Promise<number> {
  const { data, error } = await supabase.rpc("founding_left");
  if (error) throw error;
  return Number(data ?? 0);
}
