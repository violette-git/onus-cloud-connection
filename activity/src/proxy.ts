/**
 * Inside Discord the player is served from https://<client_id>.discordsays.com/ and Discord's
 * Content Security Policy lets the page reach only that same origin. Every other host is reached
 * through a URL mapping that the owner enters in the Discord Developer Portal (Activities > URL
 * Mappings): a request to /.proxy/<prefix>/<path> on the page's own origin goes to
 * https://<target>/<path>.
 *
 * Outside Discord (preview in a normal browser) every address is used as it is.
 *
 * Pure: no imports but the build settings, so scripts/activity-test.mjs can check it.
 */
import { SUPABASE_URL } from "./config";

export interface UrlMapping {
  /** What the owner types in the PREFIX box (always starts with "/"). */
  prefix: string;
  /** What the owner types in the TARGET box: a host name, no https:// and no path. */
  target: string;
  /** What goes through it, for the README table. */
  what: string;
}

/** Discord's proxy path on the page's own origin. */
export const PROXY_ROOT = "/.proxy";

const supabaseHost = (() => {
  try {
    return new URL(SUPABASE_URL).host;
  } catch {
    return "lskrhgtxospgnjucjtdp.supabase.co";
  }
})();

/**
 * Every host the player calls. No prefix is the start of another (so Discord can never pick the wrong
 * one), and the root mapping "/" (the player page itself) is listed in the README, not here.
 */
export const URL_MAPPINGS: readonly UrlMapping[] = [
  { prefix: "/onus", target: "onus.social", what: "Song audio files (/radio/audio/...) and covers artists uploaded (/api/picture/...) from the ONUS Pages worker (Cloudflare R2 behind it)" },
  { prefix: "/sb", target: supabaseHost, what: "Station list and shared clock (Supabase RPCs radio_lineup, radio_channel_now, radio_now)" },
  { prefix: "/stream", target: "radio.onus.social", what: "The Tape Deck live stream: /now and the HLS playlist and segments" },
  { prefix: "/cover0", target: "cdn.suno.ai", what: "Cover art stored on a song (Suno image host)" },
  { prefix: "/cover1", target: "cdn1.suno.ai", what: "Cover art stored on a song (Suno image host)" },
  { prefix: "/cover2", target: "cdn2.suno.ai", what: "Cover art stored on a song (Suno image host)" },
];

/**
 * The address to request. Outside Discord: `url` unchanged. Inside Discord: an absolute https address
 * on a mapped host becomes /.proxy/<prefix>/<path>?<query>; a same-origin path stays as it is; any
 * other host gives null (Discord would block it, so the caller leaves that thing out).
 */
export function toProxied(url: string, inDiscord: boolean, mappings: readonly UrlMapping[] = URL_MAPPINGS): string | null {
  if (!inDiscord) return url;
  if (typeof url !== "string" || !url) return null;
  if (url.startsWith(`${PROXY_ROOT}/`)) return url;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const host = u.host.toLowerCase();
  const m = mappings.find((x) => x.target.toLowerCase() === host);
  if (!m) return null;
  return `${PROXY_ROOT}${m.prefix}${u.pathname}${u.search}`;
}
