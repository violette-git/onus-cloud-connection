/**
 * Worker errors for the owner console: a caught exception in a worker route is sent to
 * log_client_error (source 'worker') through the Supabase REST rpc endpoint with the publishable key,
 * in the background (ctx.waitUntil), so the visitor's answer never waits for it and a failure is silent.
 * The id is a fixed label per area (never a visitor's), so each area has its own small rate limit.
 */
import { normalizePath } from "../lib/trackCore";

interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

export function workerErrorBody(area: string, err: unknown, pathname: string): Record<string, string> {
  const e = err instanceof Error ? err : null;
  const message = `${area}: ${e ? `${e.name && e.name !== "Error" ? `${e.name}: ` : ""}${e.message}` : String(err)}`.slice(0, 300);
  const body: Record<string, string> = { source: "worker", message, path: normalizePath(pathname), release: "worker", anon_id: `onus-worker-${area}`.slice(0, 64) };
  if (e?.stack) body.stack = e.stack.slice(0, 4000);
  return body;
}

export function reportWorkerError(ctx: Ctx, cfg: { supabaseUrl: string; supabaseKey: string }, area: string, err: unknown, pathname: string): void {
  try {
    const p = workerErrorBody(area, err, pathname);
    ctx.waitUntil(
      fetch(`${cfg.supabaseUrl}/rest/v1/rpc/log_client_error`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}` },
        body: JSON.stringify({ p }),
      }).then(
        () => undefined,
        () => undefined,
      ),
    );
  } catch {
    /* reporting is best effort */
  }
}
