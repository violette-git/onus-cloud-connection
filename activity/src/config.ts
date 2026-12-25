/**
 * Build-time settings for the ONUS Radio Discord player. scripts/build-activity.mjs fills these in
 * (the Supabase address and publishable key from .env.production, the Discord client id from the
 * ONUS_DISCORD_CLIENT_ID environment variable). Only the publishable key is ever inlined.
 */
declare const __ONUS_DISCORD_CLIENT_ID__: string;
declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

/** Shown in the build and in the page when no client id was given at build time. */
export const CLIENT_ID_PLACEHOLDER = "ONUS_DISCORD_CLIENT_ID_NOT_SET";

/** The Discord application id (also called client id) of the ONUS bot app that hosts the Activity. */
const builtClientId: string = typeof __ONUS_DISCORD_CLIENT_ID__ === "string" && /^[0-9]{15,22}$/.test(__ONUS_DISCORD_CLIENT_ID__) ? __ONUS_DISCORD_CLIENT_ID__ : "";

/** The client id from the page's own address inside Discord (https://<application id>.discordsays.com), or "". */
export function clientIdFromHost(hostname: string): string {
  const m = /^([0-9]{15,22})\.discordsays\.com$/i.exec(hostname || "");
  return m?.[1] ?? "";
}

/** Build-time id first, else the id in the discordsays.com address, else a placeholder. */
export const DISCORD_CLIENT_ID: string =
  builtClientId || (typeof location !== "undefined" ? clientIdFromHost(location.hostname) : "") || CLIENT_ID_PLACEHOLDER;

export const SUPABASE_URL: string = typeof __SUPABASE_URL__ === "string" ? __SUPABASE_URL__ : "https://lskrhgtxospgnjucjtdp.supabase.co";
export const SUPABASE_KEY: string = typeof __SUPABASE_KEY__ === "string" ? __SUPABASE_KEY__ : "";

/** The ONUS site: song audio (/radio/audio/...) comes from its Pages worker, and "Open on ONUS" goes there. */
export const SITE = "https://onus.social";
/** The Tape Deck stream (live HLS and its /now). */
export const STREAM_BASE = "https://radio.onus.social";
