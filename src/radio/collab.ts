/**
 * Collab room take files in the ONUS Pages worker (all under /collab/, see _routes.json).
 *
 *   POST /collab/take?room=<uuid>&role=<role>[&duration_ms=<n>]
 *        Body: the file's bytes (mp3 or m4a up to 20 MB, wav up to 64 MB). Optional note in the header
 *        X-Take-Note (URI encoded, up to 600 characters). Adds a pending take to an open room.
 *   POST /collab/take-remove?take=<uuid>
 *        The take's author removes a take that is still waiting; its file is deleted from storage.
 *   GET|HEAD /collab/audio/<32 hex>.<mp3|m4a|wav>
 *        Plays a take file. Accepted takes play for everyone. Pending and archived takes play only for
 *        the room owner and the take's author, who send their sign-in in the Authorization header.
 *
 * Files live in the same R2 bucket as the radio (binding RADIO) under collab/. Each stored file is
 * signed with RADIO_UPLOAD_SECRET (the database checks the ticket in collab_take_add_file), so only
 * files checked here can become takes. Without the bucket or the secret these routes answer 503 and
 * link takes keep working.
 */
import { COLLAB_TAKE_KEY, COLLAB_LIMITS, isCollabRole } from "../lib/features/collabLogic";
import { RADIO_MAX_BYTES, RADIO_MIN_BYTES, WAV_MAX_BYTES, maxBytesFor, settleDuration, sniffAudio } from "./audio";
import {
  UUID,
  asUser,
  dbMessage,
  fail,
  hex,
  json,
  readCapped,
  rpc,
  streamObject,
  whoIs,
  type Ctx,
  type R2BucketLike,
  type RadioConfig,
  type RadioEnv,
  type Who,
} from "./routes";

/** Takes are parts of a song (a vocal, a stem), so they may be short: 1 second up to 15 minutes. */
export const TAKE_MIN_MS = 1000;
export const TAKE_MAX_MS = 15 * 60 * 1000;
const TAKE_AUDIO = /^\/collab\/audio\/([0-9a-f]{32})\.(mp3|m4a|wav)$/;
const SIGN_IN = "Sign in to add a take.";
const OFF = "File takes are not switched on yet. You can add a take as a link instead.";

export function isCollabApi(pathname: string): boolean {
  return pathname === "/collab/take" || pathname === "/collab/take-remove" || pathname.startsWith("/collab/audio/");
}

export async function handleCollab(request: Request, env: RadioEnv, ctx: Ctx, cfg: RadioConfig): Promise<Response> {
  const path = new URL(request.url).pathname;
  const method = request.method;
  if (path.startsWith("/collab/audio/")) {
    if (method !== "GET" && method !== "HEAD") return fail(405, "Use GET.");
    if (!env.RADIO) return fail(503, OFF);
    const m = path.match(TAKE_AUDIO);
    if (!m || !m[1] || !m[2]) return fail(404, "No such take.");
    return takeAudio(request, env.RADIO, `collab/${m[1]}.${m[2]}`, m[2], cfg);
  }
  if (path === "/collab/take") {
    if (method !== "POST") return fail(405, "Use POST.");
    if (!env.RADIO || !env.RADIO_UPLOAD_SECRET || env.RADIO_UPLOAD_SECRET.length < 32) return fail(503, OFF);
    return addTake(request, env.RADIO, env.RADIO_UPLOAD_SECRET, cfg);
  }
  if (path === "/collab/take-remove") {
    if (method !== "POST") return fail(405, "Use POST.");
    if (!env.RADIO) return fail(503, OFF);
    return removeTake(request, env.RADIO, cfg);
  }
  void ctx;
  return fail(404, "Not found.");
}

/** HMAC over 'c1|uid|room|role|key|content_type|bytes|duration_ms|expires' (see collab_take_add_file). */
export async function takeTicket(
  secret: string,
  t: { uid: string; room: string; role: string; key: string; type: string; bytes: number; ms: number; expires: number },
): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const msg = ["c1", t.uid, t.room, t.role, t.key, t.type, t.bytes, t.ms, t.expires].join("|");
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)));
}

/** The note header, decoded and trimmed; undefined when it is too long or broken. */
export function readNote(raw: string | null): string | null | undefined {
  if (!raw) return null;
  let note: string;
  try {
    note = decodeURIComponent(raw);
  } catch {
    return undefined;
  }
  note = note.trim();
  if (note.length > COLLAB_LIMITS.takeNote) return undefined;
  return note || null;
}

async function addTake(request: Request, bucket: R2BucketLike, secret: string, cfg: RadioConfig): Promise<Response> {
  const q = new URL(request.url).searchParams;
  const room = (q.get("room") ?? "").toLowerCase();
  if (!UUID.test(room)) return fail(400, "Which room is this take for?");
  const role = q.get("role") ?? "";
  if (!isCollabRole(role)) return fail(400, "Pick what your take is, like Vocalist or Producer.");
  const note = readNote(request.headers.get("x-take-note"));
  if (note === undefined) return fail(400, "Keep the note under 600 characters.");
  const claimed = q.get("duration_ms");
  const clientMs = claimed && /^\d{1,7}$/.test(claimed) ? Number(claimed) : null;
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > WAV_MAX_BYTES) return fail(413, "That file is too big. Send an mp3 or m4a under 20 MB, or a wav under 64 MB.");

  const who = await whoIs(request, cfg, SIGN_IN);
  if (who instanceof Response) return who;

  // the room must exist and be open (read with their own token, so the rooms table's rules apply)
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/collab_rooms?id=eq.${room}&select=id,status`, {
      headers: asUser(cfg, who),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return fail(502, "ONUS could not check that room just now. Try again in a minute.");
    const rows = (await res.json()) as Array<{ status?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return fail(404, "That room was not found.");
    if (rows[0]?.status !== "open") return fail(409, "This room is closed, so it is not taking new takes.");
  } catch {
    return fail(502, "ONUS could not check that room just now. Try again in a minute.");
  }

  const bytes = await readCapped(request, WAV_MAX_BYTES);
  if (!bytes) return fail(413, "That file is too big. Send an mp3 or m4a under 20 MB, or a wav under 64 MB.");
  if (bytes.byteLength < RADIO_MIN_BYTES) return fail(400, "That file is too small to be a take.");
  const info = sniffAudio(bytes);
  if (!info) return fail(415, "That file is not an mp3, m4a or wav. Choose an audio file.");
  if (bytes.byteLength > maxBytesFor(info.type)) {
    return fail(413, info.type === "audio/wav" ? "That wav is over 64 MB. Send a shorter one or an mp3." : `That file is over ${RADIO_MAX_BYTES / 1024 / 1024} MB. Send a smaller one.`);
  }
  const ms = settleDuration(info, clientMs);
  if (ms === null) return fail(422, "ONUS could not tell how long this take is. Try an mp3 copy.");
  if (ms < TAKE_MIN_MS) return fail(422, "Takes need to be at least 1 second long.");
  if (ms > TAKE_MAX_MS) return fail(422, "Takes can be up to 15 minutes long.");

  const key = `collab/${hex(crypto.getRandomValues(new Uint8Array(16)))}.${info.ext}`;
  await bucket.put(key, bytes, {
    httpMetadata: { contentType: info.type, cacheControl: "private, max-age=0" },
    customMetadata: { uploader: who.id, room },
  });
  const expires = Math.floor(Date.now() / 1000) + 600;
  const ticket = await takeTicket(secret, { uid: who.id, room, role, key, type: info.type, bytes: bytes.byteLength, ms, expires });
  let added: { ok: boolean; status: number; data: unknown };
  try {
    added = await rpc(cfg, who, "collab_take_add_file", {
      p_room: room,
      p_role: role,
      p_note: note,
      p_key: key,
      p_content_type: info.type,
      p_bytes: bytes.byteLength,
      p_duration_ms: ms,
      p_expires: expires,
      p_ticket: ticket,
    });
  } catch {
    added = { ok: false, status: 502, data: null };
  }
  if (!added.ok) {
    await bucket.delete(key).catch(() => undefined);
    const status = added.status >= 500 ? 502 : 409;
    return fail(status, dbMessage(added.data, "ONUS could not add your take just now. Try again in a minute."));
  }
  return json(201, { take: added.data, duration_ms: ms });
}

async function removeTake(request: Request, bucket: R2BucketLike, cfg: RadioConfig): Promise<Response> {
  const take = (new URL(request.url).searchParams.get("take") ?? "").toLowerCase();
  if (!UUID.test(take)) return fail(400, "Which take should be removed?");
  const who = await whoIs(request, cfg, "Sign in to remove your take.");
  if (who instanceof Response) return who;
  let res: { ok: boolean; status: number; data: unknown };
  try {
    res = await rpc(cfg, who, "collab_take_withdraw", { p_take: take });
  } catch {
    return fail(502, "ONUS could not reach the room just now. Try again in a minute.");
  }
  if (!res.ok) return fail(res.status >= 500 ? 502 : 403, dbMessage(res.data, "Only your own takes that are still waiting can be removed."));
  const key = res.data;
  if (typeof key === "string" && COLLAB_TAKE_KEY.test(key)) await bucket.delete(key).catch(() => undefined);
  return json(200, { removed: true });
}

/**
 * Who may hear a take file: anyone when the take is accepted (the publishable key sees only accepted
 * takes), the room owner and the author when they send their sign-in (the takes table's own rules).
 */
async function takeAudio(request: Request, bucket: R2BucketLike, key: string, ext: string, cfg: RadioConfig): Promise<Response> {
  const auth = request.headers.get("authorization");
  let who: Who | null = null;
  if (auth) {
    const w = await whoIs(request, cfg, "Sign in to hear this take.");
    if (w instanceof Response) return w;
    who = w;
  }
  let status: string | null = null;
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/collab_takes?r2_key=eq.${encodeURIComponent(key)}&select=status`, {
      headers: who ? asUser(cfg, who) : { apikey: cfg.supabaseKey, accept: "application/json" },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return fail(502, "ONUS could not check this take just now. Try again in a minute.");
    const rows = (await res.json()) as Array<{ status?: string }>;
    status = Array.isArray(rows) && rows[0]?.status ? rows[0].status : null;
  } catch {
    return fail(502, "ONUS could not check this take just now. Try again in a minute.");
  }
  if (!status) return fail(404, "This take is not available.");
  // Accepted takes may be cached a little while; private ones never leave the browser's own copy.
  const cache = status === "accepted" && !who ? "public, max-age=300" : "private, no-store";
  const res = await streamObject(request, bucket, key, ext, cache);
  if (who) res.headers.set("vary", "authorization");
  return res;
}
