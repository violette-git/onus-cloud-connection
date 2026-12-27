/**
 * Voice messages for the radio:
 *   POST /radio/call?song=<id>&to=<name>&note=<words>   the recording as a WAV (up to 20 seconds, 1 MB)
 *   GET  /radio/call/<32 hex>.wav                       only for its sender and the people who run the radio
 *   POST /radio/call/drop?id=<shout-out>                its sender takes it back; the file goes too
 * On the air the host's own route sends the file (hosts.ts), and only for a message that was approved.
 */
import { UUID, asUser, fail, json, readCapped, rpc, dbMessage, streamObject, uploadTicket, whoIs, type Ctx, type R2BucketLike, type RadioConfig, type Who } from "./routes";
import { sniffAudio } from "./audio";

export const CALL_KEY = /^calls\/[0-9a-f]{32}\.wav$/;
export const CALL_MAX_BYTES = 1024 * 1024;
const CALL_MIN_MS = 1000;
const CALL_MAX_MS = 20_500;
const SIGN_IN = "Sign in to call the station.";

export const isCallPath = (path: string): boolean => path === "/radio/call" || path === "/radio/call/drop" || path.startsWith("/radio/call/");

/** Deletes the files of messages that have played or were turned down. Best effort. */
async function tidy(bucket: R2BucketLike, cfg: RadioConfig, who: Who): Promise<void> {
  const r = await rpc(cfg, who, "radio_calls_done", {});
  const keys = Array.isArray(r.data) ? r.data.filter((k): k is string => typeof k === "string" && CALL_KEY.test(k)) : [];
  for (const k of keys) await bucket.delete(k);
}

export async function handleCall(request: Request, bucket: R2BucketLike, secret: string | undefined, cfg: RadioConfig, ctx: Ctx): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/radio/call/drop") {
    if (request.method !== "POST") return fail(405, "Use POST.");
    const id = (url.searchParams.get("id") ?? "").toLowerCase();
    if (!UUID.test(id)) return fail(400, "That message was not found.");
    const who = await whoIs(request, cfg, SIGN_IN);
    if (who instanceof Response) return who;
    const r = await rpc(cfg, who, "radio_shout_drop", { p_id: id });
    if (!r.ok) return fail(r.status === 400 ? 409 : 502, dbMessage(r.data, "ONUS could not take it back just now."));
    if (typeof r.data === "string" && CALL_KEY.test(r.data)) await bucket.delete(r.data);
    return json(200, { ok: true });
  }
  if (path !== "/radio/call") {
    if (request.method !== "GET") return fail(405, "Use GET.");
    const key = `calls/${path.slice("/radio/call/".length)}`;
    if (!CALL_KEY.test(key)) return fail(404, "That message was not found.");
    const who = await whoIs(request, cfg, SIGN_IN);
    if (who instanceof Response) return who;
    const r = await rpc(cfg, who, "radio_call_heard_by", { p_key: key });
    if (!r.ok || r.data !== true) return fail(404, "That message was not found.");
    return streamObject(request, bucket, key, "wav", "private, no-store");
  }
  if (request.method !== "POST") return fail(405, "Use POST.");
  if (!secret || secret.length < 32) return fail(503, "Voice messages are not switched on yet.");
  const song = (url.searchParams.get("song") ?? "").toLowerCase();
  if (!UUID.test(song)) return fail(400, "Pick the song that plays after it.");
  if (url.searchParams.get("own") !== "1") return fail(400, "Say that it is your own voice.");
  if (Number(request.headers.get("content-length") ?? "0") > CALL_MAX_BYTES) return fail(413, "That message is too long. 20 seconds is the most.");
  const who = await whoIs(request, cfg, SIGN_IN);
  if (who instanceof Response) return who;
  // Asked before the file is stored, so a refused message leaves nothing behind.
  const may = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/radio_shout_may`, { method: "POST", headers: asUser(cfg, who, { "content-type": "application/json" }), body: JSON.stringify({ p_song: song }), signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!may) return fail(502, "ONUS could not check that just now. Try again in a minute.");
  if (!may.ok) return fail(may.status === 404 ? 503 : 409, may.status === 404 ? "Voice messages are not switched on yet." : (dbMessage(await may.json().catch(() => null), "That did not work. Try again in a minute.")));
  const bytes = await readCapped(request, CALL_MAX_BYTES);
  if (!bytes) return fail(413, "That message is too long. 20 seconds is the most.");
  const info = sniffAudio(bytes);
  const ms = info?.type === "audio/wav" ? info.durationMs : null;
  if (ms === null) return fail(415, "That recording could not be read. Record it again.");
  if (ms < CALL_MIN_MS) return fail(422, "That was very short. Hold on a little longer.");
  if (ms > CALL_MAX_MS) return fail(422, "That message is too long. 20 seconds is the most.");
  const key = `calls/${[...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("")}.wav`;
  await bucket.put(key, bytes, { httpMetadata: { contentType: "audio/wav", cacheControl: "private, no-store" }, customMetadata: { uploader: who.id, song } });
  const expires = Math.floor(Date.now() / 1000) + 600;
  const ticket = await uploadTicket(secret, [who.id, song, key, "audio/wav", bytes.byteLength, ms, expires]);
  const added = await rpc(cfg, who, "radio_call_add", {
    p_song: song, p_to: url.searchParams.get("to") || null, p_note: url.searchParams.get("note") || null, p_key: key, p_bytes: bytes.byteLength, p_ms: ms, p_expires: expires, p_ticket: ticket,
  }).catch(() => ({ ok: false, status: 502, data: null as unknown }));
  if (!added.ok) {
    await bucket.delete(key);
    return fail(added.status === 400 ? 409 : 502, dbMessage(added.data, "ONUS could not send it just now. Try again in a minute."));
  }
  ctx.waitUntil(tidy(bucket, cfg, who).catch(() => undefined));
  return json(200, { id: added.data });
}
