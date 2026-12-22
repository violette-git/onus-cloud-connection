/**
 * The ONUS Discord server widget, read in the browser from Discord's public widget.json (no iframe).
 * Pure: no runtime imports, so the node test (scripts/discord-live-test.mjs) loads it directly.
 *
 * The widget only answers once the server widget is switched on (/admin/discord, Set up). Until then,
 * and whenever it fails, the page just keeps the plain invite link.
 */

export const DISCORD_GUILD_ID = "1584665726160212010";
export const DISCORD_INVITE = "https://discord.gg/CVFN7fKTy3";
export const DISCORD_WIDGET_URL = `https://discord.com/api/guilds/${DISCORD_GUILD_ID}/widget.json`;

export interface DiscordWidget {
  name: string | null;
  online: number;
}

/** The parts of widget.json shown on ONUS, or null for anything unexpected (disabled widget, error body). */
export function parseWidget(data: unknown): DiscordWidget | null {
  const d = data as { id?: unknown; name?: unknown; presence_count?: unknown } | null;
  if (!d || typeof d !== "object") return null;
  const online = d.presence_count;
  if (typeof online !== "number" || !Number.isFinite(online) || online < 0) return null;
  const name = typeof d.name === "string" && d.name.trim() ? d.name.trim().slice(0, 80) : null;
  return { name, online: Math.floor(online) };
}

/** "1 online", "1,234 online". */
export function onlineLabel(n: number): string {
  return `${Math.max(0, Math.floor(n)).toLocaleString("en-US")} online`;
}

/** The server widget, or null when it is off or Discord did not answer (never throws). */
export async function fetchDiscordWidget(signal?: AbortSignal): Promise<DiscordWidget | null> {
  try {
    const res = await fetch(DISCORD_WIDGET_URL, { headers: { accept: "application/json" }, signal, credentials: "omit", referrerPolicy: "no-referrer" });
    if (!res.ok) return null;
    return parseWidget(await res.json());
  } catch {
    return null;
  }
}
