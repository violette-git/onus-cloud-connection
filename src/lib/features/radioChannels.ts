/**
 * ONUS Radio channels and time blocks (format v1: /mnt/project-files/onus-radio-channels/FORMAT.md).
 *
 * The station is ONUS Radio, 24/7. It has channels (the flagship `onus`, which is the one the Tape
 * Deck streams live, plus genre channels that only play the shared clock), and a channel can have
 * time blocks (dayparting): Late Night 12 AM to 6 AM, First Light, Daytime and so on, in the
 * station's time zone (America/Chicago). Everything here is data from radio_lineup(), so he can
 * rename channels and move blocks without a site release.
 *
 * Pure: no runtime imports, so the node test (radioChannels.test.mjs) loads this file directly.
 */

export const FLAGSHIP_CHANNEL = "onus";
export const STATION_NAME = "ONUS Radio";
export const STATION_TZ = "America/Chicago";

/** A block on the clock: when it starts and ends (UTC epoch ms). */
export interface RadioBlockRef {
  id: string;
  name: string;
  tagline: string | null;
  starts_ms: number;
  ends_ms: number;
}

/** A block as the lineup defines it: minutes after midnight in the station time zone, end exclusive. */
export interface RadioBlockDef {
  id: string;
  name: string;
  tagline: string | null;
  start_min: number;
  end_min: number;
  /** ISO weekdays (1 = Monday .. 7 = Sunday), or null for every day. */
  days: number[] | null;
  genres: string[];
  lean: number;
}

export interface RadioChannel {
  id: string;
  name: string;
  tagline: string | null;
  genres: string[];
  /** The channel the Tape Deck streams live (the flagship). Every other channel plays the shared clock. */
  live: boolean;
  sort: number;
  track_count: number;
  blocks: RadioBlockDef[];
  block_now: RadioBlockRef | null;
  block_next: RadioBlockRef | null;
}

/** A station that is not on the dial yet: it opens by itself once `need` of its songs can play. */
export interface OpeningChannel {
  id: string;
  name: string;
  tagline: string | null;
  genres: string[];
  sort: number;
  have: number;
  need: number;
}

export interface RadioLineup {
  version: number;
  station: string;
  tz: string;
  host: string | null;
  channels: RadioChannel[];
  /** Stations about to open, shown but not playable. Empty from a server that does not send them. */
  opening: OpeningChannel[];
}

/** The extra keys radio_channel_now() (and radio_now() for the flagship) adds to the clock answer. */
export interface RadioChannelExtras {
  channel: { id: string; name: string; live: boolean } | null;
  block: RadioBlockRef | null;
  next_block: RadioBlockRef | null;
}

/* ------------------------------------------------------------------ reading the lineup */

const SLUG = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const str = (v: unknown, max = 160): string | null => (typeof v === "string" && v.trim().length > 0 ? v.trim().slice(0, max) : null);
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x, 60)).filter((x): x is string => x !== null) : []);

/** A channel id from a URL, storage or the lineup: a lower-case slug, or null. */
export function normalizeChannelId(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const id = v.trim().toLowerCase();
  return SLUG.test(id) ? id : null;
}

/** True when this browser knows the time zone name. */
export function validTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function parseBlockRef(v: unknown): RadioBlockRef | null {
  if (!v || typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  const id = str(b.id, 60);
  const name = str(b.name, 60);
  const starts = num(b.starts_ms);
  const ends = num(b.ends_ms);
  if (!id || !name || starts == null || ends == null || ends <= starts) return null;
  return { id, name, tagline: str(b.tagline), starts_ms: starts, ends_ms: ends };
}

function parseBlockDef(v: unknown): RadioBlockDef | null {
  if (!v || typeof v !== "object") return null;
  const b = v as Record<string, unknown>;
  const id = str(b.id, 60);
  const name = str(b.name, 60);
  const start = num(b.start_min);
  const end = num(b.end_min);
  if (!id || !name || start == null || end == null) return null;
  const s = Math.max(0, Math.min(1440, Math.round(start)));
  const e = Math.max(0, Math.min(1440, Math.round(end)));
  if (e <= s) return null;
  const days = Array.isArray(b.days) ? b.days.map(num).filter((d): d is number => d != null && d >= 1 && d <= 7) : null;
  const lean = num(b.lean);
  return { id, name, tagline: str(b.tagline), start_min: s, end_min: e, days: days && days.length ? days : null, genres: strList(b.genres), lean: lean == null ? 0 : Math.max(0, Math.min(1, lean)) };
}

function parseChannel(v: unknown, index: number): RadioChannel | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const id = normalizeChannelId(c.id);
  if (!id) return null;
  const blocks = Array.isArray(c.blocks) ? c.blocks.map(parseBlockDef).filter((b): b is RadioBlockDef => b !== null) : [];
  blocks.sort((a, b) => a.start_min - b.start_min);
  return {
    id,
    name: str(c.name, 60) ?? id,
    tagline: str(c.tagline),
    genres: strList(c.genres),
    live: c.live === true,
    sort: num(c.sort) ?? index,
    track_count: Math.max(0, Math.round(num(c.track_count) ?? 0)),
    blocks,
    block_now: parseBlockRef(c.block_now),
    block_next: parseBlockRef(c.block_next),
  };
}

function parseOpening(v: unknown, index: number): OpeningChannel | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const id = normalizeChannelId(c.id);
  const need = Math.round(num(c.need) ?? 0);
  if (!id || need < 1) return null;
  const have = Math.max(0, Math.min(need, Math.round(num(c.have) ?? 0)));
  return { id, name: str(c.name, 60) ?? id, tagline: str(c.tagline), genres: strList(c.genres), sort: num(c.sort) ?? index, have, need };
}

/** "Opens at 5 songs", then "3 more songs and it opens". */
export function openingText(c: Pick<OpeningChannel, "have" | "need">): string {
  const left = c.need - c.have;
  if (c.have === 0) return `Opens at ${c.need} ${c.need === 1 ? "song" : "songs"}`;
  return left <= 0 ? "Opening now" : `${left} more ${left === 1 ? "song" : "songs"} and it opens`;
}

/** Reads radio_lineup(). Null when the answer has no usable channels (the site then runs as one station). */
export function parseLineup(raw: unknown): RadioLineup | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.channels)) return null;
  const seen = new Set<string>();
  const channels: RadioChannel[] = [];
  r.channels.forEach((v, i) => {
    const c = parseChannel(v, i);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      channels.push(c);
    }
  });
  if (!channels.length) return null;
  const opening: OpeningChannel[] = [];
  if (Array.isArray(r.opening)) {
    r.opening.forEach((v, i) => {
      const c = parseOpening(v, i);
      // One that is already on the dial has opened.
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        opening.push(c);
      }
    });
    opening.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  }
  channels.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  const hostRaw = r.host && typeof r.host === "object" ? (r.host as Record<string, unknown>).name : r.host;
  return {
    version: num(r.version) ?? 1,
    station: str(r.station, 60) ?? STATION_NAME,
    tz: validTimeZone(r.tz) ? r.tz : STATION_TZ,
    host: str(hostRaw, 60),
    channels,
    opening,
  };
}

/** The channel keys radio_channel_now() adds. Missing keys come back as null. */
export function parseChannelExtras(raw: unknown): RadioChannelExtras {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ch = r.channel && typeof r.channel === "object" ? (r.channel as Record<string, unknown>) : null;
  const id = ch ? normalizeChannelId(ch.id) : null;
  return {
    channel: ch && id ? { id, name: str(ch.name, 60) ?? id, live: ch.live === true } : null,
    block: parseBlockRef(r.block),
    next_block: parseBlockRef(r.next_block),
  };
}

/* ------------------------------------------------------------------ choosing a channel */

/** The live (streamed) channel, else the flagship, else the first. */
export function defaultChannel(channels: readonly RadioChannel[]): RadioChannel | null {
  return channels.find((c) => c.live) ?? channels.find((c) => c.id === FLAGSHIP_CHANNEL) ?? channels[0] ?? null;
}

/**
 * The channel to play for a wanted id (from ?ch=, storage or a tap). With no lineup the site is one
 * station, the flagship. An unknown id falls back to the flagship.
 */
export function resolveChannelId(wanted: unknown, channels: readonly RadioChannel[]): string {
  if (!channels.length) return FLAGSHIP_CHANNEL;
  const id = normalizeChannelId(wanted);
  if (id && channels.some((c) => c.id === id)) return id;
  const flagship = channels.find((c) => c.id === FLAGSHIP_CHANNEL);
  return (flagship ?? defaultChannel(channels))!.id;
}

/* ------------------------------------------------------------------ station time */

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(tz: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    partsFormatters.set(tz, f);
  }
  return f;
}

interface WallClock {
  y: number;
  m: number;
  d: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClock(ms: number, tz: string): WallClock {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(tz).formatToParts(new Date(ms))) if (p.type !== "literal") out[p.type] = Number(p.value);
  return { y: out.year!, m: out.month!, d: out.day!, hour: (out.hour ?? 0) % 24, minute: out.minute ?? 0, second: out.second ?? 0 };
}

/** How far the zone's wall clock is ahead of UTC at that moment (ms). */
export function tzOffsetMs(ms: number, tz: string): number {
  const w = wallClock(ms, tz);
  return Date.UTC(w.y, w.m - 1, w.d, w.hour, w.minute, w.second) - Math.floor(ms / 1000) * 1000;
}

/** UTC ms of a wall-clock time in the zone: that date, `minutes` after its midnight (1440 = next midnight). */
export function zonedToUtc(y: number, m: number, d: number, minutes: number, tz: string): number {
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const first = guess - tzOffsetMs(guess, tz);
  const second = guess - tzOffsetMs(first, tz);
  return second;
}

/** The station's calendar day at `ms`: date, ISO weekday and minutes after midnight. */
export function stationDay(ms: number, tz: string = STATION_TZ): { y: number; m: number; d: number; weekday: number; minute: number } {
  const w = wallClock(ms, tz);
  const dow = new Date(Date.UTC(w.y, w.m - 1, w.d)).getUTCDay();
  return { y: w.y, m: w.m, d: w.d, weekday: ((dow + 6) % 7) + 1, minute: w.hour * 60 + w.minute };
}

const playsOn = (b: RadioBlockDef, weekday: number) => !b.days || b.days.includes(weekday);

/**
 * A channel's blocks for the station day that holds `ms`, in order, with real start and end times.
 * When two blocks overlap, the later start wins, so the earlier one ends where the later begins.
 */
export function blocksForDay(blocks: readonly RadioBlockDef[], ms: number, tz: string = STATION_TZ): RadioBlockRef[] {
  const day = stationDay(ms, tz);
  const today = blocks.filter((b) => playsOn(b, day.weekday)).sort((a, b) => a.start_min - b.start_min);
  return today.map((b, i) => {
    const later = today.slice(i + 1).find((n) => n.start_min > b.start_min && n.start_min < b.end_min);
    const end = later ? later.start_min : b.end_min;
    return { id: b.id, name: b.name, tagline: b.tagline, starts_ms: zonedToUtc(day.y, day.m, day.d, b.start_min, tz), ends_ms: zonedToUtc(day.y, day.m, day.d, end, tz) };
  });
}

/** The start of the next station day (ms). */
function nextDayStart(ms: number, tz: string): number {
  const day = stationDay(ms, tz);
  return zonedToUtc(day.y, day.m, day.d, 1440, tz);
}

/** The block on air at `ms`, worked out from the lineup's definitions (the later start wins an overlap). */
export function blockAt(blocks: readonly RadioBlockDef[], ms: number, tz: string = STATION_TZ): RadioBlockRef | null {
  let best: RadioBlockRef | null = null;
  for (const b of blocksForDay(blocks, ms, tz)) if (b.starts_ms <= ms && ms < b.ends_ms && (!best || b.starts_ms >= best.starts_ms)) best = b;
  return best;
}

/** The next block to start after `ms`, today or tomorrow. */
export function nextBlockAfter(blocks: readonly RadioBlockDef[], ms: number, tz: string = STATION_TZ): RadioBlockRef | null {
  const now = blockAt(blocks, ms, tz);
  const later = [...blocksForDay(blocks, ms, tz), ...blocksForDay(blocks, nextDayStart(ms, tz) + 1000, tz)];
  return later.find((b) => b.starts_ms > ms && b.id !== now?.id) ?? later.find((b) => b.starts_ms > ms) ?? null;
}

/**
 * What block a channel is in right now. The lineup's definitions win (they stay right as the clock
 * moves on); then a block the server sent, while it is still current.
 */
export function currentBlock(channel: RadioChannel | null, ms: number, tz: string = STATION_TZ, serverBlock: RadioBlockRef | null = null): RadioBlockRef | null {
  if (channel && channel.blocks.length) return blockAt(channel.blocks, ms, tz);
  const b = serverBlock ?? channel?.block_now ?? null;
  return b && b.starts_ms <= ms && ms < b.ends_ms ? b : null;
}

/* ------------------------------------------------------------------ words */

export interface TimeTextOptions {
  /** Defaults to the listener's own zone. */
  timeZone?: string;
  /** Defaults to the listener's own language (and so their 12 or 24 hour clock). */
  locale?: string;
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/** "6 AM", "6:30 AM", or "18:00" on a 24 hour clock: in the listener's zone unless told otherwise. */
export function timeText(ms: number, opts: TimeTextOptions = {}): string {
  const key = `${opts.locale ?? ""}|${opts.timeZone ?? ""}`;
  let f = timeFormatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(opts.locale, { hour: "numeric", minute: "2-digit", ...(opts.timeZone ? { timeZone: opts.timeZone } : {}) });
    timeFormatters.set(key, f);
  }
  const parts = f.formatToParts(new Date(ms));
  const twelve = parts.some((p) => p.type === "dayPeriod");
  const minute = parts.find((p) => p.type === "minute")?.value;
  if (!twelve || minute !== "00") return parts.map((p) => p.value).join("").replace(/\u202f|\u00a0/g, " ");
  // On a 12 hour clock, "6:00 AM" reads better as "6 AM".
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i]!;
    if (p.type === "minute") continue;
    if (p.type === "literal" && parts[i + 1]?.type === "minute") continue;
    out.push(p.value);
  }
  return out.join("").replace(/\u202f|\u00a0/g, " ").trim();
}

/** "12 AM to 6 AM" */
export function rangeText(block: { starts_ms: number; ends_ms: number }, opts: TimeTextOptions = {}): string {
  return `${timeText(block.starts_ms, opts)} to ${timeText(block.ends_ms, opts)}`;
}

/** "Late Night, until 6 AM" */
export function untilText(block: { name: string; ends_ms: number }, opts: TimeTextOptions = {}): string {
  return `${block.name}, until ${timeText(block.ends_ms, opts)}`;
}

/** "2 songs", "1 song", "No songs yet" */
export function songCountText(n: number): string {
  if (!n || n < 0) return "No songs yet";
  return n === 1 ? "1 song" : `${n.toLocaleString("en-US")} songs`;
}

/** "Metal, Rock and Punk" (at most `max` names, then "and more"). */
export function genreListText(genres: readonly string[], max = 4): string {
  const list = genres.slice(0, max);
  const more = genres.length > max;
  if (!list.length) return "Every genre";
  if (more) return `${list.join(", ")} and more`;
  if (list.length === 1) return list[0]!;
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** The listener's own zone name, or null when the browser will not say. */
export function listenerTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** True when the listener's clock reads differently from the station's at `ms` (so times need a note). */
export function zoneDiffers(listenerTz: string | null, stationTz: string, ms: number): boolean {
  if (!listenerTz || listenerTz === stationTz) return false;
  try {
    return tzOffsetMs(ms, listenerTz) !== tzOffsetMs(ms, stationTz);
  } catch {
    return false;
  }
}

/** "Central Time" for America/Chicago; the city for a zone the browser has no name for. */
export function zoneName(tz: string): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longGeneric" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName");
    if (part?.value && !/^GMT/.test(part.value)) return part.value;
  } catch {
    /* older browser */
  }
  return tz.split("/").pop()!.replace(/_/g, " ");
}
