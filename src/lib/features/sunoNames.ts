/**
 * The person's own Suno names. A song file carries the name of the account that made it, so ONUS asks once whether
 * that name is theirs. A file with another name still goes on the page, and ONUS takes a look before it plays.
 */
import { supabase } from "../supabase";

export const sunoNameKeys = { mine: (uid: string) => ["suno-names", uid] as const };

/** Null when ONUS can't say: the list isn't switched on yet, or didn't answer. The box then asks nothing. */
export async function fetchMySunoNames(): Promise<string[] | null> {
  const { data, error } = await supabase.rpc("my_suno_names");
  if (error || !Array.isArray(data)) return null;
  return data.filter((n): n is string => typeof n === "string" && Boolean(n.trim()));
}

/** ok: it's theirs now. taken: another artist here has it. other: they already have a different one. off: not switched on yet. */
export async function confirmSunoName(name: string): Promise<"ok" | "taken" | "other" | "off"> {
  const { data, error } = await supabase.rpc("confirm_suno_name", { p_name: name });
  if (error?.code === "PGRST202") return "off";
  if (error) throw error;
  return data === "taken" || data === "other" ? data : "ok";
}
