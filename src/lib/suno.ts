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
