/**
 * The answers of GET /api/admin/discord/status and POST /api/admin/discord/setup, read into plain types.
 * Pure: no runtime imports, so the node test (scripts/discord-live-test.mjs) loads it directly.
 */

export interface DiscordStatus {
  /** False when the worker answered {discord:"off"} (no DISCORD_BOT_TOKEN in Pages). */
  on: boolean;
  token: boolean | "refused";
  tick_secret: boolean;
  public_key: string | null;
  interactions_url: string | null;
  interactions_ok: boolean;
  widget: { enabled: boolean; online: number | null } | null;
  guild_id: string | null;
  invite: string | null;
  server_url: string | null;
  last_tick: string | null;
}
export interface SetupStep {
  step: string;
  status: "ok" | "skipped" | "failed";
  detail?: string;
}
export interface SetupResult {
  ok: boolean;
  steps: SetupStep[];
}

export const OFF: DiscordStatus = {
  on: false,
  token: false,
  tick_secret: false,
  public_key: null,
  interactions_url: null,
  interactions_ok: false,
  widget: null,
  guild_id: null,
  invite: null,
  server_url: null,
  last_tick: null,
};

/** Reads the worker's status answer into a full DiscordStatus. */
export function readStatus(status: number, body: Record<string, unknown> | null): DiscordStatus {
  if (status === 503 && body?.discord === "off") return OFF;
  if (status !== 200 || !body) {
    const msg = typeof body?.error === "string" ? body.error : `The Discord status did not load (${status}).`;
    throw new Error(msg);
  }
  const s = (k: string) => (typeof body[k] === "string" ? (body[k] as string) : null);
  const w = body.widget as { enabled?: unknown; online?: unknown } | null | undefined;
  return {
    on: body.discord === "on",
    token: body.token === "refused" ? "refused" : body.token === true,
    tick_secret: body.tick_secret === true,
    public_key: s("public_key"),
    interactions_url: s("interactions_url"),
    interactions_ok: body.interactions_ok === true,
    widget: w ? { enabled: w.enabled === true, online: typeof w.online === "number" ? w.online : null } : null,
    guild_id: s("guild_id"),
    invite: s("invite"),
    server_url: s("server_url"),
    last_tick: s("last_tick"),
  };
}

