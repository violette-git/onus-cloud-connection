/**
 * /admin/discord: what the live Discord parts need, and the Set up button. Talks to the Pages worker
 * routes GET /api/admin/discord/status and POST /api/admin/discord/setup (src/discord/routes.ts) with
 * the owner's sign-in. In demo builds (VITE_ADMIN_DEMO=1) both answer with labeled demo data.
 */
import { supabase } from "../supabase";
import { ADMIN_DEMO } from "./admin";
import { OFF, readStatus, type DiscordStatus, type SetupResult, type SetupStep } from "./discordStatus";

export type { DiscordStatus, SetupResult, SetupStep } from "./discordStatus";

export const discordKeys = { status: ["admin", "discord-status"] as const };

async function token(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("Sign in as the ONUS owner first.");
  return t;
}

async function call(path: string, method: "GET" | "POST"): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const res = await fetch(path, { method, headers: { authorization: `Bearer ${await token()}`, accept: "application/json" } });
  const isJson = res.headers.get("content-type")?.includes("application/json");
  const body = isJson ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
  return { status: res.status, body };
}

export async function fetchDiscordStatus(): Promise<DiscordStatus> {
  if (ADMIN_DEMO) {
    return { ...OFF, on: true, token: true, tick_secret: true, public_key: "set", interactions_url: "https://onus.social/api/discord/interactions", interactions_ok: true, widget: { enabled: true, online: 12 }, guild_id: "1584665726160212010", invite: "https://discord.gg/CVFN7fKTy3", server_url: "https://discord.com/channels/1584665726160212010", last_tick: new Date().toISOString(), tester_call: { on: false, next_at: new Date(Date.now() + 3 * 3600_000).toISOString(), last_at: null } };
  }
  const r = await call("/api/admin/discord/status", "GET");
  return readStatus(r.status, r.body);
}

export async function runDiscordSetup(): Promise<SetupResult> {
  if (ADMIN_DEMO) return { ok: true, steps: [{ step: "Demo: Read the server", status: "ok", detail: "Demo data" }, { step: "Demo: Panel in #now-playing", status: "skipped", detail: "already up to date" }] };
  const r = await call("/api/admin/discord/setup", "POST");
  if (r.status === 503 && r.body?.discord === "off") throw new Error("The bot token is not set in Cloudflare Pages yet (DISCORD_BOT_TOKEN).");
  if (r.status !== 200 || !r.body || !Array.isArray(r.body.steps)) {
    throw new Error(typeof r.body?.error === "string" ? r.body.error : `Set up did not finish (${r.status}).`);
  }
  return { ok: r.body.ok === true, steps: r.body.steps as SetupStep[] };
}

export interface TesterCallNow {
  action: string;
  slot?: string;
  detail?: string;
}

/** Owner's "post it now": the newest slot's tester call in #general, once per slot (the server refuses a second). */
export async function postTesterCallNow(): Promise<TesterCallNow> {
  if (ADMIN_DEMO) return { action: "posted", slot: "demo" };
  const r = await call("/api/admin/discord/tester-call", "POST");
  const tc = (r.body?.tester_call ?? null) as TesterCallNow | null;
  if (!tc || typeof tc.action !== "string") throw new Error(typeof r.body?.error === "string" ? r.body.error : `The post did not go out (${r.status}).`);
  return tc;
}
