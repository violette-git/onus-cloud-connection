/**
 * The ONUS player for other websites: its addresses, sizes, the code people paste, and what a station plays now.
 * Pure, with no runtime imports, so the worker, the player, the site and the node test (embed.test.mjs) share it.
 *
 *   /embed/song/<song id>      one song
 *   /embed/radio/<station id>  one station (/embed/radio is the main one)
 */
import type { RadioItem } from "../radioClock";

/** Code and links always carry the public address, wherever they were copied. */
export const EMBED_ORIGIN = "https://onus.social";
/** Same as FLAGSHIP_CHANNEL in radioChannels.ts. */
export const MAIN_STATION = "onus";

/** Sites that turn links into players ask here what an ONUS address plays. */
export const OEMBED_PATH = "/api/oembed";

export type EmbedTarget = { kind: "song"; id: string } | { kind: "radio"; channel: string };
export type EmbedTheme = "night" | "paper";
export type EmbedSize = "small" | "card";

/** The player fits any box from MIN to MAX. Heights in between show more as they grow. */
export const EMBED_MIN = { width: 260, height: 80 } as const;
export const EMBED_MAX = { width: 640, height: 352 } as const;
export const EMBED_HEIGHT: Record<EmbedSize, number> = { small: 152, card: 352 };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATION = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const HOSTS = new Set(["onus.social", "www.onus.social", "app.onus.social"]);

const songTarget = (id: string | undefined): EmbedTarget | null => (id && UUID.test(id) ? { kind: "song", id: id.toLowerCase() } : null);
const radioTarget = (channel: string | null | undefined): EmbedTarget | null => {
  const c = (channel || MAIN_STATION).toLowerCase();
  return STATION.test(c) ? { kind: "radio", channel: c } : null;
};

/** What an /embed/ address plays, or null for an address that is not one of ours. */
export function parseEmbedPath(pathname: string): EmbedTarget | null {
  const [, first, kind, id, more] = pathname.replace(/\/$/, "").split("/");
  if (first !== "embed" || more !== undefined) return null;
  if (kind === "song") return songTarget(id);
  return kind === "radio" ? radioTarget(id) : null;
}

/** What an address someone pasted plays: a song page, the radio, or a player's own address. */
export function parseEmbedUrl(raw: string | null | undefined): EmbedTarget | null {
  let url: URL;
  try {
    url = new URL(raw ?? "");
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol) || !HOSTS.has(url.hostname)) return null;
  const path = url.pathname.replace(/\/$/, "");
  const song = path.match(/^\/songs\/([^/]+)$/);
  if (song) return songTarget(song[1]);
  if (path === "/radio") return radioTarget(url.searchParams.get("ch"));
  return parseEmbedPath(path);
}

export function embedPath(t: EmbedTarget, theme: EmbedTheme = "night"): string {
  const path = t.kind === "song" ? `/embed/song/${t.id}` : t.channel === MAIN_STATION ? "/embed/radio" : `/embed/radio/${t.channel}`;
  return theme === "paper" ? `${path}?theme=paper` : path;
}

/** The page on ONUS the player is about. */
export function pagePath(t: EmbedTarget): string {
  if (t.kind === "song") return `/songs/${t.id}`;
  return t.channel === MAIN_STATION ? "/radio" : `/radio?ch=${t.channel}`;
}

/** Where to ask for a page's player, for a <link> in that page's head. */
export const oembedUrl = (t: EmbedTarget): string => `${EMBED_ORIGIN}${OEMBED_PATH}?url=${encodeURIComponent(EMBED_ORIGIN + pagePath(t))}&format=json`;

/** Safe as text and inside a quoted attribute. Line breaks and control characters become spaces. */
export function escapeHtml(s: string): string {
  return s
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** The frame's name, which screen readers say before anything in it. */
export function frameTitle(t: EmbedTarget, title: string, artist?: string | null): string {
  return t.kind === "song" ? `${title}${artist ? ` by ${artist}` : ""} on ONUS` : `${title}, live from onus.social`;
}

export interface FrameBox {
  width: number | "100%";
  height: number;
  maxWidth?: number;
}

/** The iframe people paste. Every word someone typed is escaped. */
export function embedCode(t: EmbedTarget, words: { title: string; artist?: string | null }, box: FrameBox, theme: EmbedTheme = "night"): string {
  const style = box.maxWidth ? `border:0;max-width:${box.maxWidth}px` : "border:0";
  return `<iframe src="${EMBED_ORIGIN}${embedPath(t, theme)}" width="${box.width}" height="${box.height}" style="${style}" loading="lazy" allow="autoplay; encrypted-media" title="${escapeHtml(frameTitle(t, words.title, words.artist))}"></iframe>`;
}

export const sizeBox = (size: EmbedSize): FrameBox => ({ width: "100%", height: EMBED_HEIGHT[size], maxWidth: EMBED_MAX.width });

/** The box an oEmbed reader gets: as big as it allows, never past what the player can fill or too small to use. */
export function oembedBox(maxWidth: string | null, maxHeight: string | null): { width: number; height: number } {
  const limit = (raw: string | null, low: number, normal: number, high: number) => {
    const n = raw && /^\d{1,6}$/.test(raw) ? Number(raw) : normal;
    return Math.max(low, Math.min(high, n));
  };
  const height = limit(maxHeight, EMBED_MIN.height, EMBED_HEIGHT.small, EMBED_HEIGHT.small);
  return { width: limit(maxWidth, EMBED_MIN.width, EMBED_MAX.width, EMBED_MAX.width), height };
}

/* ------------------------------------------------------------------ what the database answers */

export interface EmbedSong {
  id: string;
  title: string;
  handle: string | null;
  artist: string | null;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
  explicit: boolean;
  /** The artist lets it play on other websites and its file can stream. */
  plays: boolean;
  key: string | null;
  duration_ms: number;
}

const KEY = /^radio\/[A-Za-z0-9._-]{1,120}$/;
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);

export function parseEmbedSong(raw: unknown): EmbedSong | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id);
  const title = text(r.title);
  if (!id || !UUID.test(id) || !title) return null;
  const key = typeof r.key === "string" && KEY.test(r.key) ? r.key : null;
  const duration = Number(r.duration_ms);
  const plays = r.plays === true && key !== null;
  return {
    id,
    title,
    handle: text(r.handle),
    artist: text(r.artist),
    made_with: text(r.made_with),
    model_version: text(r.model_version),
    ai_level: text(r.ai_level),
    explicit: r.explicit === true,
    plays,
    key: plays ? key : null,
    duration_ms: Number.isFinite(duration) && duration > 0 ? duration : 0,
  };
}

/* ------------------------------------------------------------------ a station's clock */

/** embed_radio() marks each item; without a yes from the artist the file is left out of the answer. */
export type EmbedRadioItem = RadioItem & { plays?: boolean };

export interface StationMoment {
  /**
   * play: this song sounds here, `offset` seconds in. away: a song that plays only on ONUS. host: the host is
   * talking. quiet: nothing on the plan.
   */
  state: "play" | "away" | "host" | "quiet";
  item: EmbedRadioItem | null;
  offset: number;
  /** The next song that may play here, when this moment has no sound. */
  next: EmbedRadioItem | null;
  /** Station time when this moment is over, or null when nothing is planned. */
  until: number | null;
}

const soundsHere = (i: EmbedRadioItem) => i.kind === "song" && i.plays === true && typeof i.track.audio_key === "string";

/** What a station does at station time t (ms). A gap before an item counts as its lead-in, like a host break. */
export function stationMoment(items: readonly EmbedRadioItem[], t: number): StationMoment {
  const at = items.findIndex((i) => i.ends_ms > t);
  const item = items[at];
  if (!item) return { state: "quiet", item: null, offset: 0, next: null, until: null };
  const started = item.starts_ms <= t;
  if (started && soundsHere(item)) return { state: "play", item, offset: (t - item.starts_ms) / 1000, next: null, until: item.ends_ms };
  return {
    state: !started || item.kind === "host" ? "host" : "away",
    item,
    offset: started ? (t - item.starts_ms) / 1000 : 0,
    next: items.slice(at).find(soundsHere) ?? null,
    until: started ? item.ends_ms : item.starts_ms,
  };
}
