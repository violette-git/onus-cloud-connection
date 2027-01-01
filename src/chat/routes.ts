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
 *      message as "<name> (ONUS)" with allowed_mentions {parse: []}; change the copies of messages people
 *      edited; remove relayed messages people deleted;
 *      record it all with chat_bridge_mark_relayed.
 * A 429 from Discord ends the round (the next round picks up). Nothing here throws to the caller, and the
 * bot token and webhook token are never logged or returned.
 *
 * With the CHAT_LIVE binding, messages do not wait for a round: src/chat/live.ts hears Discord's messages as they
 * happen, and ?sent=1 (the chat screen, right after sending, editing or removing) passes ONUS messages on at once.
 * The rounds stay as the catch-up.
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
  webhookText,
  type BridgeAction,
  type DiscordMessage,
  type PendingEdit,
  type PendingMessage,
} from "./bridge";

export interface ChatEnv {
  DISCORD_BOT_TOKEN?: string;
  /** "1" switches the bridge on. */
  CHAT_BRIDGE?: string;
  /** Shared with the database (radio_private.settings upload_secret); signs the bridge tickets. */
  RADIO_UPLOAD_SECRET?: string;
  /** The always-on listener (chat-live Worker, src/chat/live.ts). Without it the timed rounds still run. */
  CHAT_LIVE?: LiveNamespace;
}
/** The two calls this worker makes on a Durable Object binding. */
export interface LiveNamespace {
  idFromName(name: string): unknown;
  get(id: unknown, options?: { locationHint?: string }): { fetch(url: string, init?: RequestInit): Promise<Response> };
}
export interface ChatConfig {
  supabaseUrl: string;
  supabaseKey: string;
  /** Tests only: a stand-in for Discord's address. */
  discordApi?: string;
}

export function isChatApi(pathname: string): boolean {
  return pathname === "/api/chat/sync" || pathname === "/api/chat/status" || pathname === "/api/chat/live";
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

class Stop extends Error {}

/** The database (with a signed ticket per call) and Discord, for one room. Shared by the rounds here and by src/chat/live.ts. */
export function roomCalls(room: string, env: Required<Pick<ChatEnv, "DISCORD_BOT_TOKEN" | "RADIO_UPLOAD_SECRET">>, cfg: ChatConfig, fetcher: typeof fetch) {
  const pause: { wait?: number } = {};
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
  const discord = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const res = await fetcher(`${cfg.discordApi ?? DISCORD_API}${path}`, { ...init, signal: AbortSignal.timeout(8000) });
    if (res.status === 429) {
      pause.wait = retryAfterSeconds(await res.json().catch(() => null), res.headers.get("retry-after"));
      throw new Stop();
    }
    return res;
  };
  return { db, discord, bot, pause };
}
export type RoomCalls = ReturnType<typeof roomCalls>;

/** Linked rooms people can open, with their Discord channel. Empty when the database does not answer. */
export async function openRooms(cfg: ChatConfig, fetcher: typeof fetch): Promise<Array<{ slug: string; channel: string | null }>> {
  try {
    const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/chat_rooms?enabled=is.true&select=slug,discord_channel_id&order=sort&limit=10`, {
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}`, accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    const rows = res.ok ? ((await res.json()) as Array<{ slug?: unknown; discord_channel_id?: unknown }>) : [];
    return (Array.isArray(rows) ? rows : []).flatMap((r) =>
      typeof r?.slug === "string" && ROOM_SLUG.test(r.slug) ? [{ slug: r.slug, channel: typeof r.discord_channel_id === "string" && SNOWFLAKE.test(r.discord_channel_id) ? r.discord_channel_id : null }] : [],
    );
  } catch {
    return [];
  }
}

export async function handleChat(request: Request, env: ChatEnv, cfg: ChatConfig, fetcher: typeof fetch = fetch): Promise<Response> {
  const url = new URL(request.url);
  const on = relayOn(env);
  if (url.pathname === "/api/chat/status") return json(200, { relay: on ? "on" : "off" });
  if (request.method !== "POST") return json(405, { error: "Use POST." });
  // The listener asks for this after Cloudflare restarted it: it keeps no secrets, so it needs them handed over again.
  if (url.pathname === "/api/chat/live") return json(200, { live: await startLive(env, cfg) });
  const room = url.searchParams.get("room") ?? "";
  if (!ROOM_SLUG.test(room)) return json(400, { error: "That room was not found." });
  if (!on) return json(200, { relay: "off" });
  try {
    // someone just sent, edited or removed a message here: pass it to Discord now, not at the next round
    if (url.searchParams.get("sent") === "1") {
      const sent = await callLive(env, cfg, "push", { room });
      if (sent) return json(200, { relay: "on", linked: true, sent: true });
    }
    const out = await syncRoom(room, env as BridgeEnv, cfg, fetcher);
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
  const slugs = (await openRooms(cfg, fetcher)).map((r) => r.slug);
  const out: Array<{ room: string; ok: boolean }> = [];
  for (const room of slugs) {
    try {
      const round = await syncRoom(room, env as BridgeEnv, cfg, fetcher);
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

type BridgeEnv = Required<Pick<ChatEnv, "DISCORD_BOT_TOKEN" | "RADIO_UPLOAD_SECRET">>;

export async function syncRoom(room: string, env: BridgeEnv, cfg: ChatConfig, fetcher: typeof fetch): Promise<Round> {
  const calls = roomCalls(room, env, cfg, fetcher);
  const { db, discord, bot, pause } = calls;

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
  const webhookId = begin.webhook_id ?? null;
  const round: Round = { linked: true, busy: false, in: null, out: 0 };

  try {
    // 2. Discord to ONUS
    const readAt = Date.now();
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
        const payload = JSON.stringify(buildIngest(latest, Array.isArray(extra) ? extra : [], webhookId, readAt));
        round.in = (await db("chat_bridge_ingest", "ingest", payload, { p_payload: payload })) as Round["in"];
      }
    }

    // 3. ONUS to Discord
    round.out = await sendWaiting(calls);
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
  }
  if (pause.wait !== undefined) round.wait = pause.wait;
  return round;
}

/**
 * Post every waiting ONUS message of a room to its Discord channel, oldest first, put new words on the ones people
 * edited, and take down the ones people removed. The database hands each message to one caller at a time, so rounds
 * running together never post twice.
 * Returns how many it recorded. Throws Stop when Discord asks for a pause (calls.pause.wait says how long).
 */
export async function sendWaiting(calls: RoomCalls, again = false): Promise<number> {
  const { db, discord, bot } = calls;
  const pending = (await db("chat_bridge_pending", "pending", "", {})) as {
    linked?: boolean;
    channel_id?: string;
    webhook?: { id: string; token: string } | null;
    messages?: PendingMessage[];
    /** Missing on a database without message editing. */
    edits?: PendingEdit[];
    deletes?: Array<{ id: string; discord_message_id: string }>;
  };
  const posts = pending?.messages ?? [];
  const edits = (pending?.edits ?? []).filter((e) => SNOWFLAKE.test(e.discord_message_id));
  const deletes = pending?.deletes ?? [];
  const channel = pending?.channel_id ?? "";
  if (!pending?.linked || !SNOWFLAKE.test(channel) || (posts.length === 0 && edits.length === 0 && deletes.length === 0)) return 0;

  const results: Array<{ id: string; kind: "post" | "edit" | "delete" | "release"; ok: boolean; discord_message_id?: string | null; edited_at?: string | null }> = [];
  const waiting = new Set(posts.map((p) => p.id));
  let done = 0;
  let hookGone = false;
  const record = async () => {
    // what was claimed but not tried goes back, so the next caller can send it at once
    for (const id of waiting) results.push({ id, kind: "release", ok: true, discord_message_id: null });
    waiting.clear();
    if (!results.length) return;
    const sent = results.filter((r) => r.kind !== "release").length;
    const payload = JSON.stringify(results);
    results.length = 0;
    await db("chat_bridge_mark_relayed", "mark", payload, { p_results: payload });
    done += sent;
  };
  try {
    let hook = pending.webhook ?? null;
    if (!hook) {
      const made = await discord(`/channels/${channel}/webhooks`, {
        method: "POST",
        headers: { ...bot, "content-type": "application/json" },
        body: JSON.stringify({ name: "ONUS" }),
      });
      if (!made.ok) return done;
      const w = (await made.json().catch(() => null)) as { id?: string; token?: string } | null;
      if (!w?.id || !w.token) return done;
      await db("chat_bridge_set_webhook", "webhook", `${w.id}|${w.token}`, { p_webhook_id: w.id, p_webhook_token: w.token });
      hook = { id: w.id, token: w.token };
    }
    const hookPath = `/webhooks/${hook.id}/${hook.token}`;
    // Replies get a "Replying to" line that links to the answered message, which needs the server id.
    let guildId: string | null = null;
    if ([...posts, ...edits].some((p) => p.reply?.discord_message_id)) {
      const info = await discord(`/channels/${channel}`, { headers: bot }).catch(() => null);
      const c = info && info.ok ? ((await info.json().catch(() => null)) as { guild_id?: string } | null) : null;
      guildId = c?.guild_id && SNOWFLAKE.test(c.guild_id) ? c.guild_id : null;
    }
    for (const m of posts) {
      const res = await discord(`${hookPath}?wait=true`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(webhookPost(m, { guildId, channelId: channel })),
      });
      if (res.status === 404) {
        // the webhook was deleted on Discord: forget it, then once more with a new one
        await db("chat_bridge_set_webhook", "webhook", "|", { p_webhook_id: null, p_webhook_token: null });
        hookGone = true;
        break;
      }
      if (res.ok) {
        const sent = (await res.json().catch(() => null)) as { id?: string } | null;
        results.push({ id: m.id, kind: "post", ok: Boolean(sent?.id), discord_message_id: sent?.id ?? null, edited_at: m.edited_at });
      } else if (res.status >= 400 && res.status < 500) {
        results.push({ id: m.id, kind: "post", ok: false, discord_message_id: null });
      } else break;
      waiting.delete(m.id);
    }
    for (const e of edits) {
      const res = await discord(`${hookPath}/messages/${e.discord_message_id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(webhookText(e, { guildId, channelId: channel })),
      });
      // gone or refused counts as done, or it would be tried forever; trouble on Discord's side waits for the next round
      if (res.status < 500) results.push({ id: e.id, kind: "edit", ok: true, edited_at: e.edited_at });
    }
    for (const d of deletes) {
      if (!SNOWFLAKE.test(d.discord_message_id)) continue;
      const res = await discord(`${hookPath}/messages/${d.discord_message_id}`, { method: "DELETE" });
      if (res.ok || res.status === 404) results.push({ id: d.id, kind: "delete", ok: true, discord_message_id: null });
    }
  } finally {
    await record().catch(() => undefined);
  }
  if (hookGone && !again) return done + (await sendWaiting(calls, true));
  return done;
}

/* ------------------------------------------------------------------ the always-on listener */

export interface LiveConfig {
  token: string;
  secret: string;
  supabaseUrl: string;
  supabaseKey: string;
}

/** One call to the listener, which gets its settings with every call and keeps them in memory only. Null when it is off or fails. */
export async function callLive(env: ChatEnv, cfg: ChatConfig, what: "start" | "push", extra: Record<string, unknown> = {}): Promise<Record<string, unknown> | null> {
  if (!env.CHAT_LIVE || !relayOn(env)) return null;
  const config: LiveConfig = { token: env.DISCORD_BOT_TOKEN!, secret: env.RADIO_UPLOAD_SECRET!, supabaseUrl: cfg.supabaseUrl, supabaseKey: cfg.supabaseKey };
  try {
    const stub = env.CHAT_LIVE.get(env.CHAT_LIVE.idFromName("onus"), { locationHint: "enam" });
    const res = await stub.fetch(`https://chat-live/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ config, ...extra }), signal: AbortSignal.timeout(8000) });
    return res.ok ? ((await res.json()) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Make sure the listener is running. Says "on", "starting", "refused", "no answer" or "off" (not set up here), never anything secret. */
export async function startLive(env: ChatEnv, cfg: ChatConfig): Promise<string> {
  if (!env.CHAT_LIVE || !relayOn(env)) return "off";
  const s = await callLive(env, cfg, "start");
  return typeof s?.state === "string" ? s.state : "no answer";
}
