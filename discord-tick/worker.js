/**
 * ONUS discord-tick: a tiny Cloudflare Worker with a cron trigger that asks onus.social to refresh
 * the live Discord panels (#now-playing and #trending) every 5 minutes.
 *
 * It holds no Discord token. It only knows the shared tick secret (TICK_SECRET here, the same value as
 * the Pages secret DISCORD_TICK_SECRET) and POSTs to https://onus.social/api/discord/tick with it in the
 * x-onus-tick header. No dependencies, one file. Not deployed by the repo: see README.md next to it.
 */

const TICK_URL = "https://onus.social/api/discord/tick";

export async function tick(env, fetcher = fetch) {
  if (!env.TICK_SECRET) return { ok: false, error: "TICK_SECRET is not set" };
  const res = await fetcher(env.TICK_URL || TICK_URL, {
    method: "POST",
    headers: { "x-onus-tick": env.TICK_SECRET, accept: "application/json" },
    signal: AbortSignal.timeout(25000),
  });
  const body = await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, body: body.slice(0, 500) };
}

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      tick(env).then(
        (r) => console.log(`onus tick ${r.status ?? "-"} ${r.ok ? "ok" : "failed"}`),
        (e) => console.log(`onus tick failed: ${e && e.message ? e.message : e}`),
      ),
    );
  },
  // A plain visit says what this is and does nothing else.
  async fetch() {
    return new Response("ONUS discord-tick: refreshes the ONUS Discord panels every 5 minutes.", { status: 200 });
  },
};
