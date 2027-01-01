/**
 * Pure parts of ONUS usage counting (contract: /mnt/project-files/onus-admin/CONTRACT.md, "Write-side tracking").
 * No runtime imports and no window access, so the node test (trackCore.test.mjs) loads this file directly.
 * src/lib/track.ts wires these to the browser and to supabase.rpc('track_events').
 */

export const TRACK_KINDS = ["page_view", "song_play", "radio_listen", "signup", "song_add", "file_add", "like", "share", "search"] as const;
export type TrackKind = (typeof TRACK_KINDS)[number];

/** Optional fields of one event. ids are plain uuids (or a radio channel id); props stay small. */
export interface TrackFields {
  path?: string;
  channel_id?: string;
  song_id?: string;
  ref?: string;
  props?: Record<string, string | number | boolean | null>;
}

/** One row as track_events expects it. */
export interface TrackEvent extends TrackFields {
  kind: TrackKind;
  anon_id: string;
}

export const MAX_BATCH = 25;
export const FLUSH_MS = 10_000;
export const MAX_PATH = 120;
const MAX_PROPS_BYTES = 1000;

/**
 * Words that are real route parts (src/App.tsx), kept as they are. Anything else that looks like an id
 * (a uuid, a number, a long token, a handle after /u/ or /inbox/, a sealed token) becomes ':id'.
 */
const STATIC_WORDS = new Set([
  "explore", "songs", "new", "family", "posts", "playlists", "forum", "chat", "notifications", "recipes", "relays",
  "make", "requests", "collabs", "edit", "find", "rooms", "play", "radio", "me", "song-files", "admin", "lineups",
  "vault", "detective", "seals", "sealed", "u", "followers", "following", "inbox", "settings", "auth", "callback", "app", "welcome", "reset",
  "terms", "privacy", "help", "challenges", "curators", "swap", "versions", "stats", "battles", "radio-hours", "releases", "shoutouts", "mood", "year", "parties", "crews", "scenes", "mentors", "invite", "join", "analytics", "listeners", "moderation", "provenance",
  "users", "errors", "health", "flags", "team", "audit",
]);
/** Segments right after these words are always a person's handle or a private token. */
const ID_AFTER = new Set(["u", "inbox", "sealed"]);
/** Chat rooms and radio channels have short public slugs; keep those, they are not about a person. */
const SLUG_AFTER = new Set(["chat"]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function idLike(seg: string): boolean {
  if (UUID.test(seg)) return true;
  if (/^\d+$/.test(seg)) return true;
  // long tokens: 16+ chars of base64url / hex, or anything mixing many digits and letters
  if (seg.length >= 16 && /^[A-Za-z0-9_-]+$/.test(seg)) return true;
  const digits = (seg.match(/\d/g) ?? []).length;
  if (digits >= 4 && /[a-z]/i.test(seg)) return true;
  return false;
}

/** Route pattern of a pathname: ids and people's handles replaced by ':id', at most 120 characters. */
export function normalizePath(pathname: string): string {
  const raw = String(pathname ?? "").split(/[?#]/)[0] || "/";
  const parts = raw.split("/").filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    let seg = parts[i] ?? "";
    try {
      seg = decodeURIComponent(seg);
    } catch {
      /* keep as is */
    }
    seg = seg.toLowerCase();
    const prev = i > 0 ? (parts[i - 1] ?? "").toLowerCase() : "";
    if (ID_AFTER.has(prev)) out.push(":id");
    else if (SLUG_AFTER.has(prev) && /^[a-z0-9_-]{1,32}$/.test(seg) && !idLike(seg)) out.push(seg);
    else if (STATIC_WORDS.has(seg)) out.push(seg);
    else if (idLike(seg)) out.push(":id");
    else if (/^[a-z][a-z-]{0,23}$/.test(seg)) out.push(seg);
    else out.push(":id");
  }
  const path = `/${out.join("/")}`;
  return path.length > MAX_PATH ? path.slice(0, MAX_PATH) : path;
}

/** Host of a referrer address, or undefined (bad address, same site, or none). */
export function referrerHost(referrer: string | undefined | null, ownHost?: string): string | undefined {
  if (!referrer) return undefined;
  try {
    const host = new URL(referrer).host.toLowerCase();
    if (!host || (ownHost && host === ownHost.toLowerCase())) return undefined;
    return host.slice(0, 120);
  } catch {
    return undefined;
  }
}

/** True when nothing should be sent: Do Not Track is on, or the person switched counts off in Settings. */
export function isOptedOut(env: { doNotTrack?: string | null; noTrack?: string | null }): boolean {
  return env.doNotTrack === "1" || env.noTrack === "1";
}

/** True on a developer's or a test's own computer: nothing it does belongs in the live counts or error list. */
export function isOwnComputer(hostname: string): boolean {
  return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(hostname);
}

const AID_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** A random 22 character url-safe id (about 132 bits). */
export function makeAnonId(random: (n: number) => Uint8Array): string {
  const bytes = random(22);
  let s = "";
  for (let i = 0; i < 22; i++) s += AID_ALPHABET[(bytes[i] ?? 0) & 63];
  return s;
}

export function validAnonId(id: unknown): id is string {
  return typeof id === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(id);
}

/** Drops props that are too big for the server (1 KB), so one bad event does not lose the batch. */
export function cleanFields(fields: TrackFields | undefined): TrackFields {
  const out: TrackFields = {};
  if (!fields) return out;
  if (fields.path) out.path = fields.path.slice(0, MAX_PATH);
  if (fields.channel_id) out.channel_id = String(fields.channel_id).slice(0, 64);
  if (fields.song_id && UUID.test(fields.song_id)) out.song_id = fields.song_id;
  if (fields.ref) out.ref = String(fields.ref).slice(0, 120);
  if (fields.props) {
    try {
      if (JSON.stringify(fields.props).length <= MAX_PROPS_BYTES) out.props = fields.props;
    } catch {
      /* drop */
    }
  }
  return out;
}

export interface QueueDeps {
  /** Sends one batch. Errors and rejections are swallowed. */
  send: (events: TrackEvent[]) => Promise<unknown> | unknown;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

/** A small send queue: flushes every 10 s while something waits, at once at 25, and on demand. */
export class TrackQueue {
  private items: TrackEvent[] = [];
  private timer: unknown = null;
  private deps: QueueDeps;
  constructor(deps: QueueDeps) {
    this.deps = deps;
  }

  get size(): number {
    return this.items.length;
  }

  push(ev: TrackEvent): void {
    this.items.push(ev);
    if (this.items.length >= MAX_BATCH) this.flush();
    else if (this.timer == null) this.timer = this.deps.setTimer(() => this.flush(), FLUSH_MS);
  }

  /** Forget what waits (the person just switched counts off). */
  clear(): void {
    this.items.length = 0;
  }

  flush(): void {
    if (this.timer != null) {
      this.deps.clearTimer(this.timer);
      this.timer = null;
    }
    while (this.items.length) {
      const batch = this.items.splice(0, MAX_BATCH);
      try {
        const r = this.deps.send(batch);
        if (r && typeof (r as Promise<unknown>).then === "function") (r as Promise<unknown>).then(undefined, () => undefined);
      } catch {
        /* dropped on purpose: counts are best effort */
      }
    }
  }
}
