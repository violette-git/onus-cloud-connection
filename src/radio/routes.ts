/**
 * ONUS Radio routes in the ONUS Pages worker (all under /radio/, see _routes.json).
 *
 *   GET  /radio/status          is the transmitter on? {on, uploads} (503 when storage is not connected)
 *   POST /radio/upload          a creator sends one of their ONUS songs as an audio file
 *   GET  /radio/audio/<key>     stream a track from R2, with HTTP Range support (HEAD too)
 *   POST /radio/remove          the uploader removes their song file (and its car copy); the files are deleted
 *   POST /radio/song-file       a creator adds the audio file to one of their ONUS songs (any tool but Udio),
 *                               with an optional smaller car copy, in one request (see songFile below); then a
 *                               best-effort content credential check runs in the background (provenance.ts).
 *                               `held` in the answer says why a file waits for an ONUS admin, or null (addFile below)
 *   GET  /radio/lyrics?suno=id  the lyrics on a public Suno song page, to fill the lyrics box (see lyrics.ts)
 *   GET  /radio/levels/<song>   how loud a song is at every moment, for the visualizer (see levels.ts)
 *   GET  /radio/host-break      what the AI hosts say around the current or next clock song (see hosts.ts)
 *   GET  /radio/host-sample     one fixed line in any of the host voices, for the owner's voice picker
 *
 * Storage is the R2 binding RADIO (bucket onus-radio). Without it every route answers 503 with a
 * plain message and the page shows the station as off the air; the rest of the site is untouched.
 * RADIO_UPLOAD_SECRET (a Pages secret, the same value as radio_private.settings.upload_secret in the
 * database) signs each stored file, so only files checked here can become radio tracks.
 *
 * The host voices are free: recorded ahead, or spoken by Workers AI (binding AI) inside its free daily
 * allowance (capped by HOSTS_MAX_CHARS_PER_DAY).
 */
import { handleCall, isCallPath } from "./calls";
import { handleLevels } from "./levels";
import { handleLyrics } from "./lyrics";
import { handleHostBreak, handleHostSample, hostsStatus, type HostsEnv } from "./hosts";
import { RADIO_MAX_BYTES, RADIO_MAX_MS, RADIO_MIN_BYTES, RADIO_MIN_MS, WAV_MAX_BYTES, maxBytesFor, settleDuration, sniffAudio } from "./audio";
import { runProvenance } from "./provenance";
import { sunoClaims } from "./tags";
import { toolInfo, type ToolId } from "../lib/tools";

/** For the tests. */
export { forgetHosts } from "./hosts";

export interface R2ObjectLike {
  key: string;
  size: number;
  httpEtag: string;
  httpMetadata?: { contentType?: string };
}
export interface R2ObjectBodyLike extends R2ObjectLike {
  body: ReadableStream<Uint8Array>;
}
export type R2RangeLike = { offset: number; length?: number } | { suffix: number };
export interface R2BucketLike {
  get(key: string, options?: { range?: R2RangeLike }): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<R2ObjectLike | null>;
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string }; customMetadata?: Record<string, string> },
  ): Promise<unknown>;
  delete(key: string): Promise<void>;
}
export interface RadioEnv extends HostsEnv {
  RADIO?: R2BucketLike;
  RADIO_UPLOAD_SECRET?: string;
  /** ElevenLabs API key with the watermark permission, for the Eleven Music content credential check. Optional. */
  ELEVENLABS_PROVENANCE_KEY?: string;
  /**
   * "1" switches on Suno's content credential check for Suno song files. Off by default: the check sends
   * Suno the public ONUS link of each Suno song file, and the owner has not decided on that yet.
   */
  SUNO_C2PA_CHECK?: string;
}
export interface RadioConfig {
  supabaseUrl: string;
  supabaseKey: string;
}
export interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}
interface EdgeCache {
  match(req: Request | string): Promise<Response | undefined>;
  put(req: Request | string, res: Response): Promise<void>;
}

const AUDIO_PATH = /^\/radio\/audio\/([0-9a-f]{32})\.(mp3|m4a|wav)$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const AUDIO_CACHE = "public, max-age=31536000, immutable";
/** The smaller copy for phones and cars (about 128 kbps MP3): 10 minutes at 160 kbps is 12 MB. */
export const CAR_MAX_BYTES = 12 * 1024 * 1024;
/** Song files: mp3 and m4a up to 20 MB, wav up to 64 MB (a wav always comes with its car copy). */
const TOO_BIG = "That file is too big. Song files can be an mp3 or m4a up to 20 MB, or a wav up to 64 MB.";
/** How far the car copy's length may be from the original's (ms), beyond 3 percent. */
const CAR_LENGTH_SLACK_MS = 3000;
/** How long the worker remembers that a track may be played (hidden ones stop within this time). */
const STATUS_TTL = 60;

export const OFF_AIR = "The radio is off the air right now. Its storage is not connected yet.";

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...extra },
  });
}
export const fail = (status: number, error: string) => json(status, { error });

function edgeCache(): EdgeCache | null {
  const c = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches;
  return c?.default ?? null;
}

/** True for paths this module answers; other /radio/* paths (like the /radio page) are the app's. */
export function isRadioApi(pathname: string): boolean {
  return (
    pathname === "/radio/status" ||
    pathname === "/radio/upload" ||
    pathname === "/radio/song-file" ||
    pathname === "/radio/remove" ||
    pathname === "/radio/lyrics" ||
    isCallPath(pathname) ||
    pathname === "/radio/host-break" ||
    pathname === "/radio/host-sample" ||
    pathname.startsWith("/radio/levels/") ||
    pathname.startsWith("/radio/audio/")
  );
}

export async function handleRadio(request: Request, env: RadioEnv, ctx: Ctx, cfg: RadioConfig): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  // Lyrics need no storage, so they work while the station is off the air.
  if (path === "/radio/lyrics") return handleLyrics(request, ctx);
  if (path.startsWith("/radio/levels/")) return handleLevels(request);
  if (path === "/radio/host-break") return handleHostBreak(request, env, ctx, cfg);
  if (path === "/radio/host-sample") return handleHostSample(request, env);
  if (path === "/radio/status") {
    if (method !== "GET" && method !== "HEAD") return fail(405, "Use GET.");
    const hosts = await hostsStatus(env, cfg);
    if (!env.RADIO) return json(503, { on: false, uploads: false, hosts, error: OFF_AIR });
    return json(200, { on: true, uploads: Boolean(env.RADIO_UPLOAD_SECRET && env.RADIO_UPLOAD_SECRET.length >= 32), hosts });
  }
  if (path.startsWith("/radio/audio/")) {
    if (method !== "GET" && method !== "HEAD") return fail(405, "Use GET.");
    if (!env.RADIO) return fail(503, OFF_AIR);
    const m = path.match(AUDIO_PATH);
    if (!m || !m[1] || !m[2]) return fail(404, "No such track.");
    return audio(request, env.RADIO, `radio/${m[1]}.${m[2]}`, m[2], ctx, cfg);
  }
  if (isCallPath(path)) return env.RADIO ? handleCall(request, env.RADIO, env.RADIO_UPLOAD_SECRET, cfg, ctx) : fail(503, OFF_AIR);
  if (path === "/radio/upload") {
    if (method !== "POST") return fail(405, "Use POST.");
    if (!env.RADIO) return fail(503, OFF_AIR);
    if (!env.RADIO_UPLOAD_SECRET || env.RADIO_UPLOAD_SECRET.length < 32) return fail(503, "Radio uploads are not switched on yet.");
    return upload(request, env.RADIO, env.RADIO_UPLOAD_SECRET, cfg);
  }
  if (path === "/radio/song-file") {
    if (method !== "POST") return fail(405, "Use POST.");
    if (!env.RADIO) return fail(503, OFF_AIR);
    if (!env.RADIO_UPLOAD_SECRET || env.RADIO_UPLOAD_SECRET.length < 32) return fail(503, "Song files are not switched on yet.");
    return songFile(request, env.RADIO, env.RADIO_UPLOAD_SECRET, cfg, ctx, env);
  }
  if (path === "/radio/remove") {
    if (method !== "POST") return fail(405, "Use POST.");
    if (!env.RADIO) return fail(503, OFF_AIR);
    return remove(request, env.RADIO, cfg);
  }
  return fail(404, "Not found.");
}

/* ------------------------------------------------------------------ audio */

type ByteRange = { start: number; end?: number } | { suffix: number };

/** One byte range from a Range header; null for none or a form we ignore (the whole file is sent); "bad" for unsatisfiable syntax. */
export function parseRange(header: string | null): ByteRange | null | "bad" {
  if (!header) return null;
  const m = header.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!m) return header.includes(",") || !header.startsWith("bytes=") ? null : "bad";
  const [, a, b] = m;
  if (a === "" && b === "") return "bad";
  if (a === "") {
    const n = Number(b);
    return n > 0 ? { suffix: n } : "bad";
  }
  const start = Number(a);
  if (b === "") return { start };
  const end = Number(b);
  return end >= start ? { start, end } : "bad";
}

async function playable(key: string, origin: string, ctx: Ctx, cfg: RadioConfig): Promise<boolean> {
  const cache = edgeCache();
  const ck = `${origin}/__radio-status/v2/${encodeURIComponent(key)}`;
  try {
    const hit = await cache?.match(ck);
    if (hit) return (await hit.text()) === "1";
  } catch {
    /* ask the database */
  }
  let ok = true;
  try {
    // the original or its car copy; active files play whether or not they are on the radio
    const or = `(r2_key.eq."${key}",car_r2_key.eq."${key}")`;
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/radio_tracks?or=${encodeURIComponent(or)}&select=status`, {
      headers: { apikey: cfg.supabaseKey, accept: "application/json" },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return true; // the database is unreachable: R2 still only holds files that were sent in
    const rows = (await res.json()) as Array<{ status?: string }>;
    ok = Array.isArray(rows) && rows.some((r) => r.status === "active");
  } catch {
    return true;
  }
  if (cache) {
    ctx.waitUntil(
      cache.put(ck, new Response(ok ? "1" : "0", { headers: { "cache-control": `public, max-age=${STATUS_TTL}` } })).catch(() => undefined),
    );
  }
  return ok;
}

async function audio(request: Request, bucket: R2BucketLike, key: string, ext: string, ctx: Ctx, cfg: RadioConfig): Promise<Response> {
  const origin = new URL(request.url).origin;
  // The file is opened while the database says whether it may play: a listener waits for the slower of the two, not for both.
  const file = streamObject(request, bucket, key, ext);
  file.catch(() => undefined);
  if (!(await playable(key, origin, ctx, cfg))) {
    void file.then((r) => r.body?.cancel()).catch(() => undefined);
    return fail(404, "This song file is not available.");
  }
  return file;
}

/** Send one stored audio file, with Range, HEAD and If-None-Match support. Also used by the collab take audio route. */
export async function streamObject(request: Request, bucket: R2BucketLike, key: string, ext: string, cacheControl = AUDIO_CACHE): Promise<Response> {
  const range = parseRange(request.headers.get("range"));
  const base = (obj: R2ObjectLike): Headers =>
    new Headers({
      "content-type": obj.httpMetadata?.contentType ?? (ext === "mp3" ? "audio/mpeg" : ext === "wav" ? "audio/wav" : "audio/mp4"),
      "accept-ranges": "bytes",
      "cache-control": cacheControl,
      etag: obj.httpEtag,
      "x-content-type-options": "nosniff",
    });

  if (request.method === "HEAD") {
    const obj = await bucket.head(key);
    if (!obj) return fail(404, "No such track.");
    const h = base(obj);
    h.set("content-length", String(obj.size));
    return new Response(null, { status: 200, headers: h });
  }
  const inm = request.headers.get("if-none-match");
  if (range === "bad") {
    const obj = await bucket.head(key);
    if (!obj) return fail(404, "No such track.");
    const h = base(obj);
    h.set("content-range", `bytes */${obj.size}`);
    return new Response(null, { status: 416, headers: h });
  }
  let r2Range: R2RangeLike | undefined;
  if (range && "suffix" in range) r2Range = { suffix: range.suffix };
  else if (range) r2Range = range.end === undefined ? { offset: range.start } : { offset: range.start, length: range.end - range.start + 1 };

  let obj: R2ObjectBodyLike | null;
  try {
    obj = await bucket.get(key, r2Range ? { range: r2Range } : undefined);
  } catch {
    // R2 refuses a range that starts past the end
    const head = await bucket.head(key);
    if (!head) return fail(404, "No such track.");
    const h = base(head);
    h.set("content-range", `bytes */${head.size}`);
    return new Response(null, { status: 416, headers: h });
  }
  if (!obj) return fail(404, "No such track.");
  const h = base(obj);
  if (!range) {
    if (inm && inm === obj.httpEtag) {
      await obj.body.cancel().catch(() => undefined);
      return new Response(null, { status: 304, headers: h });
    }
    h.set("content-length", String(obj.size));
    return new Response(obj.body, { status: 200, headers: h });
  }
  const total = obj.size;
  const start = "suffix" in range ? Math.max(0, total - range.suffix) : range.start;
  const end = "suffix" in range ? total - 1 : Math.min(range.end ?? total - 1, total - 1);
  if (start >= total || end < start) {
    await obj.body.cancel().catch(() => undefined);
    h.set("content-range", `bytes */${total}`);
    return new Response(null, { status: 416, headers: h });
  }
  h.set("content-range", `bytes ${start}-${end}/${total}`);
  h.set("content-length", String(end - start + 1));
  return new Response(obj.body, { status: 206, headers: h });
}

/* ------------------------------------------------------------------ upload */

export interface Who {
  id: string;
  token: string;
}

export async function whoIs(request: Request, cfg: RadioConfig, signIn = "Sign in to send a song to the radio."): Promise<Who | Response> {
  const auth = request.headers.get("authorization") ?? "";
  const m = auth.match(/^Bearer ([A-Za-z0-9._-]{20,4096})$/);
  if (!m || !m[1]) return fail(401, signIn);
  try {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/user`, {
      headers: { apikey: cfg.supabaseKey, authorization: `Bearer ${m[1]}`, accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (res.status === 401 || res.status === 403) return fail(401, "Your sign-in has expired. Sign in again and try once more.");
    if (!res.ok) return fail(502, "ONUS could not check your sign-in just now. Try again in a minute.");
    const user = (await res.json()) as { id?: string };
    if (!user.id || !UUID.test(user.id)) return fail(401, signIn);
    return { id: user.id, token: m[1] };
  } catch {
    return fail(502, "ONUS could not check your sign-in just now. Try again in a minute.");
  }
}

export function asUser(cfg: RadioConfig, who: Who, extra: Record<string, string> = {}): Record<string, string> {
  return { apikey: cfg.supabaseKey, authorization: `Bearer ${who.token}`, accept: "application/json", ...extra };
}

export async function rpc(cfg: RadioConfig, who: Who, name: string, args: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: asUser(cfg, who, { "content-type": "application/json" }),
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

/** The database's own words for a refused call, when it raised one of its plain messages. */
export function dbMessage(data: unknown, fallback: string): string {
  const msg = (data as { message?: unknown } | null)?.message;
  return typeof msg === "string" && msg.length > 0 && msg.length < 200 && !/[<>]/.test(msg) ? msg.replace(/\.?$/, ".") : fallback;
}

export async function readCapped(request: Request, cap: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  // With a declared length, fill one buffer as the bytes arrive, so a large WAV is held in memory once.
  const declared = Number(request.headers.get("content-length") ?? "");
  if (Number.isInteger(declared) && declared > 0 && declared <= cap) {
    const buf = new Uint8Array(declared);
    let filled = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (filled + value.byteLength > declared) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      buf.set(value, filled);
      filled += value.byteLength;
    }
    return filled === declared ? buf : buf.subarray(0, filled);
  }
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.byteLength;
  }
  return out;
}

export function hex(buf: ArrayBuffer | Uint8Array): string {
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** `sort` says what the ticket is for ("v1" a radio track, "pic1" a profile picture), so one never passes for another. */
export async function uploadTicket(secret: string, parts: Array<string | number>, sort = "v1"): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode([sort, ...parts].join("|"))));
}

async function upload(request: Request, bucket: R2BucketLike, secret: string, cfg: RadioConfig): Promise<Response> {
  const url = new URL(request.url);
  const song = (url.searchParams.get("song") ?? "").toLowerCase();
  if (!UUID.test(song)) return fail(400, "Pick one of your ONUS songs first.");
  if (url.searchParams.get("rights") !== "1") return fail(400, "Confirm the song is yours to share before sending it.");
  const claimed = url.searchParams.get("duration_ms");
  const clientMs = claimed && /^\d{1,7}$/.test(claimed) ? Number(claimed) : null;
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > RADIO_MAX_BYTES) return fail(413, "That file is over 20 MB. Send a smaller mp3 or m4a.");

  const who = await whoIs(request, cfg);
  if (who instanceof Response) return who;

  // the song must be one of theirs (checked with their own token, so the songs table's rules apply)
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/songs?id=eq.${song}&select=id,owner_id`, {
      headers: asUser(cfg, who),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return fail(502, "ONUS could not check that song just now. Try again in a minute.");
    const rows = (await res.json()) as Array<{ owner_id?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return fail(404, "That song was not found on ONUS.");
    if (rows[0]?.owner_id !== who.id) return fail(403, "You can only send your own ONUS songs to the radio.");
  } catch {
    return fail(502, "ONUS could not check that song just now. Try again in a minute.");
  }

  try {
    const allowance = await rpc(cfg, who, "radio_upload_allowance", {});
    if (!allowance.ok) return fail(allowance.status === 404 ? 503 : 502, allowance.status === 404 ? "The radio is not set up on ONUS yet." : "ONUS could not check your uploads just now.");
    if (typeof allowance.data === "number" && allowance.data <= 0) return fail(429, "You can send 5 songs a day to the radio. Try again tomorrow.");
  } catch {
    return fail(502, "ONUS could not check your uploads just now.");
  }

  const bytes = await readCapped(request, RADIO_MAX_BYTES);
  if (!bytes) return fail(413, "That file is over 20 MB. Send a smaller mp3 or m4a.");
  if (bytes.byteLength < RADIO_MIN_BYTES) return fail(400, "That file is too small to be a song.");
  const info = sniffAudio(bytes);
  if (!info) return fail(415, "That file is not an mp3 or m4a song. Download the audio from the tool you made the song with and send that file.");
  if (info.type === "audio/wav") return fail(415, "Send an mp3 or m4a here. A wav file is too large for this upload; choose the MP3 Audio download. To add a WAV, use the song file box on your song's page.");
  const ms = settleDuration(info, clientMs);
  if (ms === null) return fail(422, "ONUS could not tell how long this song is. Try an mp3 download of the song.");
  if (ms < RADIO_MIN_MS) return fail(422, "Radio songs need to be at least 30 seconds long.");
  if (ms > RADIO_MAX_MS) return fail(422, "Radio songs can be up to 10 minutes long.");

  const id = hex(crypto.getRandomValues(new Uint8Array(16)));
  const key = `radio/${id}.${info.ext}`;
  await bucket.put(key, bytes, {
    httpMetadata: { contentType: info.type, cacheControl: AUDIO_CACHE },
    customMetadata: { uploader: who.id, song },
  });
  const expires = Math.floor(Date.now() / 1000) + 600;
  const ticket = await uploadTicket(secret, [who.id, song, key, info.type, bytes.byteLength, ms, expires]);
  const file: SongFileTicket = { uid: who.id, song, key, type: info.type, bytes: bytes.byteLength, ms, carKey: null, carBytes: null, explicit: false, onRadio: true, expires };
  let added: { ok: boolean; status: number; data: unknown };
  try {
    added = await addChecked(cfg, who, secret, file, bytes);
    if (added.status === 404) added = await rpc(cfg, who, "radio_add_track", {
      p_song: song,
      p_key: key,
      p_content_type: info.type,
      p_bytes: bytes.byteLength,
      p_duration_ms: ms,
      p_rights: true,
      p_expires: expires,
      p_ticket: ticket,
    });
  } catch {
    added = { ok: false, status: 502, data: null };
  }
  if (!added.ok) {
    await bucket.delete(key).catch(() => undefined);
    const status = added.status >= 500 ? 502 : 409;
    return fail(status, dbMessage(added.data, "ONUS could not add the song to the radio just now. Try again in a minute."));
  }
  return json(201, { track: added.data, duration_ms: ms, held: heldReason(added.data) });
}

async function remove(request: Request, bucket: R2BucketLike, cfg: RadioConfig): Promise<Response> {
  let track = "";
  try {
    const body = (await request.json()) as { track_id?: unknown };
    track = typeof body.track_id === "string" ? body.track_id : "";
  } catch {
    /* checked below */
  }
  if (!UUID.test(track)) return fail(400, "Which song file should be removed?");
  const who = await whoIs(request, cfg);
  if (who instanceof Response) return who;
  let res: { ok: boolean; status: number; data: unknown };
  try {
    res = await rpc(cfg, who, "song_file_remove", { p_track: track });
    // before the song files migration: the radio's own remove
    if (res.status === 404) res = await rpc(cfg, who, "radio_remove_track", { p_track: track });
  } catch {
    return fail(502, "ONUS could not reach the song files just now. Try again in a minute.");
  }
  if (!res.ok) return fail(res.status >= 500 ? 502 : 403, dbMessage(res.data, "Only the person who added a song file can remove it."));
  const keys = (Array.isArray(res.data) ? res.data : [res.data]).filter(
    (k): k is string => typeof k === "string" && /^radio\/[0-9a-f]{32}\.(mp3|m4a|wav)$/.test(k),
  );
  await Promise.all(keys.map((k) => bucket.delete(k).catch(() => undefined)));
  return json(200, { removed: true });
}

/* ------------------------------------------------------------------ song files */

/**
 * POST /radio/song-file?song=<uuid>&rights=1&explicit=0|1&radio=0|1&split=<n>[&duration_ms=<n>]
 * Body: the original file's bytes, then (when split is less than the body's length) the car copy's bytes.
 * Both are checked by their own bytes; the car copy must be an MP3 about as long as the original.
 * The ticket the database checks covers every key, size and switch, so nothing can be changed after the check.
 */
async function songFile(request: Request, bucket: R2BucketLike, secret: string, cfg: RadioConfig, ctx: Ctx, env: RadioEnv): Promise<Response> {
  const url = new URL(request.url);
  const q = url.searchParams;
  const song = (q.get("song") ?? "").toLowerCase();
  if (!UUID.test(song)) return fail(400, "Pick one of your ONUS songs first.");
  if (q.get("rights") !== "1") return fail(400, "Confirm the song is yours to share before adding the file.");
  const explicit = q.get("explicit");
  const onRadio = q.get("radio");
  if ((explicit !== "0" && explicit !== "1") || (onRadio !== "0" && onRadio !== "1")) return fail(400, "Say whether the song has explicit lyrics and whether it plays on the radio.");
  const splitRaw = q.get("split") ?? "";
  if (!/^\d{1,9}$/.test(splitRaw)) return fail(400, "The upload was not put together right. Reload the page and try again.");
  const split = Number(splitRaw);
  const claimed = q.get("duration_ms");
  const clientMs = claimed && /^\d{1,7}$/.test(claimed) ? Number(claimed) : null;
  const cap = WAV_MAX_BYTES + CAR_MAX_BYTES;
  const length = Number(request.headers.get("content-length") ?? "0");
  if (split > WAV_MAX_BYTES) return fail(413, TOO_BIG);
  if (length > cap) return fail(413, TOO_BIG);

  const who = await whoIs(request, cfg);
  if (who instanceof Response) return who;

  const owned = await ownSongTool(cfg, who, song);
  if (owned instanceof Response) return owned;
  const tool = owned;
  if (toolInfo(tool).linkOnly) {
    return fail(409, `${toolInfo(tool).label} songs are links on ONUS, so they can't have a song file. People open them on the tool's own site.`);
  }

  try {
    const allowance = await rpc(cfg, who, "song_file_allowance", {});
    if (!allowance.ok) return fail(allowance.status === 404 ? 503 : 502, allowance.status === 404 ? "Song files are not set up on ONUS yet." : "ONUS could not check your uploads just now.");
    if (typeof allowance.data === "number" && allowance.data <= 0) return fail(429, "You can add 20 song files a day. Try again tomorrow.");
  } catch {
    return fail(502, "ONUS could not check your uploads just now.");
  }

  const body = await readCapped(request, cap);
  if (!body) return fail(413, TOO_BIG);
  if (split > body.byteLength) return fail(400, "The upload was cut short. Check your connection and try again.");
  const bytes = body.subarray(0, split);
  const car = split < body.byteLength ? body.subarray(split) : null;
  if (bytes.byteLength < RADIO_MIN_BYTES) return fail(400, "That file is too small to be a song.");
  const info = sniffAudio(bytes);
  if (!info) return fail(415, `That file is not an mp3, m4a or wav song. ${downloadHint(tool)}`);
  if (bytes.byteLength > maxBytesFor(info.type)) return fail(413, TOO_BIG);
  if (info.type === "audio/wav" && !car) {
    return fail(422, "A WAV file needs the smaller copy for phones and cars, and this browser could not make it. Try another browser, or choose the mp3 download.");
  }
  const ms = settleDuration(info, clientMs);
  if (ms === null) return fail(422, `ONUS could not tell how long this song is. Try the mp3 download${tool === "other" ? "" : ` from ${toolInfo(tool).label}`}.`);
  if (ms < RADIO_MIN_MS) return fail(422, "Song files need to be at least 30 seconds long.");
  if (ms > RADIO_MAX_MS) return fail(422, "Song files can be up to 10 minutes long.");

  if (car) {
    if (car.byteLength > CAR_MAX_BYTES || car.byteLength < RADIO_MIN_BYTES) return fail(422, "The smaller copy for phones and cars did not come out right. Try again.");
    const carInfo = sniffAudio(car);
    if (!carInfo || carInfo.type !== "audio/mpeg") return fail(422, "The smaller copy for phones and cars did not come out right. Try again.");
    const carMs = settleDuration(carInfo, ms);
    if (carMs === null || Math.abs(carMs - ms) > Math.max(CAR_LENGTH_SLACK_MS, ms * 0.03)) {
      return fail(422, "The smaller copy for phones and cars is not the same length as the song. Try again.");
    }
  }

  const key = `radio/${hex(crypto.getRandomValues(new Uint8Array(16)))}.${info.ext}`;
  const carKey = car ? `radio/${hex(crypto.getRandomValues(new Uint8Array(16)))}.mp3` : null;
  const meta = { uploader: who.id, song };
  await bucket.put(key, bytes, { httpMetadata: { contentType: info.type, cacheControl: AUDIO_CACHE }, customMetadata: meta });
  if (car && carKey) {
    try {
      await bucket.put(carKey, car, { httpMetadata: { contentType: "audio/mpeg", cacheControl: AUDIO_CACHE }, customMetadata: { ...meta, copy: "car" } });
    } catch {
      await bucket.delete(key).catch(() => undefined);
      return fail(502, "ONUS could not store the file just now. Try again in a minute.");
    }
  }
  const expires = Math.floor(Date.now() / 1000) + 600;
  const carBytes = car ? car.byteLength : null;
  const file: SongFileTicket = { uid: who.id, song, key, type: info.type, bytes: bytes.byteLength, ms, carKey, carBytes, explicit: explicit === "1", onRadio: onRadio === "1", expires };
  let added: { ok: boolean; status: number; data: unknown };
  try {
    added = await addChecked(cfg, who, secret, file, bytes);
    // before the one box migration: the same without the check
    if (added.status === 404) added = await rpc(cfg, who, "song_file_add", { ...addArgs(file), p_ticket: await songFileTicket(secret, file) });
  } catch {
    added = { ok: false, status: 502, data: null };
  }
  if (!added.ok) {
    await bucket.delete(key).catch(() => undefined);
    if (carKey) await bucket.delete(carKey).catch(() => undefined);
    const status = added.status >= 500 ? 502 : 409;
    return fail(status, dbMessage(added.data, "ONUS could not add the file just now. Try again in a minute."));
  }
  const held = heldReason(added.data);
  // A file that waits is not public yet, so nobody else is asked to look at it.
  const checker = held ? null : provenanceChecker(toolInfo(tool).provenance, env);
  if (checker) {
    const origin = new URL(request.url).origin;
    ctx.waitUntil(
      runProvenance(
        { source: checker, uid: who.id, song, fileUrl: `${origin}/${key.replace(/^radio\//, "radio/audio/")}`, bytes, type: info.type, ms },
        secret,
        { eleven: env.ELEVENLABS_PROVENANCE_KEY },
        async (args) => {
          try {
            return (await rpc(cfg, who, "song_provenance_set", args)).ok;
          } catch {
            return false;
          }
        },
      ),
    );
  }
  return json(201, {
    track: added.data,
    duration_ms: ms,
    car_copy: Boolean(carKey),
    tool,
    rights_note: toolInfo(tool).rightsNote,
    checking: Boolean(checker),
    held,
  });
}

/** Why a new file waits for an ONUS admin before it plays anywhere (radio_tracks.held_reason), or null when it does not. */
export type HeldReason = "other_name" | "name_taken" | "same_song";
function heldReason(row: unknown): HeldReason | null {
  const why = (row as { held_reason?: unknown } | null)?.held_reason;
  return why === "other_name" || why === "name_taken" || why === "same_song" ? why : null;
}

function addArgs(t: SongFileTicket): Record<string, unknown> {
  return {
    p_song: t.song,
    p_key: t.key,
    p_content_type: t.type,
    p_bytes: t.bytes,
    p_duration_ms: t.ms,
    p_car_key: t.carKey,
    p_car_bytes: t.carBytes,
    p_explicit: t.explicit,
    p_on_radio: t.onRadio,
    p_rights: true,
    p_expires: t.expires,
  };
}

/**
 * Adds a stored file together with the Suno name and song id read here from its own bytes. Both are in the ticket, so
 * the database compares what the file says, not what a browser says it says (song_file_add_checked).
 */
async function addChecked(cfg: RadioConfig, who: Who, secret: string, file: SongFileTicket, bytes: Uint8Array): Promise<{ ok: boolean; status: number; data: unknown }> {
  const { name, sunoId } = await sunoClaims(bytes);
  const ticket = await uploadTicket(secret, [...ticketParts(file), sunoId ?? "", name ?? ""], "v3");
  return rpc(cfg, who, "song_file_add_checked", { ...addArgs(file), p_suno_id: sunoId, p_suno_name: name, p_ticket: ticket });
}

/**
 * Which content credential check runs for a new file, or null for none. Suno's runs only when the Pages
 * variable SUNO_C2PA_CHECK is "1"; ElevenLabs' only when ELEVENLABS_PROVENANCE_KEY is set.
 */
export function provenanceChecker(
  checker: "suno_c2pa" | "eleven_watermark" | null,
  env: Pick<RadioEnv, "SUNO_C2PA_CHECK" | "ELEVENLABS_PROVENANCE_KEY">,
): "suno_c2pa" | "eleven_watermark" | null {
  if (checker === "suno_c2pa") return env.SUNO_C2PA_CHECK === "1" ? checker : null;
  if (checker === "eleven_watermark") return env.ELEVENLABS_PROVENANCE_KEY ? checker : null;
  return null;
}

/** What to tell someone whose file was not a song file, in their tool's words. */
export function downloadHint(tool: ToolId): string {
  if (tool === "suno") return "Download the audio from your song on Suno and choose that file.";
  if (tool === "other") return "Choose the song's mp3 or m4a file.";
  return `Choose the mp3 or m4a you downloaded from ${toolInfo(tool).label}.`;
}

/**
 * The song must be one of theirs (checked with their own token, so the songs table's rules apply).
 * Returns its tool. Before the multi-tool migration there is no made_with column: every song is Suno.
 */
async function ownSongTool(cfg: RadioConfig, who: Who, song: string): Promise<ToolId | Response> {
  const look = (cols: string) =>
    fetch(`${cfg.supabaseUrl}/rest/v1/songs?id=eq.${song}&select=${cols}`, { headers: asUser(cfg, who), signal: AbortSignal.timeout(5000) });
  try {
    let res = await look("id,owner_id,made_with");
    if (res.status === 400) res = await look("id,owner_id");
    if (!res.ok) return fail(502, "ONUS could not check that song just now. Try again in a minute.");
    const rows = (await res.json()) as Array<{ owner_id?: string; made_with?: string | null }>;
    if (!Array.isArray(rows) || rows.length === 0) return fail(404, "That song was not found on ONUS.");
    if (rows[0]?.owner_id !== who.id) return fail(403, "You can only add files to your own ONUS songs.");
    return toolInfo(rows[0]?.made_with ?? "suno").id;
  } catch {
    return fail(502, "ONUS could not check that song just now. Try again in a minute.");
  }
}

export interface SongFileTicket {
  uid: string;
  song: string;
  key: string;
  type: string;
  bytes: number;
  ms: number;
  carKey: string | null;
  carBytes: number | null;
  explicit: boolean;
  onRadio: boolean;
  expires: number;
}

/** HMAC over 'v2|uid|song|key|type|bytes|ms|car_key|car_bytes|explicit|on_radio|expires' (see song_file_add). */
export async function songFileTicket(secret: string, t: SongFileTicket): Promise<string> {
  return uploadTicket(secret, ticketParts(t), "v2");
}

const ticketParts = (t: SongFileTicket): Array<string | number> => [t.uid, t.song, t.key, t.type, t.bytes, t.ms, t.carKey ?? "", t.carBytes ?? "", t.explicit ? "1" : "0", t.onRadio ? "1" : "0", t.expires];
