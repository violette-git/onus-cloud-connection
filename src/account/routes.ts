/**
 * Account deletion in the ONUS Pages worker (migration 20261222052000_onus_account_delete.sql).
 *
 *   POST /api/account/delete   body {"handle": "<your handle>"}, Authorization: Bearer <access token>
 *
 * Calls delete_my_account(p_handle) as the signed-in person. The database deletes the account (everything
 * else cascades) and returns the R2 keys of the person's song files, car copies, collab takes and pictures. The worker
 * deletes those objects from the RADIO bucket, then calls account_files_purged(p_keys) with the same access
 * token (still signed until it expires) so they leave public.account_deleted_files. Keys that could not be
 * deleted, or every key when the bucket is not connected, stay in that table for the owner to purge.
 */
import { UUID, dbMessage, fail, json, rpc, whoIs, type RadioConfig, type RadioEnv } from "../radio/routes";

export const ACCOUNT_DELETE_PATH = "/api/account/delete";
/** The only R2 keys an account can own (radio song files and their car copies, collab takes, profile pictures and banners). */
export const OWNED_KEY = /^((radio|collab)\/[0-9a-f]{32}\.(mp3|m4a|wav)|pics\/[0-9a-f]{32}\.jpg)$/;
const HANDLE = /^@?[A-Za-z0-9_]{1,40}$/;

export function isAccountApi(pathname: string): boolean {
  return pathname === ACCOUNT_DELETE_PATH;
}

/** Keeps only well formed, distinct R2 keys from the database's answer. */
export function ownedKeys(data: unknown): string[] {
  const list = Array.isArray(data) ? data : [];
  return [...new Set(list.filter((k): k is string => typeof k === "string" && OWNED_KEY.test(k)))];
}

export async function handleAccount(request: Request, env: RadioEnv, cfg: RadioConfig): Promise<Response> {
  if (request.method !== "POST") return fail(405, "Use POST.");
  let handle = "";
  try {
    const body = (await request.json()) as { handle?: unknown };
    handle = typeof body.handle === "string" ? body.handle.trim() : "";
  } catch {
    /* checked below */
  }
  if (!HANDLE.test(handle)) return fail(400, "Type your handle to confirm.");
  const who = await whoIs(request, cfg, "Sign in to delete your account.");
  if (who instanceof Response) return who;
  if (!UUID.test(who.id)) return fail(401, "Sign in to delete your account.");

  let res: { ok: boolean; status: number; data: unknown };
  try {
    res = await rpc(cfg, who, "delete_my_account", { p_handle: handle });
  } catch {
    return fail(502, "ONUS could not reach your account just now. Nothing was deleted. Try again in a minute.");
  }
  if (!res.ok) {
    const status = res.status >= 500 ? 502 : res.status === 401 ? 401 : 400;
    return fail(status, dbMessage(res.data, "ONUS could not delete your account just now. Nothing was deleted. Try again in a minute."));
  }

  const keys = ownedKeys(res.data);
  let removed: string[] = [];
  if (env.RADIO && keys.length > 0) {
    const bucket = env.RADIO;
    const results = await Promise.all(
      keys.map((k) =>
        bucket
          .delete(k)
          .then(() => k)
          .catch(() => null),
      ),
    );
    removed = results.filter((k): k is string => k !== null);
    if (removed.length > 0) {
      try {
        await rpc(cfg, who, "account_files_purged", { p_keys: removed });
      } catch {
        /* The keys stay listed for the owner; the files themselves are gone. */
      }
    }
  }
  return json(200, { deleted: true, files: keys.length, files_removed: removed.length });
}
