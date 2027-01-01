/**
 * ONUS live Discord: the Pages worker routes (the pure message builders are in ./panels).
 *
 *   POST /api/discord/tick              refresh the live panels, sync the chat rooms and, when it is due and switched on,
 *                                       post the tester call in #general (header x-onus-tick = DISCORD_TICK_SECRET)
 *   POST /api/discord/interactions      Discord's interactions endpoint: PING, /onus commands, role buttons
 *   POST /api/admin/discord/setup       owner only: build the live parts of the server (idempotent)
 *   GET  /api/admin/discord/status      owner only: what is configured
 *
 * Every route answers 503 {discord:"off"} when DISCORD_BOT_TOKEN is missing. The bot token is only ever
 * read from env and never logged or returned. Every bot message sends allowed_mentions {parse: []}.
 * The setup never deletes or renames anything: it only adds what is missing.
 */
import { startLive, syncAllRooms, type ChatEnv } from "../chat/routes";
import { route as botRoute, verifyDiscord, type BotMessage } from "../../discord-bot/src/index.js";
import { COMMANDS, type Command, type CommandOption } from "../../discord-bot/src/commands.js";
import {
  GUILD_ID,
  INVITE_URL,
  PANEL_CHANNEL,
  SITE,
  SNOWFLAKE,
  ACTIVITY_BUTTON_ID,
  buildNowPlaying,
  buildRolePicker,
  buildTrending,
  findPanel,
  norm,
  panelHash,
  parseRoleButton,
  pickOnAir,
  readMarker,
  readPins,
  sameSecret,
  type NowChannel,
  type PanelKind,
  type PanelMessage,
  type TrendingRow,
} from "./panels";
import { ASK_CHANNEL, LOUNGE_CHANNEL, REQUEST_CHANNEL, TESTER_ROLE, buildAskPanel, buildLoungePanel, parseTester, testerInteraction, type TesterInteraction } from "./testers";
import { TESTER_CALL_CHANNEL, TESTER_CALL_FLAG, TESTER_CALL_TIMES, buildTesterCall, callTime, chicagoSlot, isTesterCall, nextSlot, readCallKey, slotAt } from "./testerCall";

export const DISCORD_API = "https://discord.com/api/v10";
export const INTERACTIONS_URL = `${SITE}/api/discord/interactions`;
/** At most one tick per this many ms (the cron runs every 5 minutes). */
export const TICK_GAP_MS = 60_000;

export interface DiscordEnv extends ChatEnv {
  DISCORD_BOT_TOKEN?: string;
  /** Shared with the discord-tick cron Worker. Without it /api/discord/tick answers 404. */
  DISCORD_TICK_SECRET?: string;
  /** Optional: the app's public key (hex). Without it the worker asks Discord once and keeps it. */
  DISCORD_PUBLIC_KEY?: string;
  /** Optional: another server id (tests, a staging server). Default: the ONUS server. */
  DISCORD_GUILD_ID?: string;
  /**
   * "1" switches on the ONUS Radio player inside Discord (the Activity, activity/): the "Open player
   * in Discord" button on the #now-playing panel and its LAUNCH_ACTIVITY answer. Anything else: off.
   */
  DISCORD_ACTIVITY?: string;
}

/** Is the Discord player (the Activity) switched on? */
export const activityOn = (env: Pick<DiscordEnv, "DISCORD_ACTIVITY">): boolean => env.DISCORD_ACTIVITY === "1";
export const ACTIVITY_OFF_TEXT = "The player is not switched on yet.";
export interface DiscordConfig {
  supabaseUrl: string;
  supabaseKey: string;
}
export interface DiscordCtx {
  waitUntil(p: Promise<unknown>): void;
  /** Tests only: the clock the tester call goes by. */
  now?: () => number;
}

export function isDiscordApi(pathname: string): boolean {
  return (
    pathname === "/api/discord/tick" ||
    pathname === "/api/discord/interactions" ||
    pathname === "/api/admin/discord/setup" ||
    pathname === "/api/admin/discord/status" ||
    pathname === "/api/admin/discord/tester-call"
  );
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const NO_PINGS = { parse: [] as never[] };
/**
 * Discord's SUPPRESS_NOTIFICATIONS message flag: the post shows up but sends no push or desktop alert. For the bot's
 * own standing posts (panels, the tester call). Only valid when a message is made, never on an edit.
 */
export const SILENT = 1 << 12;

/* ------------------------------------------------------------------ module state (one isolate) */

const state = {
  lastTick: 0,
  lastTickAt: null as string | null,
  botId: null as string | null,
  app: null as { id: string; verify_key: string } | null,
  roles: null as { at: number; guild: string; byName: Map<string, string> } | null,
  lastCallAt: null as string | null,
  lastCallKey: null as string | null,
};
/** Tests only: forget everything kept between requests. */
export function resetDiscordState(): void {
  state.lastTick = 0;
  state.lastTickAt = null;
  state.botId = null;
  state.app = null;
  state.roles = null;
  state.lastCallAt = null;
  state.lastCallKey = null;
}

/* ------------------------------------------------------------------ Discord calls */

class RateLimited extends Error {
  constructor(public wait: number) {
    super("rate limited");
  }
}
interface Answer {
  ok: boolean;
  status: number;
  data: unknown;
}
type Api = (method: string, path: string, body?: unknown) => Promise<Answer>;

function discordApi(token: string, fetcher: typeof fetch): Api {
  return async (method, path, body) => {
    const headers: Record<string, string> = { authorization: `Bot ${token}`, accept: "application/json", "x-audit-log-reason": "ONUS live panels" };
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetcher(`${DISCORD_API}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    let data: unknown = null;
    if (res.status !== 204) data = await res.json().catch(() => null);
    if (res.status === 429) {
      const v = (data as { retry_after?: unknown } | null)?.retry_after;
      throw new RateLimited(typeof v === "number" && v >= 0 ? v : 5);
    }
    return { ok: res.ok, status: res.status, data };
  };
}

async function appInfo(api: Api): Promise<{ id: string; verify_key: string; interactions_endpoint_url?: string | null; bot?: { id?: string } }> {
  const r = await api("GET", "/applications/@me");
  const d = r.data as { id?: string; verify_key?: string; interactions_endpoint_url?: string | null; bot?: { id?: string } } | null;
  if (!r.ok || !d?.id || !SNOWFLAKE.test(d.id)) throw new Error(`Discord did not say which app this is (${r.status}).`);
  state.app = { id: d.id, verify_key: typeof d.verify_key === "string" ? d.verify_key : "" };
  if (d.bot?.id && SNOWFLAKE.test(d.bot.id)) state.botId = d.bot.id;
  return { ...d, id: d.id, verify_key: state.app.verify_key };
}
async function cachedApp(api: Api) {
  return state.app ?? (await appInfo(api));
}
async function botUserId(api: Api): Promise<string> {
  if (state.botId) return state.botId;
  const r = await api("GET", "/users/@me");
  const id = (r.data as { id?: string } | null)?.id;
  if (!r.ok || !id || !SNOWFLAKE.test(id)) throw new Error(`Discord did not say who the bot is (${r.status}).`);
  state.botId = id;
  return id;
}

interface Channel {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
  permission_overwrites?: Array<{ id: string; type: number; allow: string; deny: string }>;
}
async function guildChannels(api: Api, guild: string): Promise<Channel[]> {
  const r = await api("GET", `/guilds/${guild}/channels`);
  if (!r.ok || !Array.isArray(r.data)) throw new Error(`Discord did not list the server's channels (${r.status}).`);
  return (r.data as Channel[]).filter((c) => c && SNOWFLAKE.test(c.id ?? ""));
}
const TEXT_TYPES = [0, 5];
const findText = (chs: Channel[], name: string) => chs.find((c) => TEXT_TYPES.includes(c.type) && norm(c.name) === norm(name)) ?? null;

/* ------------------------------------------------------------------ ONUS data */

async function sb(cfg: DiscordConfig, fetcher: typeof fetch, path: string, body?: unknown, timeoutMs = 6000): Promise<unknown> {
  const res = await fetcher(`${cfg.supabaseUrl}/rest/v1/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${cfg.supabaseKey}`, accept: "application/json", "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`ONUS answered ${res.status}`);
  return res.json();
}

/** The longest the songs on air may take to read, all channels together (ms). */
const NOW_BUDGET_MS = 12_000;
/** Every enabled radio channel (radio_lineup) with its song now (radio_channel_now). */
export async function loadNowPlaying(cfg: DiscordConfig, fetcher: typeof fetch): Promise<NowChannel[]> {
  let channels: Array<{ id: string; name: string }> = [{ id: "onus", name: "ONUS Radio" }];
  try {
    const lineup = (await sb(cfg, fetcher, "rpc/radio_lineup", {})) as { channels?: Array<{ id?: unknown; name?: unknown }> } | null;
    const list = (lineup?.channels ?? []).filter((c) => c && typeof c.id === "string").map((c) => ({ id: c.id as string, name: typeof c.name === "string" ? c.name : (c.id as string) }));
    if (list.length) channels = list.slice(0, 9);
  } catch {
    /* one station */
  }
  // One at a time: each answer may plan that channel's next songs, and the planning is done one channel after another.
  // Asked all together, the last ones in line ran out of time. A tick has 25 seconds in all, so this takes at most 12.
  const until = Date.now() + NOW_BUDGET_MS;
  const out: NowChannel[] = [];
  for (const c of channels) {
    const left = until - Date.now();
    const now = (left > 250 ? await sb(cfg, fetcher, "rpc/radio_channel_now", { p_channel: c.id }, Math.min(left, 4000)).catch(() => null) : null) as { block?: { name?: unknown } | null } | null;
    out.push({ id: c.id, name: c.name, block: typeof now?.block?.name === "string" ? now.block.name : null, song: now ? pickOnAir(now) : null });
  }
  return out;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** This week's Top 10: hot_songs (p_days 7), or the older trending_songs when hot_songs is missing or fails. */
export async function loadTrending(cfg: DiscordConfig, fetcher: typeof fetch): Promise<TrendingRow[]> {
  let rows: unknown = null;
  try {
    rows = await sb(cfg, fetcher, "rpc/hot_songs", { p_limit: 10, p_days: 7 });
  } catch {
    rows = await sb(cfg, fetcher, "rpc/trending_songs", { p_days: 7, p_limit: 10 }).catch(() => []);
  }
  const ids: string[] = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const id = (r as { song_id?: unknown })?.song_id;
    if (typeof id === "string" && UUID.test(id) && !ids.includes(id)) ids.push(id);
  }
  if (!ids.length) return [];
  const songs = (await sb(cfg, fetcher, `songs?id=in.(${ids.slice(0, 10).join(",")})&select=id,title,owner:profiles!songs_owner_id_fkey(handle)`)) as Array<{
    id: string;
    title?: string;
    owner?: { handle?: string | null } | null;
  }>;
  const byId = new Map((Array.isArray(songs) ? songs : []).map((s) => [s.id, s]));
  return ids.flatMap((id) => {
    const s = byId.get(id);
    return s ? [{ song_id: id, title: s.title ?? "A song", handle: s.owner?.handle ?? null }] : [];
  });
}

/* ------------------------------------------------------------------ panel upkeep */

export interface PanelResult {
  panel: PanelKind;
  channel: string;
  action: "posted" | "edited" | "unchanged" | "failed";
  message_id?: string;
  pinned?: boolean;
  detail?: string;
}

/**
 * Keep one bot message for a panel in a channel: find it (recent messages, then pins) by its footer marker,
 * edit it when its hash differs, leave it when it is the same, or post it and pin it when there is none.
 */
export async function upsertPanel(api: Api, channelId: string, botId: string, kind: PanelKind, msg: PanelMessage): Promise<PanelResult> {
  const base = { panel: kind, channel: channelId };
  const recent = await api("GET", `/channels/${channelId}/messages?limit=50`);
  if (!recent.ok) return { ...base, action: "failed", detail: `Discord did not show the channel's messages (${recent.status}).` };
  const lists: unknown[][] = [Array.isArray(recent.data) ? recent.data : []];
  let found = findPanel(lists, botId, kind);
  if (!found) {
    const pins = await api("GET", `/channels/${channelId}/pins`);
    // Without the pins we can't be sure there is no panel, so post nothing this time: a missing look costs one
    // round, a wrong post is one more message in the channel for everyone.
    if (!pins.ok) return { ...base, action: "failed", detail: `Discord did not show the channel's pins (${pins.status}).` };
    lists.push(readPins(pins.data));
    found = findPanel(lists, botId, kind, msg);
  }
  if (found) {
    if (readMarker(found)?.v && readMarker(found)?.v === panelHash(msg)) return { ...base, action: "unchanged", message_id: found.id };
    const ed = await api("PATCH", `/channels/${channelId}/messages/${found.id}`, msg);
    return ed.ok ? { ...base, action: "edited", message_id: found.id } : { ...base, action: "failed", message_id: found.id, detail: `Discord refused the edit (${ed.status}).` };
  }
  const made = await api("POST", `/channels/${channelId}/messages`, { ...msg, flags: SILENT });
  const id = (made.data as { id?: string } | null)?.id;
  if (!made.ok || !id || !SNOWFLAKE.test(id)) return { ...base, action: "failed", detail: `Discord refused the post (${made.status}).` };
  const pin = await api("PUT", `/channels/${channelId}/pins/${id}`);
  return { ...base, action: "posted", message_id: id, pinned: pin.ok };
}

async function buildPanel(kind: PanelKind, cfg: DiscordConfig, fetcher: typeof fetch, activity: boolean): Promise<PanelMessage> {
  if (kind === "now-playing") return buildNowPlaying(await loadNowPlaying(cfg, fetcher), SITE, { activity });
  if (kind === "trending") return buildTrending(await loadTrending(cfg, fetcher));
  if (kind === "app-testers") return buildAskPanel();
  if (kind === "tester-lounge") return buildLoungePanel();
  return buildRolePicker();
}

async function refresh(api: Api, chs: Channel[], botId: string, kinds: PanelKind[], cfg: DiscordConfig, fetcher: typeof fetch, activity: boolean): Promise<PanelResult[]> {
  const out: PanelResult[] = [];
  for (const kind of kinds) {
    const name = PANEL_CHANNEL[kind];
    const ch = findText(chs, name);
    if (!ch) {
      out.push({ panel: kind, channel: name, action: "failed", detail: `#${name} was not found. Press Set up on /admin/discord.` });
      continue;
    }
    try {
      out.push(await upsertPanel(api, ch.id, botId, kind, await buildPanel(kind, cfg, fetcher, activity)));
    } catch (e) {
      if (e instanceof RateLimited) throw e;
      out.push({ panel: kind, channel: ch.id, action: "failed", detail: "ONUS or Discord did not answer just now." });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ the router */

export async function handleDiscord(request: Request, env: DiscordEnv, ctx: DiscordCtx, cfg: DiscordConfig, fetcher: typeof fetch = (i, init) => fetch(i, init)): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (!env.DISCORD_BOT_TOKEN) return json(503, { discord: "off" });
  const api = discordApi(env.DISCORD_BOT_TOKEN, fetcher);
  const guild = env.DISCORD_GUILD_ID && SNOWFLAKE.test(env.DISCORD_GUILD_ID) ? env.DISCORD_GUILD_ID : GUILD_ID;
  try {
    if (path === "/api/discord/interactions") {
      if (request.method !== "POST") return json(405, { error: "Use POST." });
      return await interactions(request, env, ctx, cfg, api, guild, fetcher);
    }
    if (path === "/api/discord/tick") {
      if (request.method !== "POST") return json(405, { error: "Use POST." });
      if (!env.DISCORD_TICK_SECRET) return json(404, { error: "Not found." });
      if (!sameSecret(request.headers.get("x-onus-tick") ?? "", env.DISCORD_TICK_SECRET)) return json(401, { error: "Wrong tick secret." });
      return await tick(api, guild, env, ctx, cfg, fetcher);
    }
    if (path === "/api/admin/discord/setup" || path === "/api/admin/discord/status") {
      const setup = path.endsWith("/setup");
      if (request.method !== (setup ? "POST" : "GET")) return json(405, { error: setup ? "Use POST." : "Use GET." });
      const who = await requireOwner(request, cfg, fetcher);
      if (who instanceof Response) return who;
      return setup ? await runSetup(api, guild, cfg, fetcher, activityOn(env)) : await status(api, guild, env, cfg, fetcher, ctx.now?.() ?? Date.now());
    }
    if (path === "/api/admin/discord/tester-call") {
      // Owner only: post the newest slot's call now (once per slot), e.g. when today's noon post was missed.
      if (request.method !== "POST") return json(405, { error: "Use POST." });
      const who = await requireOwner(request, cfg, fetcher);
      if (who instanceof Response) return who;
      const botId = await botUserId(api);
      const result = await runTesterCall(api, await guildChannels(api, guild), botId, cfg, fetcher, ctx.now?.() ?? Date.now(), true);
      return json(result.action === "failed" ? 502 : 200, { tester_call: result });
    }
    return json(404, { error: "Not found." });
  } catch (e) {
    if (e instanceof RateLimited) return json(429, { error: "Discord asked ONUS to slow down. Try again in a minute.", retry_after: e.wait });
    throw e;
  }
}

async function tick(api: Api, guild: string, env: DiscordEnv, ctx: DiscordCtx, cfg: DiscordConfig, fetcher: typeof fetch): Promise<Response> {
  const now = Date.now();
  if (now - state.lastTick < TICK_GAP_MS) return json(200, { ok: true, skipped: "ran less than a minute ago", last: state.lastTickAt });
  state.lastTick = now;
  state.lastTickAt = new Date(now).toISOString();
  // The chat rooms keep syncing while nobody has one open, also when a panel fails.
  const live = startLive(env, cfg);
  const rooms = syncAllRooms(env, cfg, fetcher);
  ctx.waitUntil(Promise.all([live, rooms]));
  const botId = await botUserId(api);
  const chs = await guildChannels(api, guild);
  const panels = await refresh(api, chs, botId, ["now-playing", "trending"], cfg, fetcher, activityOn(env));
  // never lets the panels or the chat sync down: every failure is caught and reported
  const testerCall = await runTesterCall(api, chs, botId, cfg, fetcher, ctx.now?.() ?? now);
  return json(200, { ok: panels.every((p) => p.action !== "failed"), at: state.lastTickAt, panels, tester_call: testerCall, chat: await rooms, live: await live });
}

/* ------------------------------------------------------------------ tester call in #general */

export interface TesterCallResult {
  action: "not-due" | "off" | "already-posted" | "posted" | "edited" | "failed";
  slot?: string;
  message_id?: string;
  deleted?: number;
  detail?: string;
}

/** Is the tester call switched on? Only a feature_flags row that reads enabled true counts; anything else is off. */
export async function testerCallOn(cfg: DiscordConfig, fetcher: typeof fetch): Promise<boolean> {
  try {
    const rows = await sb(cfg, fetcher, `feature_flags?key=eq.${TESTER_CALL_FLAG}&select=enabled`);
    return Array.isArray(rows) && rows.length === 1 && (rows[0] as { enabled?: unknown } | null)?.enabled === true;
  } catch {
    return false;
  }
}

interface CallMsg {
  id: string;
  webhook_id?: string | null;
  author?: { id?: string; bot?: boolean };
  content?: string;
  timestamp?: string;
  edited_timestamp?: string | null;
  type?: number;
}
/** The bot's own tester calls among a channel's messages (never a person's or another bot's message). */
function ownCalls(list: unknown, botId: string): Array<CallMsg & { key: string }> {
  const out: Array<CallMsg & { key: string }> = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const m = raw as CallMsg;
    if (!m || !SNOWFLAKE.test(m.id ?? "") || !isTesterCall(m, botId)) continue;
    const key = readCallKey(m);
    if (key) out.push({ ...m, key });
  }
  return out;
}

/** The newest message somebody wrote (0 a message, 19 a reply), skipping joins, pins and other system lines. */
function newestTalk(list: unknown): string | null {
  const m = (Array.isArray(list) ? (list as CallMsg[]) : []).find((x) => x && [0, 19].includes(x.type ?? 0));
  return m?.id ?? null;
}

/**
 * When a slot is due and the switch is on, show that slot's call in #general without bothering anyone:
 * - nobody has written since the last call: change that post's words in place (no alert, nothing unread);
 * - otherwise post a new one as a silent message, once for that slot (Discord's nonce refuses a second copy from two
 *   ticks running together), then take down the bot's own older calls so only the newest shows.
 */
export async function runTesterCall(api: Api, chs: Channel[], botId: string, cfg: DiscordConfig, fetcher: typeof fetch, nowMs: number, now = false): Promise<TesterCallResult> {
  // now: the owner's "post it now" button, for the newest slot that has started, even after its window
  const slot = now ? slotAt(nowMs, TESTER_CALL_TIMES) : chicagoSlot(nowMs, TESTER_CALL_TIMES);
  if (!slot) return { action: "not-due" };
  try {
    if (!(await testerCallOn(cfg, fetcher))) return { action: "off", slot: slot.key };
    // this worker already posted it: no need to ask Discord again for the rest of the slot
    if (state.lastCallKey === slot.key) return { action: "already-posted", slot: slot.key };
    const general = findText(chs, TESTER_CALL_CHANNEL);
    if (!general) return { action: "failed", slot: slot.key, detail: `#${TESTER_CALL_CHANNEL} was not found.` };
    const recent = await api("GET", `/channels/${general.id}/messages?limit=50`);
    if (!recent.ok) return { action: "failed", slot: slot.key, detail: `Discord did not show #${TESTER_CALL_CHANNEL} (${recent.status}).` };
    const mine = ownCalls(recent.data, botId);
    const older = mine.filter((m) => m.key < slot.key);
    let result: TesterCallResult;
    const have = mine.find((m) => m.key === slot.key);
    if (have) {
      result = { action: "already-posted", slot: slot.key, message_id: have.id };
    } else {
      const ask = findText(chs, ASK_CHANNEL);
      const msg = buildTesterCall(slot.key, ask?.id ?? null);
      const last = older.find((m) => m.id === newestTalk(recent.data));
      const ed = last ? await api("PATCH", `/channels/${general.id}/messages/${last.id}`, msg) : null;
      if (last && ed?.ok) {
        older.splice(older.indexOf(last), 1);
        state.lastCallAt = new Date(nowMs).toISOString();
        state.lastCallKey = slot.key;
        result = { action: "edited", slot: slot.key, message_id: last.id, detail: "Updated the post in #general, with no alert." };
      } else {
        const made = await api("POST", `/channels/${general.id}/messages`, { ...msg, flags: SILENT, nonce: slot.key, enforce_nonce: true });
        const id = (made.data as { id?: string } | null)?.id;
        if (!made.ok || !id || !SNOWFLAKE.test(id)) return { action: "failed", slot: slot.key, detail: `Discord refused the post (${made.status}).` };
        state.lastCallAt = new Date(nowMs).toISOString();
        state.lastCallKey = slot.key;
        result = { action: "posted", slot: slot.key, message_id: id };
      }
    }
    let deleted = 0;
    for (const m of older) {
      const del = await api("DELETE", `/channels/${general.id}/messages/${m.id}`);
      if (del.ok || del.status === 404) deleted++;
    }
    return { ...result, deleted };
  } catch (e) {
    return { action: "failed", slot: slot.key, detail: e instanceof RateLimited ? "Discord asked ONUS to slow down." : "ONUS or Discord did not answer just now." };
  }
}

/** For /admin/discord: on or off, the next post time and the newest call in #general. */
async function testerCallStatus(api: Api, guild: string, cfg: DiscordConfig, fetcher: typeof fetch, nowMs: number) {
  const out: { on: boolean; times: string[]; next_at: string | null; last_at: string | null } = {
    on: await testerCallOn(cfg, fetcher),
    times: [...TESTER_CALL_TIMES],
    next_at: null,
    last_at: state.lastCallAt,
  };
  const next = nextSlot(nowMs, TESTER_CALL_TIMES);
  out.next_at = next ? new Date(next.startMs).toISOString() : null;
  try {
    const botId = await botUserId(api);
    const general = findText(await guildChannels(api, guild), TESTER_CALL_CHANNEL);
    if (general) {
      const r = await api("GET", `/channels/${general.id}/messages?limit=50`);
      const newest = r.ok ? ownCalls(r.data, botId).sort((a, b) => (a.key < b.key ? 1 : -1))[0] : undefined;
      const at = callTime(newest);
      if (at !== null) out.last_at = new Date(at).toISOString();
    }
  } catch (e) {
    if (e instanceof RateLimited) throw e;
  }
  return out;
}

/* ------------------------------------------------------------------ interactions */

const ephemeral = (content: string) => json(200, { type: 4, data: { content, flags: 64, allowed_mentions: NO_PINGS } });

interface Interaction {
  type?: number;
  application_id?: string;
  token?: string;
  guild_id?: string;
  data?: { name?: string; custom_id?: string; options?: unknown[] };
  member?: { user?: { id?: string }; roles?: string[] };
}

async function interactions(request: Request, env: DiscordEnv, ctx: DiscordCtx, cfg: DiscordConfig, api: Api, guild: string, fetcher: typeof fetch): Promise<Response> {
  const body = await request.text();
  const sig = request.headers.get("x-signature-ed25519") ?? "";
  const ts = request.headers.get("x-signature-timestamp") ?? "";
  if (!sig || !ts) return new Response("Bad request signature.", { status: 401 });
  let key = env.DISCORD_PUBLIC_KEY ?? "";
  if (!key) {
    try {
      key = (await cachedApp(api)).verify_key;
    } catch {
      key = "";
    }
  }
  if (!(await verifyDiscord(key, sig, ts, body))) return new Response("Bad request signature.", { status: 401 });
  let it: Interaction;
  try {
    it = JSON.parse(body) as Interaction;
  } catch {
    return new Response("Bad request.", { status: 400 });
  }
  if (it.type === 1) return json(200, { type: 1 });
  // "Open player in Discord" on #now-playing: Discord opens the ONUS Radio Activity for whoever pressed it.
  if (it.type === 3 && it.data?.custom_id === ACTIVITY_BUTTON_ID) return activityOn(env) ? json(200, { type: 12 }) : ephemeral(ACTIVITY_OFF_TEXT);
  if (it.type === 2) {
    const r = botRoute(it, { SUPABASE_URL: cfg.supabaseUrl, SUPABASE_PUBLISHABLE_KEY: cfg.supabaseKey, ONUS_SITE: SITE });
    if (r.now) return json(200, { type: 4, data: r.now });
    if (r.later) {
      ctx.waitUntil(followUp(it, r.later, fetcher));
      return json(200, { type: 5 });
    }
    return ephemeral("I do not know that command.");
  }
  if ((it.type === 3 || it.type === 5) && parseTester(it.data?.custom_id)) {
    return json(
      200,
      await testerInteraction(it as TesterInteraction, {
        api,
        guild,
        fetcher,
        waitUntil: (p) => ctx.waitUntil(p),
        roleId: (name) => roleIdByName(api, guild, name),
        botId: () => botUserId(api),
        edit: (msg) => editOriginal(it, msg, fetcher),
      }),
    );
  }
  if (it.type === 3) return roleButton(it, api, guild);
  return ephemeral("This bot only answers /onus and its own buttons.");
}

async function followUp(it: Interaction, build: () => Promise<BotMessage>, fetcher: typeof fetch): Promise<void> {
  let msg: BotMessage;
  try {
    msg = await build();
  } catch {
    msg = { content: "ONUS did not answer just now. Try again in a minute.", embeds: [], allowed_mentions: NO_PINGS };
  }
  await editOriginal(it, { ...msg, allowed_mentions: NO_PINGS }, fetcher);
}

/** Fill in the answer Discord shows as "thinking", or change the message whose button was pressed. */
async function editOriginal(it: Interaction, msg: unknown, fetcher: typeof fetch): Promise<void> {
  if (!it.application_id || !SNOWFLAKE.test(it.application_id) || !it.token || !/^[A-Za-z0-9._-]{1,500}$/.test(it.token)) return;
  await fetcher(`${DISCORD_API}/webhooks/${it.application_id}/${it.token}/messages/@original`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(msg),
    signal: AbortSignal.timeout(8000),
  }).catch(() => undefined);
}

const ROLE_TTL_MS = 10 * 60_000;
async function roleIdByName(api: Api, guild: string, name: string): Promise<string | null> {
  const fresh = state.roles && state.roles.guild === guild && Date.now() - state.roles.at < ROLE_TTL_MS;
  if (!fresh) {
    const r = await api("GET", `/guilds/${guild}/roles`);
    if (!r.ok || !Array.isArray(r.data)) return null;
    const byName = new Map<string, string>();
    for (const x of r.data as Array<{ id?: string; name?: string; managed?: boolean }>) {
      if (x?.id && SNOWFLAKE.test(x.id) && typeof x.name === "string" && !x.managed && !byName.has(x.name)) byName.set(x.name, x.id);
    }
    state.roles = { at: Date.now(), guild, byName };
  }
  return state.roles?.byName.get(name) ?? null;
}

async function roleButton(it: Interaction, api: Api, guild: string): Promise<Response> {
  const name = parseRoleButton(it.data?.custom_id);
  if (!name) return ephemeral("That button does not give a role.");
  if (it.guild_id !== guild) return ephemeral("Role buttons only work in the ONUS server.");
  const user = it.member?.user?.id ?? "";
  if (!SNOWFLAKE.test(user)) return ephemeral("Role buttons only work in the ONUS server.");
  try {
    const roleId = await roleIdByName(api, guild, name);
    if (!roleId) return ephemeral(`The ${name} role is not set up yet. A mod can fix that.`);
    const has = (it.member?.roles ?? []).includes(roleId);
    const r = await api(has ? "DELETE" : "PUT", `/guilds/${guild}/members/${user}/roles/${roleId}`);
    if (!r.ok) return ephemeral("ONUS could not change your roles just now. Try again in a minute.");
    return ephemeral(`${has ? "Removed" : "Added"} ${name}`);
  } catch {
    return ephemeral("ONUS could not change your roles just now. Try again in a minute.");
  }
}

/* ------------------------------------------------------------------ owner checks */

/** The caller's ONUS sign-in, and radio_is_admin() asked as them (the same check as chat_room_link). */
async function requireOwner(request: Request, cfg: DiscordConfig, fetcher: typeof fetch): Promise<true | Response> {
  const m = (request.headers.get("authorization") ?? "").match(/^Bearer ([A-Za-z0-9._-]{20,4096})$/);
  if (!m) return json(401, { error: "Sign in as an ONUS admin." });
  const token = m[1];
  try {
    const u = await fetcher(`${cfg.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${token}`, accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (u.status === 401 || u.status === 403) return json(401, { error: "Your sign-in has expired. Sign in again." });
    if (!u.ok) return json(502, { error: "ONUS could not check your sign-in just now." });
    const id = ((await u.json()) as { id?: string })?.id;
    if (!id || !UUID.test(id)) return json(401, { error: "Sign in as an ONUS admin." });
    const a = await fetcher(`${cfg.supabaseUrl}/rest/v1/rpc/radio_is_admin`, {
      method: "POST",
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${token}`, accept: "application/json", "content-type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(5000),
    });
    if (!a.ok || (await a.json().catch(() => false)) !== true) return json(403, { error: "Only the ONUS owner can do this." });
    return true;
  } catch {
    return json(502, { error: "ONUS could not check your sign-in just now." });
  }
}

/* ------------------------------------------------------------------ status */

async function status(api: Api, guild: string, env: DiscordEnv, cfg: DiscordConfig, fetcher: typeof fetch, nowMs: number): Promise<Response> {
  const out: Record<string, unknown> = {
    discord: "on",
    token: true,
    tick_secret: Boolean(env.DISCORD_TICK_SECRET),
    activity: activityOn(env),
    public_key: env.DISCORD_PUBLIC_KEY ? "set" : "asked from Discord",
    guild_id: guild,
    invite: INVITE_URL,
    server_url: `https://discord.com/channels/${guild}`,
    interactions_url: null,
    interactions_ok: false,
    widget: null,
    last_tick: state.lastTickAt,
  };
  try {
    const app = await appInfo(api);
    out.interactions_url = app.interactions_endpoint_url ?? null;
    out.interactions_ok = app.interactions_endpoint_url === INTERACTIONS_URL;
  } catch (e) {
    if (e instanceof RateLimited) throw e;
    out.token = "refused";
  }
  try {
    const w = await fetcher(`${DISCORD_API}/guilds/${guild}/widget.json`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    const d = w.ok ? ((await w.json().catch(() => null)) as { presence_count?: number } | null) : null;
    out.widget = w.ok ? { enabled: true, online: typeof d?.presence_count === "number" ? d.presence_count : null } : { enabled: false, online: null };
  } catch {
    out.widget = null;
  }
  out.tester_call = await testerCallStatus(api, guild, cfg, fetcher, nowMs);
  return json(200, out);
}

/* ------------------------------------------------------------------ setup */

export interface Step {
  step: string;
  status: "ok" | "skipped" | "failed";
  detail?: string;
}

const B = (n: number) => 1n << BigInt(n);
const PERM = { VIEW: B(10), SEND: B(11), EMBED: B(14), HISTORY: B(16), REACT: B(6), PUBLIC_THREADS: B(35), PRIVATE_THREADS: B(36), SEND_IN_THREADS: B(38) };
const NO_POSTING = PERM.SEND | PERM.PUBLIC_THREADS | PERM.PRIVATE_THREADS | PERM.SEND_IN_THREADS;
const BOT_ALLOW = PERM.VIEW | PERM.SEND | PERM.EMBED | PERM.HISTORY;

/** Read-only for @everyone (see and read history, no posting), and the bot may post. */
export function readOnlyOverwrites(guild: string, botId: string) {
  return [
    { id: guild, type: 0, allow: String(PERM.VIEW | PERM.HISTORY | PERM.REACT), deny: String(NO_POSTING) },
    { id: botId, type: 1, allow: String(BOT_ALLOW), deny: "0" },
  ];
}

/** Hidden from everyone but the bot, server admins and, when given, one role that may read and post. */
export function privateOverwrites(guild: string, botId: string, roleId: string | null) {
  return [
    { id: guild, type: 0, allow: "0", deny: String(PERM.VIEW) },
    { id: botId, type: 1, allow: String(BOT_ALLOW), deny: "0" },
    ...(roleId ? [{ id: roleId, type: 0, allow: String(PERM.VIEW | PERM.SEND | PERM.HISTORY | PERM.REACT), deny: "0" }] : []),
  ];
}

interface ChannelPlan {
  step: string;
  name: string;
  type: number;
  category: string;
  match: number[];
  body: (parent: string | null) => Record<string, unknown>;
  guide?: { name: string; content: string };
}

const tags = (names: string[]) => names.map((name) => ({ name }));

function plans(guild: string, botId: string, testerRole: string | null): ChannelPlan[] {
  return [
    {
      step: `Channel #${ASK_CHANNEL}`,
      name: ASK_CHANNEL,
      type: 0,
      category: "COMMUNITY",
      match: TEXT_TYPES,
      body: (parent) => ({ name: ASK_CHANNEL, type: 0, parent_id: parent, topic: "Ask to test the ONUS app. Android is ready, iPhone is on the way.", permission_overwrites: readOnlyOverwrites(guild, botId) }),
    },
    // the two private channels only make sense with the role, so they wait for it
    ...(testerRole
      ? [
          {
            step: `Channel #${REQUEST_CHANNEL}`,
            name: REQUEST_CHANNEL,
            type: 0,
            category: "COMMUNITY",
            match: TEXT_TYPES,
            body: (parent: string | null) => ({ name: REQUEST_CHANNEL, type: 0, parent_id: parent, topic: "Only admins see this. Approve or decline people who want to test the app.", permission_overwrites: privateOverwrites(guild, botId, null) }),
          },
          {
            step: `Channel #${LOUNGE_CHANNEL}`,
            name: LOUNGE_CHANNEL,
            type: 0,
            category: "COMMUNITY",
            match: TEXT_TYPES,
            body: (parent: string | null) => ({ name: LOUNGE_CHANNEL, type: 0, parent_id: parent, topic: "For approved app testers: the download, and what you found.", permission_overwrites: privateOverwrites(guild, botId, testerRole) }),
          },
        ]
      : []),
    {
      step: "Forum #song-showcase",
      name: "song-showcase",
      type: 15,
      category: "COMMUNITY",
      match: [15],
      body: (parent) => ({
        name: "song-showcase",
        type: 15,
        parent_id: parent,
        topic: "One post per song. Add a link to it on onus.social and pick the tool you used.",
        available_tags: tags(["Suno", "Udio", "Eleven Music", "Other tool", "Feedback wanted"]),
      }),
      guide: {
        name: "How to post in the showcase",
        content: [
          "**How to post here**",
          "1. One post per song. Put the song title in the post title.",
          "2. Paste the song's link on onus.social (add it at https://onus.social/songs/new).",
          "3. Pick a tag for the tool you used, and add Feedback wanted if you want honest notes.",
          "Be kind in replies. Say what works before what does not.",
        ].join("\n"),
      },
    },
    {
      step: "Forum #collab-board",
      name: "collab-board",
      type: 15,
      category: "COMMUNITY",
      match: [15],
      body: (parent) => ({
        name: "collab-board",
        type: 15,
        parent_id: parent,
        topic: "Looking for someone to make a song with? One post per project. Tag what you need.",
        available_tags: tags(["Vocals", "Lyrics", "Beat", "Cover art", "Video", "Mixing"]),
      }),
      guide: {
        name: "How to find a collaborator",
        content: [
          "**How to post here**",
          "1. Say what the song is and what you need, then tag it (Vocals, Lyrics, Beat and so on).",
          "2. Link a demo if you have one. The collab board on onus.social is at https://onus.social/collabs.",
          "3. Agree on credit before you start.",
        ].join("\n"),
      },
    },
    {
      step: "Channel #trending",
      name: "trending",
      type: 0,
      category: "ONUS RADIO",
      match: TEXT_TYPES,
      body: (parent) => ({ name: "trending", type: 0, parent_id: parent, topic: "This week's Top 10 on onus.social, kept up to date by the ONUS bot.", permission_overwrites: readOnlyOverwrites(guild, botId) }),
    },
    {
      step: "Stage ONUS Live",
      name: "ONUS Live",
      type: 13,
      category: "VOICE",
      match: [13],
      body: (parent) => ({ name: "ONUS Live", type: 13, parent_id: parent }),
    },
    {
      step: "Channel #pick-your-roles",
      name: "pick-your-roles",
      type: 0,
      category: "START HERE",
      match: TEXT_TYPES,
      body: (parent) => ({ name: "pick-your-roles", type: 0, parent_id: parent, topic: "Press a button to pick Artist or Listener.", permission_overwrites: readOnlyOverwrites(guild, botId) }),
    },
  ];
}

const sameCommandShape = (a: unknown, b: unknown): boolean => JSON.stringify(commandShape(a)) === JSON.stringify(commandShape(b));
function commandShape(c: unknown): unknown {
  const x = c as Partial<Command & CommandOption> | null;
  return {
    name: x?.name ?? "",
    description: x?.description ?? "",
    type: x?.type ?? 1,
    required: Boolean((x as CommandOption | null)?.required),
    choices: ((x as CommandOption | null)?.choices ?? []).map((ch) => `${ch.name}=${ch.value}`),
    options: (x?.options ?? []).map((o) => commandShape(o)),
  };
}
/** The /onus command for one server: guild commands take no contexts or install types. */
export function guildCommands(): unknown[] {
  return COMMANDS.map(({ contexts: _c, integration_types: _i, ...rest }) => rest);
}

async function runSetup(api: Api, guild: string, cfg: DiscordConfig, fetcher: typeof fetch, activity: boolean): Promise<Response> {
  const steps: Step[] = [];
  const step = async (name: string, fn: () => Promise<Omit<Step, "step">>) => {
    try {
      steps.push({ step: name, ...(await fn()) });
    } catch (e) {
      steps.push({ step: name, status: "failed", detail: e instanceof RateLimited ? "Discord asked ONUS to slow down. Press Set up again in a minute." : e instanceof Error ? e.message.slice(0, 200) : "Something went wrong." });
    }
  };

  let appId = "";
  let appUrl: string | null = null;
  let botId = "";
  let chs: Channel[] = [];
  await step("Read the server", async () => {
    const app = await appInfo(api);
    appId = app.id;
    appUrl = app.interactions_endpoint_url ?? null;
    botId = await botUserId(api);
    chs = await guildChannels(api, guild);
    return { status: "ok", detail: `${chs.length} channels` };
  });
  if (!appId || !botId) return json(200, { ok: false, steps });

  // the Tester role, given only by an admin pressing Approve
  let testerRole: string | null = null;
  await step(`Role ${TESTER_ROLE}`, async () => {
    state.roles = null;
    testerRole = await roleIdByName(api, guild, TESTER_ROLE);
    if (testerRole) return { status: "skipped", detail: "already there" };
    const r = await api("POST", `/guilds/${guild}/roles`, { name: TESTER_ROLE, permissions: "0", mentionable: false, hoist: false });
    const id = (r.data as { id?: string } | null)?.id;
    if (!r.ok || !id || !SNOWFLAKE.test(id)) return { status: "failed", detail: `Discord refused it (${r.status}).` };
    testerRole = id;
    state.roles = null;
    return { status: "ok" };
  });

  // a, b: channels
  for (const p of plans(guild, botId, testerRole)) {
    await step(p.step, async () => {
      const have = chs.find((c) => p.match.includes(c.type) && norm(c.name) === norm(p.name));
      if (have) return { status: "skipped", detail: "already there" };
      const cat = chs.find((c) => c.type === 4 && norm(c.name) === norm(p.category));
      const r = await api("POST", `/guilds/${guild}/channels`, p.body(cat?.id ?? null));
      const made = r.data as Channel | null;
      if (!r.ok || !made?.id) return { status: "failed", detail: `Discord refused it (${r.status}).` };
      chs.push(made);
      let detail = cat ? `added under ${p.category}` : `added (no ${p.category} category was found)`;
      if (p.guide) {
        const g = await api("POST", `/channels/${made.id}/threads`, { name: p.guide.name, message: { content: p.guide.content, allowed_mentions: NO_PINGS } });
        detail += g.ok ? ", with a how-to post" : ", the how-to post did not go up";
      }
      return { status: "ok", detail };
    });
  }

  // The bot may need to post in the read-only #now-playing (only adds its own permission, nothing else changes).
  await step("Bot can post in #now-playing", async () => {
    const np = findText(chs, "now-playing");
    if (!np) return { status: "failed", detail: "#now-playing was not found." };
    const mine = (np.permission_overwrites ?? []).find((o) => o.id === botId);
    if (mine && (BigInt(mine.allow) & BOT_ALLOW) === BOT_ALLOW) return { status: "skipped", detail: "already allowed" };
    const r = await api("PUT", `/channels/${np.id}/permissions/${botId}`, { type: 1, allow: String(BOT_ALLOW | BigInt(mine?.allow ?? "0")), deny: "0" });
    return r.ok ? { status: "ok" } : { status: "failed", detail: `Discord refused it (${r.status}).` };
  });

  // c: panels
  for (const kind of ["now-playing", "trending", "roles", "app-testers", "tester-lounge"] as PanelKind[]) {
    await step(`Panel in #${PANEL_CHANNEL[kind]}`, async () => {
      const [res] = await refresh(api, chs, botId, [kind], cfg, fetcher, activity);
      if (!res || res.action === "failed") return { status: "failed", detail: res?.detail ?? "Did not run." };
      if (res.action === "unchanged") return { status: "skipped", detail: "already up to date" };
      return { status: "ok", detail: res.action === "posted" ? (res.pinned ? "posted and pinned" : "posted (could not pin it)") : "updated" };
    });
  }

  // d: widget
  await step("Server widget", async () => {
    const w = await api("GET", `/guilds/${guild}/widget`);
    if (w.ok && (w.data as { enabled?: boolean } | null)?.enabled === true) return { status: "skipped", detail: "already on" };
    const r = await api("PATCH", `/guilds/${guild}/widget`, { enabled: true });
    return r.ok ? { status: "ok", detail: "switched on" } : { status: "failed", detail: `Discord refused it (${r.status}).` };
  });

  // e: interactions endpoint (Discord PINGs it to check, so this route must already be live)
  await step("Interactions endpoint", async () => {
    if (appUrl === INTERACTIONS_URL) return { status: "skipped", detail: "already set" };
    const r = await api("PATCH", "/applications/@me", { interactions_endpoint_url: INTERACTIONS_URL });
    return r.ok ? { status: "ok", detail: INTERACTIONS_URL } : { status: "failed", detail: `Discord refused it (${r.status}). It checks the address first, so deploy before pressing Set up.` };
  });

  // f: /onus as a server command (shows up at once)
  await step("Slash command /onus", async () => {
    const want = guildCommands();
    const have = await api("GET", `/applications/${appId}/guilds/${guild}/commands`);
    const list = have.ok && Array.isArray(have.data) ? (have.data as unknown[]) : null;
    if (list && list.length === want.length && want.every((w) => list.some((h) => sameCommandShape(h, w)))) return { status: "skipped", detail: "already registered" };
    const r = await api("PUT", `/applications/${appId}/guilds/${guild}/commands`, want);
    return r.ok ? { status: "ok", detail: "registered for the ONUS server" } : { status: "failed", detail: `Discord refused it (${r.status}).` };
  });

  return json(200, { ok: steps.every((s) => s.status !== "failed"), steps });
}
