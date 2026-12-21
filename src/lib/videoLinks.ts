/**
 * TikTok and Vimeo links (YouTube lives in youtube.ts). Official embed players only:
 *   TikTok: https://www.tiktok.com/player/v1/<id> (TikTok's embed player, developers.tiktok.com/doc/embed-player)
 *   Vimeo:  https://player.vimeo.com/video/<id>
 * Flow, Veo, Runway, Luma, Kling and Pika have no public players: a video made with them is posted on
 * YouTube, TikTok or Vimeo first, then embedded from there and tagged with the tool.
 *
 * Pure: no runtime imports, so videoLinks.test.mjs loads this file directly.
 */

export const TIKTOK_ID = /^[0-9]{10,25}$/;
export const VIMEO_ID = /^[0-9]{3,15}$/;

function toUrl(input: string): URL | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * The numeric post id from a TikTok video link: tiktok.com/@user/video/<id>, m.tiktok.com/v/<id>.html,
 * tiktok.com/embed/v2/<id> or tiktok.com/player/v1/<id>. Short share links (vm.tiktok.com, tiktok.com/t/)
 * hide the id, so they return null: open the link and copy the full address instead.
 */
export function parseTikTokId(input: string): string | null {
  const url = toUrl(input);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, "");
  if (host !== "tiktok.com") return null;
  const m =
    /^\/@[^/]+\/video\/([0-9]+)\/?$/.exec(url.pathname) ??
    /^\/v\/([0-9]+)(\.html)?\/?$/.exec(url.pathname) ??
    /^\/embed\/(?:v2\/)?([0-9]+)\/?$/.exec(url.pathname) ??
    /^\/player\/v1\/([0-9]+)\/?$/.exec(url.pathname);
  const id = m?.[1] ?? null;
  return id && TIKTOK_ID.test(id) ? id : null;
}

/** True for TikTok short share links, which need opening first to get the full link. */
export function isTikTokShortLink(input: string): boolean {
  const url = toUrl(input);
  if (!url) return false;
  const host = url.hostname.toLowerCase();
  return host === "vm.tiktok.com" || host === "vt.tiktok.com" || (/(^|\.)tiktok\.com$/.test(host) && url.pathname.startsWith("/t/"));
}

export interface VimeoRef {
  id: string;
  /** Unlisted videos carry a private hash; those only play here once the creator makes them public. */
  unlisted: boolean;
}

/**
 * The numeric id from a Vimeo link: vimeo.com/<id>, vimeo.com/<id>/<hash>, vimeo.com/channels/<name>/<id>,
 * vimeo.com/groups/<name>/videos/<id>, vimeo.com/album/<n>/video/<id> or player.vimeo.com/video/<id>.
 */
export function parseVimeo(input: string): VimeoRef | null {
  const url = toUrl(input);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  let m: RegExpExecArray | null = null;
  if (host === "vimeo.com") {
    m =
      /^\/([0-9]+)(?:\/([0-9a-f]+))?\/?$/i.exec(url.pathname) ??
      /^\/channels\/[^/]+\/([0-9]+)\/?$/.exec(url.pathname) ??
      /^\/groups\/[^/]+\/videos\/([0-9]+)\/?$/.exec(url.pathname) ??
      /^\/(?:album|showcase)\/[0-9]+\/video\/([0-9]+)\/?$/.exec(url.pathname);
  } else if (host === "player.vimeo.com") {
    m = /^\/video\/([0-9]+)\/?$/.exec(url.pathname);
  }
  const id = m?.[1] ?? null;
  if (!id || !VIMEO_ID.test(id)) return null;
  const unlisted = Boolean(m?.[2]) || url.searchParams.has("h");
  return { id, unlisted };
}

export function parseVimeoId(input: string): string | null {
  return parseVimeo(input)?.id ?? null;
}

/** TikTok's official embed player for one post, with the song and caption shown and no related videos. */
export function tikTokEmbedUrl(id: string): string {
  return `https://www.tiktok.com/player/v1/${id}?music_info=1&description=1&rel=0`;
}

/** TikTok's player for a post the listener just chose to play (click-to-load), starting on its own. */
export function tikTokAutoplayUrl(id: string): string {
  return `${tikTokEmbedUrl(id)}&autoplay=1`;
}

/** Vimeo's official player, with Vimeo's do-not-track setting on. */
export function vimeoEmbedUrl(id: string): string {
  return `https://player.vimeo.com/video/${id}?dnt=1`;
}

export function vimeoWatchUrl(id: string): string {
  return `https://vimeo.com/${id}`;
}
