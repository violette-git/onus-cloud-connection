/**
 * ONUS chat <-> Discord bridge: the pure parts (no network). Used by the Pages worker route
 * POST /api/chat/sync (src/chat/routes.ts) and tested by `npm run test:chat`.
 *
 * Discord rules we follow (Developer Policy): Discord data is used only to show the conversation here,
 * never for analytics, AI training, selling or sharing. The bot token only ever comes from the worker's
 * env. Every webhook post sends allowed_mentions {parse: []} so nobody on ONUS can ping @everyone, a role
 * or a person on Discord.
 */
import { isTesterCall } from "../discord/testerCall";

export const DISCORD_API = "https://discord.com/api/v10";
export const DISCORD_CDN = "https://cdn.discordapp.com";
/** Longest chat message, the same on both sides (Discord's own limit for a normal message). */
export const CHAT_MAX = 2000;
export const SNOWFLAKE = /^[0-9]{15,22}$/;
export const ROOM_SLUG = /^[a-z0-9][a-z0-9-]{1,39}$/;

/** The fields of a Discord message object this bridge reads. */
export interface DiscordUser {
  id: string;
  username?: string;
  global_name?: string | null;
  avatar?: string | null;
  bot?: boolean;
}
export interface DiscordMessage {
  id: string;
  type?: number;
  content?: string;
  timestamp?: string;
  edited_timestamp?: string | null;
  webhook_id?: string;
  author?: DiscordUser;
  mentions?: DiscordUser[];
  attachments?: Array<{ url?: string; filename?: string }>;
  sticker_items?: Array<{ name?: string }>;
  message_reference?: { message_id?: string };
  embeds?: Array<{ footer?: { text?: string } | null } | null>;
}

/** One Discord message as chat_bridge_ingest wants it. */
export interface IngestMessage {
  id: string;
  author_name: string;
  avatar_url: string | null;
  body: string;
  created_at: string | null;
  edited_at: string | null;
  reply_to_id: string | null;
}

/* ------------------------------------------------------------------ tickets */

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export type BridgeAction = "begin" | "ingest" | "pending" | "mark" | "webhook" | "remove";

/**
 * '<expires>.<HMAC-SHA256 hex>' over 'cb1|action|room|expires|payload' with the shared upload secret,
 * checked by chat_private.bridge_check in the database (migration 20261221090000_onus_chat_bridge.sql).
 */
export async function chatTicket(secret: string, action: BridgeAction, room: string, payload: string, expires: number): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const msg = `cb1|${action}|${room}|${expires}|${payload}`;
  return `${expires}.${hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)))}`;
}

/* ------------------------------------------------------------------ snowflakes */

/** Discord ids are 64-bit numbers written as text: compare by length, then as text. */
export function compareSnowflakes(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function oldestId(ids: string[]): string | null {
  let out: string | null = null;
  for (const id of ids) if (out === null || compareSnowflakes(id, out) < 0) out = id;
  return out;
}

/* ------------------------------------------------------------------ Discord to ONUS */

/** The person's Discord avatar on Discord's CDN, or Discord's default avatar for them. */
export function discordAvatarUrl(user: DiscordUser | undefined): string | null {
  if (!user || !SNOWFLAKE.test(user.id)) return null;
  if (user.avatar && /^(a_)?[0-9a-f]{32}$/.test(user.avatar)) {
    return `${DISCORD_CDN}/avatars/${user.id}/${user.avatar}.png?size=64`;
  }
  const index = Number((BigInt(user.id) >> BigInt(22)) % BigInt(6));
  return `${DISCORD_CDN}/embed/avatars/${index}.png`;
}

export function discordName(user: DiscordUser | undefined): string {
  const n = (user?.global_name || user?.username || "").trim();
  return (n || "Discord user").slice(0, 80);
}

/**
 * Discord's raw markup to plain text: <@id> and <@!id> become @name (from the message's mentions),
 * <@&id> becomes @role, <#id> becomes #channel, <:name:id> and <a:name:id> become :name:,
 * <t:123:R> becomes a date.
 */
export function cleanDiscordContent(content: string, mentions: DiscordUser[] = []): string {
  const names = new Map(mentions.map((m) => [m.id, discordName(m)]));
  return content
    .replace(/<@!?([0-9]{15,22})>/g, (_, id: string) => `@${names.get(id) ?? "someone"}`)
    .replace(/<@&[0-9]{15,22}>/g, "@role")
    .replace(/<#[0-9]{15,22}>/g, "#channel")
    .replace(/<a?:([A-Za-z0-9_~-]{1,32}):[0-9]{15,22}>/g, ":$1:")
    .replace(/<t:(-?[0-9]{1,13})(?::[tTdDfFR])?>/g, (_, s: string) => new Date(Number(s) * 1000).toUTCString());
}

/** Message types that are people talking: 0 default, 19 reply. Joins, pins and the rest are skipped. */
const TALK_TYPES = new Set([0, 19]);

/**
 * One Discord message to an ONUS row, or null when it should not be copied in: our own webhook's posts
 * (those are ONUS messages already), system messages, the bot's tester call and messages with nothing to show.
 */
export function discordToIngest(msg: DiscordMessage, ownWebhookId: string | null): IngestMessage | null {
  if (!msg || !SNOWFLAKE.test(msg.id ?? "")) return null;
  if (msg.webhook_id && ownWebhookId && msg.webhook_id === ownWebhookId) return null;
  // also when the webhook's id is not known here yet: every ONUS post is named "<name> (ONUS)"
  if (msg.webhook_id && / \(ONUS\)$/.test(msg.author?.username ?? "")) return null;
  if (!TALK_TYPES.has(msg.type ?? 0)) return null;
  // The ONUS bot's twice-a-day tester call in #general points to Discord-only channels and would pile up in the
  // General room, so it stays on Discord. Only a bot's post with the marker in its embed: people and other posts
  // are copied as before.
  if (isTesterCall(msg)) return null;
  const parts: string[] = [];
  const text = cleanDiscordContent(msg.content ?? "", msg.mentions ?? []).trim();
  if (text) parts.push(text);
  for (const a of msg.attachments ?? []) {
    if (a.url && /^https:\/\//.test(a.url)) parts.push(a.url);
  }
  for (const s of msg.sticker_items ?? []) if (s.name) parts.push(`[sticker: ${s.name}]`);
  let body = parts.join("\n").trim();
  if (!body) return null;
  if (body.length > CHAT_MAX) body = `${body.slice(0, CHAT_MAX - 1)}…`;
  const ref = msg.message_reference?.message_id;
  return {
    id: msg.id,
    author_name: discordName(msg.author),
    avatar_url: discordAvatarUrl(msg.author),
    body,
    created_at: msg.timestamp ?? null,
    edited_at: msg.edited_timestamp ?? null,
    reply_to_id: ref && SNOWFLAKE.test(ref) ? ref : null,
  };
}

/**
 * Merge the pages read from Discord into one ingest payload. `latest` is the newest page (limit 50); its
 * oldest id starts the window in which a Discord message missing from the page counts as deleted. When the
 * page was not full the whole channel is in view, so the window starts at 0.
 */
export function buildIngest(latest: DiscordMessage[], extra: DiscordMessage[], ownWebhookId: string | null, readAt: number | null = null, pageSize = 50) {
  const byId = new Map<string, DiscordMessage>();
  for (const m of [...extra, ...latest]) if (m && SNOWFLAKE.test(m.id ?? "")) byId.set(m.id, m);
  const seen = latest.filter((m) => m && SNOWFLAKE.test(m.id ?? "")).map((m) => m.id);
  const windowFrom = latest.length >= pageSize ? oldestId(seen) : "0";
  const messages = [...byId.values()]
    .sort((a, b) => compareSnowflakes(a.id, b.id))
    .map((m) => discordToIngest(m, ownWebhookId))
    .filter((m): m is IngestMessage => m !== null);
  // messages from the last 10 seconds before the read may be missing from it without being deleted
  const before = readAt === null ? {} : { window_before: new Date(readAt - 10_000).toISOString() };
  return { window_from: windowFrom, ...before, seen, messages };
}

/* ------------------------------------------------------------------ ONUS to Discord */

/** A pending ONUS message as chat_bridge_pending returns it. */
export interface PendingMessage {
  id: string;
  body: string;
  display_name: string | null;
  handle: string | null;
  avatar_url: string | null;
  /** The message this one answers, if any (its Discord id is null when it never reached Discord). */
  reply?: { discord_message_id: string | null; author_name: string | null; body: string | null } | null;
  /** When its words were last changed, if ever. Goes back to the database as it came. */
  edited_at?: string | null;
}
/** New words for a message that has a copy on Discord already. */
export interface PendingEdit extends Pick<PendingMessage, "id" | "body" | "reply"> {
  discord_message_id: string;
  edited_at: string;
}

/** Text safe to show inside Discord markdown on one line: no formatting, mentions or line breaks. */
export function discordPlain(text: string, max: number): string {
  let t = text.replace(/\s+/g, " ").trim();
  if (t.length > max) t = `${t.slice(0, max - 1).trimEnd()}…`;
  return t.replace(/([\\*_`~|>\[\]()#<@])/g, "\\$1");
}

/**
 * The small "Replying to" line shown above an ONUS reply on Discord (webhooks cannot make real Discord
 * replies). Links to the answered message when its Discord id and the server id are known.
 */
export function replyLine(reply: PendingMessage["reply"], guildId: string | null, channelId: string): string {
  if (!reply) return "";
  const name = discordPlain(reply.author_name || "someone", 40);
  const snip = reply.body ? `: ${discordPlain(reply.body, 80)}` : "";
  const id = reply.discord_message_id;
  if (id && SNOWFLAKE.test(id) && guildId && SNOWFLAKE.test(guildId) && SNOWFLAKE.test(channelId)) {
    return `-# ↪ [Replying to ${name}](<https://discord.com/channels/${guildId}/${channelId}/${id}>)${snip}\n`;
  }
  return `-# ↪ Replying to ${name}${snip}\n`;
}

/**
 * The name shown on Discord: "<ONUS name> (ONUS)". Discord refuses webhook names that contain "discord" or
 * "clyde" and some characters, so those are taken out.
 */
export function webhookUsername(displayName: string | null | undefined, handle: string | null | undefined): string {
  let n = (displayName ?? "").trim() || (handle ?? "").trim() || "ONUS member";
  n = n
    .replace(/discord/gi, "")
    .replace(/clyde/gi, "")
    .replace(/[@#:`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!n || /^(everyone|here)$/i.test(n)) n = (handle ?? "").replace(/[^A-Za-z0-9_]/g, "") || "ONUS member";
  return `${n.slice(0, 72)} (ONUS)`;
}

/** What an ONUS message says on Discord, the first time and after an edit. Never pings anyone. */
export function webhookText(
  m: Pick<PendingMessage, "body" | "reply">,
  where: { guildId: string | null; channelId: string } | null = null,
): { content: string; allowed_mentions: { parse: never[] } } {
  const line = where ? replyLine(m.reply ?? null, where.guildId, where.channelId) : "";
  return { content: (line + m.body).slice(0, CHAT_MAX), allowed_mentions: { parse: [] } };
}

/** The JSON body for one webhook post. */
export function webhookPost(
  m: PendingMessage,
  where: { guildId: string | null; channelId: string } | null = null,
): { content: string; username: string; avatar_url?: string; allowed_mentions: { parse: never[] } } {
  const body: ReturnType<typeof webhookPost> = { ...webhookText(m, where), username: webhookUsername(m.display_name, m.handle) };
  if (m.avatar_url && /^https:\/\/[^\s]{1,500}$/.test(m.avatar_url)) body.avatar_url = m.avatar_url;
  return body;
}

/** Seconds to wait from a Discord 429 answer (body retry_after, or the Retry-After header). */
export function retryAfterSeconds(body: unknown, header: string | null): number {
  const v = (body as { retry_after?: unknown } | null)?.retry_after;
  if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
  const h = header === null || header.trim() === "" ? NaN : Number(header);
  return Number.isFinite(h) && h >= 0 ? h : 5;
}

/** Is the bridge switched on? Needs the bot token, CHAT_BRIDGE=1 and the shared secret for tickets. */
export function relayOn(env: { DISCORD_BOT_TOKEN?: string; CHAT_BRIDGE?: string; RADIO_UPLOAD_SECRET?: string }): boolean {
  return Boolean(env.DISCORD_BOT_TOKEN && env.CHAT_BRIDGE === "1" && env.RADIO_UPLOAD_SECRET && env.RADIO_UPLOAD_SECRET.length >= 32);
}
