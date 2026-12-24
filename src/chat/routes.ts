/**
 * POST /api/chat/sync?room=<slug>: one round of the ONUS chat <-> Discord bridge for one room.
 *
 * The chat screen calls it when a room opens, every ~10 s while the room is on screen, and after a new
 * message. The app's address has no Discord settings of its own, so its chat calls onus.social's. While
 * nobody has a room open, the 5-minute timer runs a round for every room (syncAllRooms). Without DISCORD_BOT_TOKEN, CHAT_BRIDGE=1 and RADIO_UPLOAD_SECRET it answers {relay:"off"} and the
 * chat still works inside ONUS. The database lets one round through per room every 5 seconds.
 *
 * A round:
 *   1. chat_bridge_begin: claim the turn, read the room's Discord channel id and webhook id.
 *   2. Discord to ONUS: read the newest 50 messages (and the ones after the newest known id when there is a
 *      gap), skip our own webhook's posts, copy the rest in with chat_bridge_ingest (new, edited, deleted).
 *   3. ONUS to Discord: chat_bridge_pending; make the room's webhook if it has none; post each waiting
 *      message as "<name> (ONUS)" with allowed_mentions {parse: []}; remove relayed messages people deleted;
 *      record it all with chat_bridge_mark_relayed.
 * A 429 from Discord ends the round (the next round picks up). Nothing here throws to the caller, and the
 * bot token and webhook token are never logged or returned.
 */
import {
  DISCORD_API,
  ROOM_SLUG,
  SNOWFLAKE,
  buildIngest,
  chatTicket,
  compareSnowflakes,
  relayOn,
  retryAfterSeconds,
  webhookPost,
  type BridgeAction,
  type DiscordMessage,
  type PendingMessage,
} from "./bridge";

export interface ChatEnv {
  DISCORD_BOT_TOKEN?: string;
  /** "1" switches the bridge on. */
  CHAT_BRIDGE?: string;
  /** Shared with the database (radio_private.settings upload_secret); signs the bridge tickets. */
  RADIO_UPLOAD_SECRET?: string;
}
export interface ChatConfig {
  supabaseUrl: string;
  supabaseKey: string;
}

export function isChatApi(pathname: string): boolean {
  return pathname === "/api/chat/sync" || pathname === "/api/chat/status";
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

class Stop extends Error {}

export async function handleChat(request: Request, env: ChatEnv, cfg: ChatConfig, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const on = relayOn(env);
  if (url.pathname === "/api/chat/status") return json(200, { relay: on ? "on" : "off" });
  if (request.method !== "POST") return json(405, { error: "Use POST." });
  const room = url.searchParams.get("room") ?? "";
  if (!ROOM_SLUG.test(room)) return json(400, { error: "That room was not found." });
  if (!on) return json(200, { relay: "off" });
  try {
    const out = await syncRoom(room, env as Required<ChatEnv>, cfg, fetcher);
    return json(200, { relay: "on", ...out });
  } catch {
    return json(200, { relay: "on", error: "sync" });
  }
}

/**
 * One round for every room people can open, for the 5-minute timer (/api/discord/tick), so messages keep
 * moving while nobody has a chat room on screen. One room failing never stops the others; nothing throws.
 */
export async function syncAllRooms(env: ChatEnv, cfg: ChatConfig, fetcher: typeof fetch = fetch): Promise<Array<{ room: string; ok: boolean }>> {
  if (!relayOn(env)) return [];
  let slugs: string[] = [];
  try {
    const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/chat_rooms?enabled=is.true&select=slug&order=sort&limit=10`, {
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}`, accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    const rows = res.ok ? ((await res.json()) as Array<{ slug?: unknown }>) : [];
    slugs = (Array.isArray(rows) ? rows : []).map((r) => r?.slug).filter((s): s is string => typeof s === "string" && ROOM_SLUG.test(s));
  } catch {
    return [];
  }
  const out: Array<{ room: string; ok: boolean }> = [];
  for (const room of slugs) {
    try {
      const round = await syncRoom(room, env as Required<ChatEnv>, cfg, fetcher);
      out.push({ room, ok: !round.linked || round.busy === true || Boolean(round.in) });
      if (round.wait !== undefined) break; // Discord asked for a pause: the next tick carries on
    } catch {
      out.push({ room, ok: false });
    }
  }
  return out;
}

interface Round {
  linked: boolean;
  busy?: boolean;
  in?: { inserted: number; updated: number; deleted: number } | null;
  out?: number;
  wait?: number;
}

export async function syncRoom(room: string, env: Required<ChatEnv>, cfg: ChatConfig, fetcher: typeof fetch): Promise<Round> {
  const db = async (name: string, action: BridgeAction, payload: string, args: Record<string, unknown>): Promise<unknown> => {
    const expires = Math.floor(Date.now() / 1000) + 120;
    const ticket = await chatTicket(env.RADIO_UPLOAD_SECRET, action, room, payload, expires);
    const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ p_room: room, ...args, p_ticket: ticket }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Stop();
    return res.json();
  };
  const bot = { authorization: `Bot ${env.DISCORD_BOT_TOKEN}`, accept: "application/json" };
  let wait: number | undefined;
  const discord = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const res = await fetcher(`${DISCORD_API}${path}`, { ...init, signal: AbortSignal.timeout(8000) });
    if (res.status === 429) {
      wait = retryAfterSeconds(await res.json().catch(() => null), res.headers.get("retry-after"));
      throw new Stop();
    }
    return res;
  };

  const begin = (await db("chat_bridge_begin", "begin", "", {})) as {
    linked?: boolean;
    busy?: boolean;
    channel_id?: string;
    webhook_id?: string | null;
    newest_id?: string | null;
  };
  if (!begin?.linked) return { linked: false };
  if (begin.busy) return { linked: true, busy: true };
  const channel = begin.channel_id ?? "";
  if (!SNOWFLAKE.test(channel)) return { linked: false };
  let webhookId = begin.webhook_id ?? null;
  const round: Round = { linked: true, busy: false, in: null, out: 0 };

  try {
    // 2. Discord to ONUS
    const page = await discord(`/channels/${channel}/messages?limit=50`, { headers: bot });
    if (page.ok) {
      const latest = ((await page.json().catch(() => [])) as DiscordMessage[]) ?? [];
      let extra: DiscordMessage[] = [];
      const newest = begin.newest_id && SNOWFLAKE.test(begin.newest_id) ? begin.newest_id : null;
      const oldestSeen = latest.reduce<string | null>((o, m) => (o === null || compareSnowflakes(m.id, o) < 0 ? m.id : o), null);
      if (newest && latest.length >= 50 && oldestSeen && compareSnowflakes(oldestSeen, newest) > 0) {
        const gap = await discord(`/channels/${channel}/messages?limit=50&after=${newest}`, { headers: bot });
        if (gap.ok) extra = ((await gap.json().catch(() => [])) as DiscordMessage[]) ?? [];
      }
      if (Array.isArray(latest)) {
        const payload = JSON.stringify(buildIngest(latest, Array.isArray(extra) ? extra : [], webhookId));
        round.in = (await db("chat_bridge_ingest", "ingest", payload, { p_payload: payload })) as Round["in"];
      }
    }

    // 3. ONUS to Discord
    const pending = (await db("chat_bridge_pending", "pending", "", {})) as {
      linked?: boolean;
      webhook?: { id: string; token: string } | null;
      messages?: PendingMessage[];
      deletes?: Array<{ id: string; discord_message_id: string }>;
    };
    const posts = pending?.messages ?? [];
    const deletes = pending?.deletes ?? [];
    if (!pending?.linked || (posts.length === 0 && deletes.length === 0)) return round;

    let hook = pending.webhook ?? null;
    if (!hook) {
      const made = await discord(`/channels/${channel}/webhooks`, {
        method: "POST",
        headers: { ...bot, "content-type": "application/json" },
        body: JSON.stringify({ name: "ONUS" }),
      });
      if (!made.ok) return round;
      const w = (await made.json().catch(() => null)) as { id?: string; token?: string } | null;
      if (!w?.id || !w.token) return round;
      await db("chat_bridge_set_webhook", "webhook", `${w.id}|${w.token}`, { p_webhook_id: w.id, p_webhook_token: w.token });
      hook = { id: w.id, token: w.token };
      webhookId = w.id;
    }

    const results: Array<{ id: string; kind: "post" | "delete"; ok: boolean; discord_message_id: string | null }> = [];
    const record = async () => {
      if (!results.length) return;
      const payload = JSON.stringify(results);
      round.out = (await db("chat_bridge_mark_relayed", "mark", payload, { p_results: payload })) as number;
      results.length = 0;
    };
    const hookPath = `/webhooks/${hook.id}/${hook.token}`;
    // Replies get a "Replying to" line that links to the answered message, which needs the server id.
    let guildId: string | null = null;
    if (posts.some((p) => p.reply?.discord_message_id)) {
      const info = await discord(`/channels/${channel}`, { headers: bot }).catch(() => null);
      const c = info && info.ok ? ((await info.json().catch(() => null)) as { guild_id?: string } | null) : null;
      guildId = c?.guild_id && SNOWFLAKE.test(c.guild_id) ? c.guild_id : null;
    }
    try {
      for (const m of posts) {
        const res = await discord(`${hookPath}?wait=true`, {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify(webhookPost(m, { guildId, channelId: channel })),
        });
        if (res.status === 404) {
          // the webhook was deleted on Discord: forget it, make a new one next round
          await db("chat_bridge_set_webhook", "webhook", "|", { p_webhook_id: null, p_webhook_token: null });
          break;
        }
        if (res.ok) {
          const sent = (await res.json().catch(() => null)) as { id?: string } | null;
          results.push({ id: m.id, kind: "post", ok: Boolean(sent?.id), discord_message_id: sent?.id ?? null });
        } else if (res.status >= 400 && res.status < 500) {
          results.push({ id: m.id, kind: "post", ok: false, discord_message_id: null });
        } else break;
      }
      for (const d of deletes) {
        if (!SNOWFLAKE.test(d.discord_message_id)) continue;
        const res = await discord(`${hookPath}/messages/${d.discord_message_id}`, { method: "DELETE" });
        if (res.ok || res.status === 404) results.push({ id: d.id, kind: "delete", ok: true, discord_message_id: null });
      }
    } finally {
      await record().catch(() => undefined);
    }
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
  }
  if (wait !== undefined) round.wait = wait;
  return round;
}
