/**
 * Self-serve account deletion (Settings, "Delete my account"), migration 20261222050000_onus_account_delete.sql.
 *
 * Goes through the worker route POST /api/account/delete, which deletes the account and then its song and take
 * files from storage. When the worker is not there (local dev, or the worker can't be reached), it calls
 * delete_my_account directly: the account is still deleted and its files are listed for the owner to remove.
 */
import { supabase } from "../supabase";

export { handleMatches } from "./accountLogic";

export async function deleteMyAccount(handle: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in again to delete your account.");
  let res: Response | null = null;
  try {
    res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ handle }),
    });
  } catch {
    res = null;
  }
  if (res && res.ok) return;
  const isJson = res?.headers.get("content-type")?.includes("application/json");
  if (res && isJson && res.status !== 404 && res.status !== 503) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? "ONUS could not delete your account just now. Nothing was deleted. Try again in a minute.");
  }
  const rpc = await supabase.rpc("delete_my_account", { p_handle: handle });
  if (rpc.error) throw rpc.error;
}
