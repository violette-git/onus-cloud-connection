/**
 * Uploaded profile pictures and banners in the ONUS Pages worker (migration 20261227021500_onus_profile_pictures.sql),
 * and song covers (20261227160000_onus_one_box.sql).
 *
 *   GET  /api/picture/<32 hex>.jpg            the picture itself, for anyone: pages, the apps, Discord
 *   POST /api/picture?kind=avatar|banner      a new one: the body is the JPEG the crop screen made; {url}
 *   POST /api/picture/remove?kind=...         takes the caller's own picture off; with &user=<id> a moderator's removal
 *   POST /api/picture?kind=cover&song=<id>    a cover for the caller's own song, a JPEG of exactly 360 x 360; {url, kept}.
 *                                             A song that has a cover keeps it (kept true) unless &replace=1 asks for the new one
 *   POST /api/picture/remove?kind=cover&song=<id>   takes the cover off the caller's song; with &moderate=1 a moderator's removal
 *
 * Files are pics/<hex>.jpg in the same R2 bucket as the song files. Only a plain JPEG of exactly the expected size is
 * taken, and it is written out again without anything hidden in it (jpeg.ts). A replaced or removed picture's file is
 * deleted right away; one that could not be is handed back by the database on the next change and tried again.
 */
import { AUDIO_CACHE, UUID, asUser, dbMessage, fail, hex, json, readCapped, rpc, uploadTicket, whoIs, type R2BucketLike, type RadioConfig, type RadioEnv, type Who } from "../radio/routes";
import { cleanJpeg } from "./jpeg";
import { COVER_SIZE, PICTURE_MAX_BYTES, PICTURE_SIZE, isPictureKind } from "./spec";

const BASE = "/api/picture";
const FILE = /^\/api\/picture\/([0-9a-f]{32})\.jpg$/;
export const PICTURE_KEY = /^pics\/[0-9a-f]{32}\.jpg$/;
const OFF = "Picture uploads are not switched on yet.";
const LATER = "ONUS could not change your picture just now. Try again in a minute.";
const SIGN_IN = "Sign in to change your picture.";
const TOO_BIG = "That picture came out too large. Try another photo.";

export function isPictureApi(pathname: string): boolean {
  return pathname === BASE || pathname.startsWith(`${BASE}/`);
}

export async function handlePicture(request: Request, env: RadioEnv, cfg: RadioConfig): Promise<Response> {
  const url = new URL(request.url);
  const file = url.pathname.match(FILE);
  if (file) {
    if (request.method !== "GET" && request.method !== "HEAD") return fail(405, "Use GET.");
    return env.RADIO ? show(request, env.RADIO, `pics/${file[1]}.jpg`) : fail(503, OFF);
  }
  if (url.pathname !== BASE && url.pathname !== `${BASE}/remove`) return fail(404, "Not found.");
  if (request.method !== "POST") return fail(405, "Use POST.");
  const secret = env.RADIO_UPLOAD_SECRET;
  if (!env.RADIO || !secret || secret.length < 32) return fail(503, OFF);
  const kind = url.searchParams.get("kind");
  if (kind === "cover") return cover(request, url, env.RADIO, secret, cfg);
  if (!isPictureKind(kind)) return fail(400, "Pick the profile picture or the banner.");

  if (url.pathname !== BASE) {
    const user = url.searchParams.get("user");
    if (user !== null && !UUID.test(user)) return fail(400, "Pick whose picture to remove.");
    const who = await whoIs(request, cfg, SIGN_IN);
    if (who instanceof Response) return who;
    let note = "";
    if (user) note = await words(request);
    const res = user
      ? await call(cfg, who, "admin_picture_remove", { p_user: user, p_kind: kind, p_note: note })
      : await call(cfg, who, "profile_picture_clear", { p_kind: kind });
    if (res instanceof Response) return res;
    await sweep(env.RADIO, cfg, who, res);
    return json(200, { removed: true });
  }

  if (Number(request.headers.get("content-length") ?? "0") > PICTURE_MAX_BYTES) return fail(413, TOO_BIG);
  const who = await whoIs(request, cfg, SIGN_IN);
  if (who instanceof Response) return who;
  const body = await readCapped(request, PICTURE_MAX_BYTES);
  if (!body) return fail(413, TOO_BIG);
  const pic = cleanJpeg(body);
  const want = PICTURE_SIZE[kind];
  if (!pic || pic.width !== want.width || pic.height !== want.height) return fail(415, "That file is not a picture ONUS can use. Try another photo.");

  const key = `pics/${hex(crypto.getRandomValues(new Uint8Array(16)))}.jpg`;
  try {
    await env.RADIO.put(key, pic.bytes, { httpMetadata: { contentType: "image/jpeg", cacheControl: AUDIO_CACHE }, customMetadata: { uploader: who.id, kind } });
  } catch {
    return fail(502, LATER);
  }
  const expires = Math.floor(Date.now() / 1000) + 600;
  const ticket = await uploadTicket(secret, [who.id, kind, key, pic.bytes.byteLength, expires], "pic1");
  const res = await call(cfg, who, "profile_picture_set", { p_kind: kind, p_key: key, p_bytes: pic.bytes.byteLength, p_expires: expires, p_ticket: ticket });
  if (res instanceof Response) {
    await env.RADIO.delete(key).catch(() => undefined);
    return res;
  }
  await sweep(env.RADIO, cfg, who, res);
  return json(201, { url: (res as { url?: string }).url });
}

/** Why a moderator removed something: the request's own text. */
const words = async (request: Request): Promise<string> => new TextDecoder().decode((await readCapped(request, 4000)) ?? new Uint8Array(0)).slice(0, 500);

async function cover(request: Request, url: URL, bucket: R2BucketLike, secret: string, cfg: RadioConfig): Promise<Response> {
  const song = (url.searchParams.get("song") ?? "").toLowerCase();
  if (!UUID.test(song)) return fail(400, "Pick the song for this cover.");
  if (url.pathname !== BASE) {
    const who = await whoIs(request, cfg, SIGN_IN);
    if (who instanceof Response) return who;
    const res =
      url.searchParams.get("moderate") === "1"
        ? await call(cfg, who, "admin_cover_remove", { p_song: song, p_note: await words(request) })
        : await call(cfg, who, "song_cover_clear", { p_song: song });
    if (res instanceof Response) return res;
    await sweep(bucket, cfg, who, res, "song_covers_purged");
    return json(200, { removed: true });
  }

  const replace = url.searchParams.get("replace") === "1";
  if (Number(request.headers.get("content-length") ?? "0") > PICTURE_MAX_BYTES) return fail(413, TOO_BIG);
  const who = await whoIs(request, cfg, SIGN_IN);
  if (who instanceof Response) return who;
  // Whose song it is, and whether it has a cover, before anything is stored. The database checks both again.
  try {
    const res = await fetch(`${cfg.supabaseUrl}/rest/v1/songs?id=eq.${song}&select=owner_id,cover_url`, { headers: asUser(cfg, who), signal: AbortSignal.timeout(5000) });
    if (!res.ok) return fail(502, LATER);
    const row = ((await res.json()) as Array<{ owner_id?: string; cover_url?: string | null }>)[0];
    if (!row) return fail(404, "That song was not found on ONUS.");
    if (row.owner_id !== who.id) return fail(403, "You can only add a cover to your own songs.");
    if (row.cover_url && !replace) return json(200, { url: row.cover_url, kept: true });
  } catch {
    return fail(502, LATER);
  }
  const body = await readCapped(request, PICTURE_MAX_BYTES);
  if (!body) return fail(413, TOO_BIG);
  const pic = cleanJpeg(body);
  if (!pic || pic.width !== COVER_SIZE.width || pic.height !== COVER_SIZE.height) return fail(415, "That file is not a cover ONUS can use. Try another picture.");

  const key = `pics/${hex(crypto.getRandomValues(new Uint8Array(16)))}.jpg`;
  try {
    await bucket.put(key, pic.bytes, { httpMetadata: { contentType: "image/jpeg", cacheControl: AUDIO_CACHE }, customMetadata: { uploader: who.id, kind: "cover", song } });
  } catch {
    return fail(502, LATER);
  }
  const expires = Math.floor(Date.now() / 1000) + 600;
  const ticket = await uploadTicket(secret, [who.id, song, key, pic.bytes.byteLength, replace ? "1" : "0", expires], "cover1");
  const res = await call(cfg, who, "song_cover_upload", { p_song: song, p_key: key, p_bytes: pic.bytes.byteLength, p_replace: replace, p_expires: expires, p_ticket: ticket });
  const done = res as { url?: string; kept?: boolean };
  if (res instanceof Response || done.kept) await bucket.delete(key).catch(() => undefined);
  if (res instanceof Response) return res;
  await sweep(bucket, cfg, who, res, "song_covers_purged");
  return json(done.kept ? 200 : 201, { url: done.url, kept: done.kept === true });
}

async function call(cfg: RadioConfig, who: Who, name: string, args: unknown): Promise<unknown> {
  try {
    const res = await rpc(cfg, who, name, args);
    if (res.ok) return res.data;
    if (res.status === 404) return fail(503, OFF);
    return fail(res.status >= 500 ? 502 : res.status === 401 ? 401 : 409, dbMessage(res.data, LATER));
  } catch {
    return fail(502, LATER);
  }
}

/** Deletes the files the database says are out of use, and tells it which ones went. Never fails the change itself. */
async function sweep(bucket: R2BucketLike, cfg: RadioConfig, who: Who, data: unknown, tell = "profile_pictures_purged"): Promise<void> {
  const old = (data as { old?: unknown } | null)?.old;
  const keys = (Array.isArray(old) ? old : []).filter((k): k is string => typeof k === "string" && PICTURE_KEY.test(k)).slice(0, 40);
  const gone = (await Promise.all(keys.map((k) => bucket.delete(k).then(() => k, () => null)))).filter((k): k is string => k !== null);
  if (gone.length) await rpc(cfg, who, tell, { p_keys: gone }).catch(() => undefined);
}

async function show(request: Request, bucket: R2BucketLike, key: string): Promise<Response> {
  const file = request.method === "HEAD" ? null : await bucket.get(key);
  const obj = file ?? (await bucket.head(key));
  if (!obj) return fail(404, "That picture is gone.");
  const headers = new Headers({
    "content-type": "image/jpeg",
    "cache-control": AUDIO_CACHE,
    etag: obj.httpEtag,
    "x-content-type-options": "nosniff",
    "content-security-policy": "default-src 'none'; sandbox",
    "access-control-allow-origin": "*",
    "cross-origin-resource-policy": "cross-origin",
  });
  if (file && request.headers.get("if-none-match") === obj.httpEtag) {
    await file.body.cancel().catch(() => undefined);
    return new Response(null, { status: 304, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(file ? file.body : null, { status: 200, headers });
}
