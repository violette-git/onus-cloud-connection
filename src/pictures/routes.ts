/**
 * Uploaded profile pictures and banners in the ONUS Pages worker (migration 20261227021500_onus_profile_pictures.sql).
 *
 *   GET  /api/picture/<32 hex>.jpg            the picture itself, for anyone: pages, the apps, Discord
 *   POST /api/picture?kind=avatar|banner      a new one: the body is the JPEG the crop screen made; {url}
 *   POST /api/picture/remove?kind=...         takes the caller's own picture off; with &user=<id> a moderator's removal
 *
 * Files are pics/<hex>.jpg in the same R2 bucket as the song files. Only a plain JPEG of exactly the expected size is
 * taken, and it is written out again without anything hidden in it (jpeg.ts). A replaced or removed picture's file is
 * deleted right away; one that could not be is handed back by the database on the next change and tried again.
 */
import { AUDIO_CACHE, UUID, dbMessage, fail, hex, json, readCapped, rpc, uploadTicket, whoIs, type R2BucketLike, type RadioConfig, type RadioEnv, type Who } from "../radio/routes";
import { cleanJpeg } from "./jpeg";
import { PICTURE_MAX_BYTES, PICTURE_SIZE, isPictureKind } from "./spec";

const BASE = "/api/picture";
const FILE = /^\/api\/picture\/([0-9a-f]{32})\.jpg$/;
export const PICTURE_KEY = /^pics\/[0-9a-f]{32}\.jpg$/;
const OFF = "Picture uploads are not switched on yet.";
const LATER = "ONUS could not change your picture just now. Try again in a minute.";
const SIGN_IN = "Sign in to change your picture.";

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
  if (!isPictureKind(kind)) return fail(400, "Pick the profile picture or the banner.");

  if (url.pathname !== BASE) {
    const user = url.searchParams.get("user");
    if (user !== null && !UUID.test(user)) return fail(400, "Pick whose picture to remove.");
    const who = await whoIs(request, cfg, SIGN_IN);
    if (who instanceof Response) return who;
    let note = "";
    if (user) note = new TextDecoder().decode((await readCapped(request, 4000)) ?? new Uint8Array(0)).slice(0, 500);
    const res = await call(cfg, who, ...(user ? (["admin_picture_remove", { p_user: user, p_kind: kind, p_note: note }] as const) : (["profile_picture_clear", { p_kind: kind }] as const)));
    if (res instanceof Response) return res;
    await sweep(env.RADIO, cfg, who, res);
    return json(200, { removed: true });
  }

  if (Number(request.headers.get("content-length") ?? "0") > PICTURE_MAX_BYTES) return fail(413, "That picture came out too large. Try another photo.");
  const who = await whoIs(request, cfg, SIGN_IN);
  if (who instanceof Response) return who;
  const body = await readCapped(request, PICTURE_MAX_BYTES);
  if (!body) return fail(413, "That picture came out too large. Try another photo.");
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
async function sweep(bucket: R2BucketLike, cfg: RadioConfig, who: Who, data: unknown): Promise<void> {
  const old = (data as { old?: unknown } | null)?.old;
  const keys = (Array.isArray(old) ? old : []).filter((k): k is string => typeof k === "string" && PICTURE_KEY.test(k)).slice(0, 40);
  const gone = (await Promise.all(keys.map((k) => bucket.delete(k).then(() => k, () => null)))).filter((k): k is string => k !== null);
  if (gone.length) await rpc(cfg, who, "profile_pictures_purged", { p_keys: gone }).catch(() => undefined);
}

async function show(request: Request, bucket: R2BucketLike, key: string): Promise<Response> {
  const head = request.method === "HEAD";
  const obj = head ? await bucket.head(key) : await bucket.get(key);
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
  if (!head && request.headers.get("if-none-match") === obj.httpEtag) {
    await (obj as { body: ReadableStream }).body.cancel().catch(() => undefined);
    return new Response(null, { status: 304, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(head ? null : (obj as { body: ReadableStream }).body, { status: 200, headers });
}
