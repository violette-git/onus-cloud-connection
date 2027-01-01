export type SunoLink =
  | { kind: "song"; url: string; id: string }
  | { kind: "short"; url: string; code: string }
  | { kind: "other"; url: string };

const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";
const SUNO_BASE = /^https:\/\/(www\.)?suno\.com\//i;
const SONG = new RegExp(`^https://(?:www\\.)?suno\\.com/song/(${UUID})(?:[/?#].*)?$`, "i");
const SHORT = /^https:\/\/(?:www\.)?suno\.com\/s\/([A-Za-z0-9_-]+)(?:[/?#].*)?$/i;

/** True when the URL is on suno.com over https (the database rule). */
export function isSunoUrl(value: string): boolean {
  return SUNO_BASE.test(value.trim());
}

/** True for a song page or a short share link: what we accept for song links. */
export function isSunoSongUrl(value: string): boolean {
  const v = value.trim();
  return SONG.test(v) || SHORT.test(v);
}

export function parseSunoUrl(value: string): SunoLink | null {
  const url = value.trim();
  if (!isSunoUrl(url)) return null;
  const song = SONG.exec(url);
  if (song?.[1]) return { kind: "song", url, id: song[1].toLowerCase() };
  const short = SHORT.exec(url);
  if (short?.[1]) return { kind: "short", url, code: short[1] };
  return { kind: "other", url };
}

// A suno.com address inside other words: with or without https://, www. or m., never as part of a longer address.
// (No lookbehind here: older iPhones can't read a script that has one.)
const IN_TEXT = /(^|[^A-Za-z0-9@._~%/&?=#-])(?:https?:\/\/)?(?:www\.|m\.)?suno\.com\/([^\s<>"'`\\\u200b-\u200f\u2028-\u202f\u2060\ufeff]+)/gi;
/** The full stop, bracket or star that often follows a link in a message. */
const AFTER_LINK = /[.,;:!?)\]}*\u2026\u201d\u2019]+$/;

/**
 * The Suno link in pasted text, written the plain way, or null. Phones paste a whole line ("Listen to X on
 * Suno https://suno.com/s/abc"), and people leave out https:// or copy the full stop after it. A song page
 * beats a short link, and a short link beats any other suno.com page. A song link comes back as
 * https://suno.com/song/<id>, without what follows the id.
 */
export function findSunoLink(text: string): SunoLink | null {
  let best: SunoLink | null = null;
  for (const m of text.slice(0, 4000).matchAll(IN_TEXT)) {
    const link = parseSunoUrl(`https://suno.com/${m[2]!.replace(AFTER_LINK, "")}`);
    if (link?.kind === "song") return { ...link, url: `https://suno.com/song/${link.id}` };
    if (link?.kind === "short" && best?.kind !== "short") best = { ...link, url: `https://suno.com/s/${link.code}` };
    else if (link && !best) best = link;
  }
  return best;
}

/** Every song link in pasted text, song pages and short links alike, in order and each one once. */
export function findSunoLinks(text: string): { link: Extract<SunoLink, { kind: "song" | "short" }>; at: number; end: number }[] {
  const out: { link: Extract<SunoLink, { kind: "song" | "short" }>; at: number; end: number }[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(IN_TEXT)) {
    const link = parseSunoUrl(`https://suno.com/${m[2]!.replace(AFTER_LINK, "")}`);
    if (!link || link.kind === "other") continue;
    const url = link.kind === "song" ? `https://suno.com/song/${link.id}` : `https://suno.com/s/${link.code}`;
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ link: { ...link, url }, at: m.index + m[1]!.length, end: m.index + m[0].length });
  }
  return out;
}

/** Suno's own player. With autoplay it starts by itself, as long as it opens because of a press. */
export function sunoEmbedUrl(id: string, autoplay = false): string {
  return `https://suno.com/embed/${id}${autoplay ? "?autoplay=1" : ""}`;
}

export function sunoProfileUrl(handle: string): string {
  return `https://suno.com/@${encodeURIComponent(handle)}`;
}

/**
 * A cover plate seed for a Suno link that has no ONUS song: the Suno song id or the short code,
 * namespaced so it never gives the same plate as an ONUS song, take or case id.
 */
export function sunoSeed(url: string): string {
  const p = parseSunoUrl(url);
  if (p?.kind === "song") return `suno:${p.id}`;
  if (p?.kind === "short") return `suno:${p.code}`;
  return `suno:${url.trim()}`;
}
