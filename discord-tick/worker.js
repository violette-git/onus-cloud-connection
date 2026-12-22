/**
 * ONUS discord-tick: a tiny Cloudflare Worker with a cron trigger that, every 5 minutes, asks onus.social to
 * 1. refresh the live Discord panels (#now-playing and #trending), and
 * 2. send any Bluesky launch posts whose time has come (the ones with Auto on, on /admin/posts).
 *
 * It holds no Discord token and no Bluesky password. It only knows two shared secrets:
 * - TICK_SECRET (same value as the Pages secret DISCORD_TICK_SECRET): POST /api/discord/tick
 * - SOCIAL_TICK_SECRET (same value as the Pages secret SOCIAL_TICK_SECRET): POST /api/social/tick
 * each sent in the x-onus-tick header. Either one may be left unset, and that call is skipped.
 * No dependencies, one file. Not deployed by the repo: see README.md next to it.
 */

const TICK_URL = "https://onus.social/api/discord/tick";
const SOCIAL_TICK_URL = "https://onus.social/api/social/tick";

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

/** The launch posts timer: skipped when SOCIAL_TICK_SECRET is not set. */
export async function socialTick(env, fetcher = fetch) {
  if (!env.SOCIAL_TICK_SECRET) return { ok: false, skipped: true, error: "SOCIAL_TICK_SECRET is not set" };
  const res = await fetcher(env.SOCIAL_TICK_URL || SOCIAL_TICK_URL, {
    method: "POST",
    headers: { "x-onus-tick": env.SOCIAL_TICK_SECRET, accept: "application/json" },
    signal: AbortSignal.timeout(25000),
  });
  const body = await res.text().catch(() => "");
  return { ok: res.ok, status: res.status, body: body.slice(0, 500) };
}

const log = (name) => [
  (r) => console.log(`onus ${name} ${r.skipped ? "skipped" : `${r.status ?? "-"} ${r.ok ? "ok" : "failed"}`}`),
  (e) => console.log(`onus ${name} failed: ${e && e.message ? e.message : e}`),
];

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(tick(env).then(...log("tick")));
    ctx.waitUntil(socialTick(env).then(...log("social tick")));
  },
  // A plain visit says what this is and does nothing else.
  async fetch() {
    return new Response("ONUS discord-tick: refreshes the ONUS Discord panels and sends due Bluesky launch posts every 5 minutes.", { status: 200 });
  },
};
