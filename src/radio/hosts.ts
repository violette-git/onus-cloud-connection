/**
 * The ONUS Radio hosts on the shared clock channels. Each channel has a host, and most have a second one.
 *
 *   GET /radio/host-break?ch=<channel>&item=<track id>&at=<song starts_ms>&part=line|tag
 *       part=line  the host's line for the break before that song (the text on the page, from the schedule)
 *       part=tag   the second host's short line over the song's first seconds (only on some songs)
 *   GET /radio/host-sample?voice=<voice id>   one fixed line in any voice of voices.ts, to choose by ear
 *
 * 200 with an mp3; 204 when hosts are off, the second host has nothing to say, or the audio is not there yet;
 * 404 when the item is not the current or next song of radio_channel_now(ch), so nobody can make the
 * hosts say anything else.
 *
 * The owner sets who talks where, their names and voices at /admin/radio (radio_hosts_cast() in the
 * database, read at most once a minute). A line is voiced sentence by sentence (hostLines.ts). Each sentence is one mp3 per voice,
 * kept in R2 at hosts/clips/<voice>/<hash>.mp3, so it is made once and then only played:
 *
 *   recorded voices  the file comes from the host-clips branch, where the "Record host lines" workflow
 *                    puts them. Nothing is computed here and nothing costs money.
 *   live voices      Deepgram Aura through the Workers AI binding AI, up to HOSTS_MAX_CHARS_PER_DAY
 *                    characters a UTC day (default 3400, inside Cloudflare's free 10,000 neurons).
 *
 * A line stops before the first sentence that has no recording yet; with none it is a quiet break.
 * A newly picked recorded voice goes on air once all its lines are recorded; until then the voice
 * before it stays on.
 */
import { pickHosts, readCast, type HostCast } from "./cast";
import { CALL_KEY } from "./calls";
import { clipHash, secondLine, secondSpeaks, SAMPLE_LINE, sentences, type SongFacts } from "./hostLines";
import type { R2BucketLike, RadioConfig } from "./routes";
import { isLive, voiceById, type HostVoice } from "./voices";

export interface AiLike {
  run(model: string, input: Record<string, unknown>, options?: Record<string, unknown>): Promise<unknown>;
}
export interface HostsEnv {
  RADIO?: R2BucketLike;
  /** Workers AI, for the live voices. Without it only the recorded voices speak. */
  AI?: AiLike;
  HOSTS_MAX_CHARS_PER_DAY?: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

export const AURA_MODEL = "@cf/deepgram/aura-2-en";
/** Aura 2 costs 2,727 neurons per 1,000 characters: 3,400 characters stay under the free 10,000 a day. */
export const DEFAULT_MAX_CHARS_PER_DAY = 3400;
/** Where the recorded voices' files are published. */
export const CLIPS_BASE = "https://raw.githubusercontent.com/violette-git/onus-cloud-connection/host-clips";
/** Files are 48 kbps: 6 KB a second. Anything past about 30 seconds is not a host line. */
const LINE_MAX_BYTES = 30 * 6000 * 2;
const CLIP_MAX_BYTES = 400_000;
export const STATION_TZ = "America/Chicago";
const SETTINGS_MS = 60_000;
const INDEX_MS = 300_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHANNEL = /^[a-z0-9][a-z0-9_-]{0,39}$/;

const quiet = (maxAge: number) => new Response(null, { status: 204, headers: { "cache-control": maxAge > 0 ? `public, max-age=${maxAge}` : "no-store" } });
const refuse = () =>
  new Response(JSON.stringify({ error: "That song is not on this channel right now." }), {
    status: 404,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
const mp3 = (body: Uint8Array, maxAge: number) =>
  new Response(body as BodyInit, {
    status: 200,
    headers: { "content-type": "audio/mpeg", "content-length": String(body.byteLength), "cache-control": `public, max-age=${maxAge}`, "x-content-type-options": "nosniff", "x-host-voices": "AI" },
  });

/* ------------------------------------------------------------------ the owner's choice */

let castMemo: { at: number; url: string; value: HostCast | null } | null = null;
/** Only for the tests: forget what this worker remembers. */
export function forgetHosts(): void {
  castMemo = null;
  indexMemo.clear();
}

async function rpc(cfg: RadioConfig, name: string, args: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    return null;
  }
  return res.json();
}

/** The hosts and where they talk (radio_hosts_cast() in the database); null: quiet. */
export async function hostCast(cfg: RadioConfig, nowMs = Date.now()): Promise<HostCast | null> {
  if (castMemo && castMemo.url === cfg.supabaseUrl && nowMs - castMemo.at < SETTINGS_MS) return castMemo.value;
  let value: HostCast | null = null;
  try {
    value = readCast(await rpc(cfg, "radio_hosts_cast", {}));
  } catch {
    // The database did not answer: keep the last choice for another minute, or stay quiet.
    value = castMemo?.value ?? null;
  }
  castMemo = { at: nowMs, url: cfg.supabaseUrl, value };
  return value;
}

/* ------------------------------------------------------------------ the recordings */

export interface VoiceIndex {
  /** Sentences recorded, and sentences there are to record. */
  done: number;
  total: number;
}
const indexMemo = new Map<string, { at: number; value: VoiceIndex | null }>();

/** How much of a recorded voice is recorded (index.json next to its files); null when nothing is. */
export async function voiceIndex(voice: HostVoice, nowMs = Date.now()): Promise<VoiceIndex | null> {
  const hit = indexMemo.get(voice.id);
  if (hit && nowMs - hit.at < INDEX_MS) return hit.value;
  let value: VoiceIndex | null = hit?.value ?? null;
  try {
    const res = await fetch(`${CLIPS_BASE}/${voice.id}/index.json`, { signal: AbortSignal.timeout(5000) });
    if (res.ok) {
      const j = (await res.json()) as Partial<VoiceIndex>;
      value = Number.isInteger(j.done) && Number.isInteger(j.total) ? { done: Number(j.done), total: Number(j.total) } : null;
    } else {
      if (res.status === 404) value = null;
      await res.body?.cancel().catch(() => undefined);
    }
  } catch {
    /* keep what was known */
  }
  indexMemo.set(voice.id, { at: nowMs, value });
  return value;
}

/** Can this voice carry the station now? Live voices need the AI binding, recorded ones nearly every line. */
async function ready(voice: HostVoice, env: HostsEnv): Promise<boolean> {
  if (isLive(voice)) return Boolean(env.AI);
  const i = await voiceIndex(voice);
  // New songs are recorded at the next run, so a few missing lines are normal.
  return i !== null && i.total > 0 && i.done / i.total >= 0.95;
}

/** The voice on air for a host: the chosen one, or the one before it while the new one is being recorded. */
export async function voiceOnAir(want: string, before: string | null, env: HostsEnv): Promise<HostVoice | null> {
  const chosen = voiceById(want);
  if (chosen && (await ready(chosen, env))) return chosen;
  const prev = voiceById(before);
  return prev && (await ready(prev, env)) ? prev : null;
}

const clipKey = (voice: string, hash: string) => `hosts/clips/${voice}/${hash}.mp3`;
const usageKey = (day: string) => `hosts/_usage/${day}.json`;
/** Cloudflare's free allowance starts over at midnight UTC. */
const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function maxCharsPerDay(env: HostsEnv): number {
  const raw = (env.HOSTS_MAX_CHARS_PER_DAY ?? "").trim();
  const n = raw === "" ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : DEFAULT_MAX_CHARS_PER_DAY;
}

export async function charsToday(env: HostsEnv, nowMs = Date.now()): Promise<number> {
  if (!env.RADIO) return 0;
  try {
    const obj = await env.RADIO.get(usageKey(utcDay(nowMs)));
    if (!obj) return 0;
    const n = Number((JSON.parse(await new Response(obj.body).text()) as { chars?: unknown }).chars);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** Joins mp3 pieces of one voice: the tag some encoders put first is cut off, the rest is plain frames. */
export function joinMp3(parts: Uint8Array[]): Uint8Array {
  const bare = parts.map((p) => {
    if (p.length > 10 && p[0] === 0x49 && p[1] === 0x44 && p[2] === 0x33) {
      const size = ((p[6]! & 0x7f) << 21) | ((p[7]! & 0x7f) << 14) | ((p[8]! & 0x7f) << 7) | (p[9]! & 0x7f);
      return p.subarray(Math.min(p.length, 10 + size));
    }
    return p;
  });
  const out = new Uint8Array(bare.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of bare) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const usable = (b: Uint8Array | null): Uint8Array | null => (b && b.byteLength > 500 && b.byteLength <= CLIP_MAX_BYTES ? b : null);

async function toBytes(answer: unknown): Promise<Uint8Array | null> {
  if (answer instanceof Response) {
    if (!answer.ok) {
      await answer.body?.cancel().catch(() => undefined);
      return null;
    }
    return new Uint8Array(await answer.arrayBuffer());
  }
  if (answer instanceof ReadableStream) return new Uint8Array(await new Response(answer).arrayBuffer());
  if (answer instanceof ArrayBuffer) return new Uint8Array(answer);
  if (answer instanceof Uint8Array) return answer;
  return null;
}

/** Say new sentences with a live voice. Null when today's allowance would be passed or the service fails. */
async function speakLive(env: HostsEnv, voice: HostVoice, todo: string[]): Promise<Uint8Array[] | null> {
  const bucket = env.RADIO;
  if (!env.AI || !bucket) return null;
  const now = Date.now();
  const chars = todo.reduce((n, s) => n + s.length, 0);
  const used = await charsToday(env, now);
  if (used + chars > maxCharsPerDay(env)) return null;
  // Counted before the call: Cloudflare counts what it is sent.
  await bucket.put(usageKey(utcDay(now)), new TextEncoder().encode(JSON.stringify({ chars: used + chars })), { httpMetadata: { contentType: "application/json" } });
  const out: Uint8Array[] = [];
  for (const text of todo) {
    const bytes = usable(await toBytes(await env.AI.run(AURA_MODEL, { text, speaker: voice.name.toLowerCase(), encoding: "mp3", bit_rate: 48000 }, { returnRawResponse: true })));
    if (!bytes) return null;
    out.push(bytes);
  }
  return out;
}

/** The mp3 of a line in a voice, from the stored sentences; missing ones are fetched or spoken and stored. */
export async function voiceLine(env: HostsEnv, voice: HostVoice, line: string): Promise<Uint8Array | null> {
  const bucket = env.RADIO;
  if (!bucket) return null;
  const said = sentences(line);
  if (!said.length || said.length > 10) return null;
  const keys = await Promise.all(said.map(async (s) => ({ text: s, hash: await clipHash(s) })));
  const parts: Array<Uint8Array | null> = await Promise.all(
    keys.map(async (k) => {
      const obj = await bucket.get(clipKey(voice.id, k.hash));
      return obj ? new Uint8Array(await new Response(obj.body).arrayBuffer()) : null;
    }),
  );
  const missing = keys.map((k, i) => ({ ...k, i })).filter((k) => !parts[k.i]);
  if (missing.length) {
    let fresh: Array<Uint8Array | null> | null;
    if (isLive(voice)) fresh = await speakLive(env, voice, missing.map((k) => k.text));
    else
      fresh = await Promise.all(
        missing.map(async (k) => {
          const res = await fetch(`${CLIPS_BASE}/${voice.id}/${k.hash.slice(0, 2)}/${k.hash}.mp3`, { signal: AbortSignal.timeout(8000) });
          if (!res.ok) {
            await res.body?.cancel().catch(() => undefined);
            return null;
          }
          return usable(new Uint8Array(await res.arrayBuffer()));
        }),
      );
    if (!fresh) return null;
    for (const [n, k] of missing.entries()) {
      const bytes = fresh[n];
      if (!bytes) continue;
      parts[k.i] = bytes;
      await bucket.put(clipKey(voice.id, k.hash), bytes, { httpMetadata: { contentType: "audio/mpeg", cacheControl: "public, max-age=31536000" } });
    }
  }
  // A remark on a new song can be waiting for its recording: the sentences before it are said without it.
  const gap = parts.findIndex((p) => !p);
  if (gap === 0) return null;
  const whole = joinMp3((gap < 0 ? parts : parts.slice(0, gap)) as Uint8Array[]);
  return whole.byteLength <= LINE_MAX_BYTES ? whole : null;
}

/* ------------------------------------------------------------------ the clock */

interface ClockItem {
  kind: string;
  starts_ms: number;
  ends_ms: number;
  line?: string | null;
  /** Who talks in this break, or introduced this song. */
  host?: { id: string; name: string } | null;
  track: { id: string; song_id: string; title: string; handle: string | null };
  /** A dedication or a voice message that comes with this song. audio: the message itself, in storage. */
  shout?: { audio?: string | null } | null;
}
interface ClockNow {
  server_now_ms: number;
  items: ClockItem[];
}

/** The current song and the next one (host items skipped). */
export function currentAndNext(now: ClockNow): ClockItem[] {
  return (Array.isArray(now.items) ? now.items : []).filter((i) => i && i.kind === "song" && i.ends_ms > now.server_now_ms).slice(0, 2);
}

/** The hour of the day at the station. */
export function stationHour(ms: number, tz = STATION_TZ): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(ms))) % 24;
}

async function songFacts(songId: string, cfg: RadioConfig): Promise<SongFacts> {
  const [genres, tags] = await Promise.all([
    fetch(`${cfg.supabaseUrl}/rest/v1/songs?id=eq.${songId}&select=genres`, { headers: { apikey: cfg.supabaseKey, accept: "application/json" }, signal: AbortSignal.timeout(4000) })
      .then(async (r) => (r.ok ? ((await r.json()) as Array<{ genres?: unknown }>)[0]?.genres : null))
      .catch(() => null),
    rpc(cfg, "radio_remarks", { p_song: songId })
      .then((r) => (r as Array<{ tag?: unknown }> | null)?.[0]?.tag)
      .catch(() => null),
  ]);
  const words = (x: unknown) => (Array.isArray(x) ? x.filter((g): g is string => typeof g === "string") : []);
  return { songId, genres: words(genres).slice(0, 4), tags: words(tags) };
}

/* ------------------------------------------------------------------ the routes */

export async function handleHostBreak(request: Request, env: HostsEnv, _ctx: Ctx, cfg: RadioConfig): Promise<Response> {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET" } });
  if (!env.RADIO) return quiet(300);
  try {
    const q = new URL(request.url).searchParams;
    const ch = (q.get("ch") ?? "").toLowerCase();
    const track = (q.get("item") ?? "").toLowerCase();
    const atRaw = q.get("at") ?? "";
    const part = q.get("part") ?? "line";
    if (!CHANNEL.test(ch) || !UUID.test(track) || !/^\d{10,15}$/.test(atRaw) || (part !== "line" && part !== "tag")) return refuse();
    const at = Number(atRaw);

    const cast = await hostCast(cfg);
    const second = cast ? pickHosts(cast, ch, []).second : null;
    if (!cast?.enabled || (part === "tag" && !second)) return quiet(60);
    if (part === "tag" && !secondSpeaks(track, at)) return quiet(3600);

    const now = (await rpc(cfg, "radio_channel_now", { p_channel: ch })) as ClockNow | null;
    if (!now || !Array.isArray(now.items)) return quiet(0);
    const item = currentAndNext(now).find((i) => i.track.id.toLowerCase() === track && i.starts_ms === at);
    if (!item) return refuse();

    // A voice message is the break: the listener speaks, not a host.
    const call = item.shout?.audio;
    if (call) {
      if (part === "tag" || !CALL_KEY.test(call)) return quiet(0);
      const file = await env.RADIO.get(call);
      if (!file) return quiet(0);
      return new Response(file.body as BodyInit, { status: 200, headers: { "content-type": "audio/wav", "content-length": String(file.size), "cache-control": "public, max-age=300", "x-content-type-options": "nosniff" } });
    }

    const main = cast.hosts.find((h) => h.id === item.host?.id) ?? cast.hosts.find((h) => h.id === cast.host);
    const who = part === "line" ? main : cast.hosts.find((h) => h.id === second);
    const voice = who ? await voiceOnAir(who.voice, who.prev_voice, env) : null;
    if (!voice) return quiet(0);
    const line = part === "line" ? (item.line ?? "") : secondLine(await songFacts(item.track.song_id, cfg), at, stationHour(at), main?.name ?? "");
    const audio = await voiceLine(env, voice, line);
    return audio ? mp3(audio, 86400) : quiet(0);
  } catch {
    return quiet(0);
  }
}

/** One fixed line in any voice. Live voices are spoken once and then kept, so this cannot run up the allowance. */
export async function handleHostSample(request: Request, env: HostsEnv): Promise<Response> {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET" } });
  const voice = voiceById(new URL(request.url).searchParams.get("voice"));
  if (!voice) return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  if (!env.RADIO) return quiet(0);
  try {
    if (isLive(voice)) {
      const audio = await voiceLine(env, voice, SAMPLE_LINE);
      return audio ? mp3(audio, 86400) : quiet(0);
    }
    const res = await fetch(`${CLIPS_BASE}/samples/${voice.id}.mp3`, { signal: AbortSignal.timeout(8000) });
    const bytes = res.ok ? usable(new Uint8Array(await res.arrayBuffer())) : null;
    return bytes ? mp3(bytes, 86400) : quiet(0);
  } catch {
    return quiet(0);
  }
}

export interface HostsStatus {
  enabled: boolean;
  chars_today: number;
  max_chars_per_day: number;
  second_host: boolean;
  live_voices: boolean;
  /** Each host: the voice on air (null: none ready), and how much of the chosen one is recorded. */
  hosts: Array<{ id: string; on_air: string | null; recorded: VoiceIndex | null }>;
}

/** For GET /radio/status. "enabled" means listeners can hear a host right now. */
export async function hostsStatus(env: HostsEnv, cfg: RadioConfig): Promise<HostsStatus> {
  const off: HostsStatus = { enabled: false, chars_today: 0, max_chars_per_day: maxCharsPerDay(env), second_host: false, live_voices: Boolean(env.AI), hosts: [] };
  if (!env.RADIO) return off;
  try {
    const cast = await hostCast(cfg);
    if (!cast) return off;
    const [chars, hosts] = await Promise.all([
      charsToday(env),
      Promise.all(
        cast.hosts.map(async (h) => {
          const chosen = voiceById(h.voice);
          return { id: h.id, on_air: (await voiceOnAir(h.voice, h.prev_voice, env))?.id ?? null, recorded: chosen && !isLive(chosen) ? await voiceIndex(chosen) : null };
        }),
      ),
    ]);
    const leads = new Set([cast.host, ...cast.cast.flatMap((c) => [c.host, c.swap_host ?? c.host])]);
    return { ...off, enabled: cast.enabled && hosts.some((h) => h.on_air !== null && leads.has(h.id)), chars_today: chars, second_host: cast.second_host, hosts };
  } catch {
    return off;
  }
}
