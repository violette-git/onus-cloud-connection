/**
 * Reads a song's cover image address out of its public Suno song page, and decides whether ONUS
 * may keep it. Pure functions, no network: tested with saved sample pages (scripts/cover-test.mjs).
 *
 * Kept only when it is https on Suno's own image host (cdn.suno.ai, cdn1.suno.ai, cdn2.suno.ai ...),
 * with a plain path and no login, port or tricks. The database checks the same pattern again
 * (songs_cover_url_suno_image, song_cover_set).
 */

/** Same pattern as the database check on songs.cover_url. */
export const COVER_URL_PATTERN = /^https:\/\/cdn[0-9]?\.suno\.ai\/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$/;
export const COVER_URL_MAX = 400;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The Suno song page ONUS reads: always built from the song id, never from a user's text. */
export function sunoSongPage(sunoSongId: string): string | null {
  const id = sunoSongId.trim().toLowerCase();
  return UUID.test(id) ? `https://suno.com/song/${id}` : null;
}

/** True when a page ONUS fetched (after redirects) is still Suno's own song page. */
export function isSunoPage(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "suno.com" || u.hostname === "www.suno.com") && u.port === "" && u.username === "" && u.password === "";
  } catch {
    return false;
  }
}

/** True when ONUS may keep this image address as a song cover. */
export function isAllowedCover(url: string): boolean {
  if (typeof url !== "string" || url.length === 0 || url.length > COVER_URL_MAX) return false;
  if (!COVER_URL_PATTERN.test(url) || url.includes("..")) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /^cdn[0-9]?\.suno\.ai$/.test(u.hostname) && u.port === "" && u.username === "" && u.password === "";
  } catch {
    return false;
  }
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", "#39": "'", "#x27": "'", "#38": "&", "#x26": "&", "#x2F": "/", "#47": "/" };

function decodeAttr(v: string): string {
  return v.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, name: string) => ENTITIES[name] ?? ENTITIES[name.toLowerCase()] ?? m);
}

/** Every <meta ...> tag's attributes, lower-cased names, decoded values. */
function metaTags(html: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  const tag = /<meta\b([^>]{0,2000})>/gi;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(html)) && out.length < 400) {
    const attrs: Record<string, string> = {};
    const attr = /([a-zA-Z:_-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>/]+))/g;
    let a: RegExpExecArray | null;
    const body = m[1] ?? "";
    while ((a = attr.exec(body))) {
      const name = (a[1] ?? "").toLowerCase();
      const value = a[3] ?? a[4] ?? a[5] ?? "";
      if (name && !(name in attrs)) attrs[name] = decodeAttr(value.trim());
    }
    out.push(attrs);
  }
  return out;
}

/**
 * The cover address a Suno song page advertises: og:image first, then og:image:secure_url,
 * then twitter:image. Returns the first one that passes isAllowedCover, or null.
 */
export function coverFromHtml(html: string): string | null {
  const head = html.slice(0, 512 * 1024);
  const tags = metaTags(head);
  const order = ["og:image", "og:image:secure_url", "og:image:url", "twitter:image", "twitter:image:src"];
  for (const want of order) {
    for (const t of tags) {
      const key = (t.property ?? t.name ?? "").toLowerCase();
      if (key !== want) continue;
      const v = t.content ?? "";
      if (isAllowedCover(v)) return v;
    }
  }
  return null;
}
