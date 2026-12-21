/**
 * Cloud host breaks for the shared clock channels (two AI hosts voiced by ElevenLabs).
 *
 *   GET /radio/host-break?ch=<channel>&item=<track id>&at=<item starts_ms>
 *
 * 204 when hosts are off (no ELEVENLABS_API_KEY, HOSTS_ENABLED not "1", no voices, no R2) or when no
 * break can be made right now (budget used up, another break for this channel is being voiced, any
 * error). 404 when the item is not the current or next song of radio_channel_now(ch), so nobody can
 * make the hosts say anything else. 200 with an mp3 when a break is ready (cached in R2 for the day).
 *
 * The script is a template with only these facts: song title, artist handle, genres, channel and
 * show name, time of day, and one lyric image word only when songs.share_lyrics and
 * songs.hosts_may_use_lyrics are both true. Nothing else from the song is used.
 *
 * Hard caps: HOSTS_MAX_CHARS_PER_DAY (default 20000) characters sent to ElevenLabs per station day,
 * one break in flight per channel (an R2 lock object), about 20 seconds per break (300 characters,
 * and the audio is thrown away if it comes back longer than 24 seconds).
 *
 * The key is read from the env binding at run time and is never logged or returned.
 */
import type { R2BucketLike, RadioConfig } from "./routes";

export interface HostsEnv {
  RADIO?: R2BucketLike;
  ELEVENLABS_API_KEY?: string;
  HOSTS_ENABLED?: string;
  HOSTS_MAX_CHARS_PER_DAY?: string;
  HOST_VOICE_A?: string;
  HOST_VOICE_B?: string;
  HOST_NAME_A?: string;
  HOST_NAME_B?: string;
  /** ElevenLabs model for text-to-dialogue; default eleven_v3. */
  HOSTS_MODEL?: string;
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

export const ELEVEN_BASE = "https://api.elevenlabs.io";
export const DEFAULT_MAX_CHARS_PER_DAY = 20000;
export const DEFAULT_NAME_A = "Vesper";
export const DEFAULT_NAME_B = "Rook";
/** About 15 spoken characters a second: 300 characters is about 20 seconds. */
export const BREAK_MAX_CHARS = 300;
/** mp3_44100_128 is 16 KB a second; anything past about 24 seconds is thrown away. */
export const BREAK_MAX_BYTES = 24 * 16000;
/** A lock older than this is stale (a worker died mid-break). */
export const LOCK_MS = 45_000;
export const STATION_TZ = "America/Chicago";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHANNEL = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const VOICE = /^[A-Za-z0-9]{8,40}$/;

const noBreak = (maxAge = 300) => new Response(null, { status: 204, headers: { "cache-control": `public, max-age=${maxAge}` } });
const refuse = () =>
  new Response(JSON.stringify({ error: "That song is not on this channel right now." }), {
    status: 404,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

/** Hosts are on only with every piece in place. */
export function hostsOn(env: HostsEnv): boolean {
  return Boolean(
    env.RADIO &&
      env.HOSTS_ENABLED === "1" &&
      typeof env.ELEVENLABS_API_KEY === "string" &&
      env.ELEVENLABS_API_KEY.length >= 16 &&
      VOICE.test(env.HOST_VOICE_A ?? "") &&
      VOICE.test(env.HOST_VOICE_B ?? ""),
  );
}

export function maxCharsPerDay(env: HostsEnv): number {
  const raw = (env.HOSTS_MAX_CHARS_PER_DAY ?? "").trim();
  const n = raw === "" ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : DEFAULT_MAX_CHARS_PER_DAY;
}

/** The station's calendar day (YYYY-MM-DD) and hour in its own time zone. */
export function stationDay(ms: number, tz = STATION_TZ): { day: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ms));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) % 24 };
}

export const breakKey = (ch: string, track: string, day: string) => `hosts/${ch}/${track}-${day}.mp3`;
const usageKey = (day: string) => `hosts/_usage/${day}.json`;
const lockKey = (ch: string) => `hosts/_lock/${ch}.json`;

async function readJson(bucket: R2BucketLike, key: string): Promise<Record<string, unknown> | null> {
  try {
    const obj = await bucket.get(key);
    if (!obj) return null;
    return JSON.parse(await new Response(obj.body).text()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function charsToday(env: HostsEnv, nowMs = Date.now()): Promise<number> {
  if (!env.RADIO) return 0;
  const u = await readJson(env.RADIO, usageKey(stationDay(nowMs).day));
  const n = Number(u?.chars ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** For GET /radio/status. */
export async function hostsStatus(env: HostsEnv): Promise<{ enabled: boolean; chars_today: number; max_chars_per_day: number }> {
  let chars = 0;
  try {
    chars = await charsToday(env);
  } catch {
    chars = 0;
  }
  return { enabled: hostsOn(env), chars_today: chars, max_chars_per_day: maxCharsPerDay(env) };
}

/* ------------------------------------------------------------------ script */

export interface BreakFacts {
  title: string;
  handle: string | null;
  genres: string[];
  channel: string;
  show: string | null;
  hour: number;
  /** One lyric image word, only when the artist allowed hosts to use the lyrics. */
  lyricWord: string | null;
}
export interface Turn {
  host: "A" | "B";
  text: string;
}

export function timeOfDay(h: number): string {
  return h < 5 ? "late night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";
}

/** Strip anything unspeakable: links, markup, brackets, control characters, long dashes. */
export function cleanText(t: string): string {
  return String(t ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[[\]{}*_`#|\\]/g, "")
    .replace(/\u2014|\u2013/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set(["the", "and", "you", "your", "that", "this", "with", "from", "what", "when", "have", "just", "like", "into", "know", "they", "them", "were", "there", "their", "about", "gonna", "wanna", "yeah", "baby", "never", "every", "cause", "been", "only", "down", "back", "over", "still", "said", "want", "feel", "make", "take", "come", "where", "while", "would", "could", "should", "love", "night", "time"]);
const BAD = /^(fuck|shit|bitch|cunt|nigg|fag|retard|dick|pussy|whore|slut)/;

export function hashStr(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

/** One short concrete word from the lyrics (4 to 9 letters, not filler, not crude), picked by song. */
export function lyricImageWord(lyrics: string | null | undefined, seed: number): string | null {
  const text = String(lyrics ?? "").replace(/\[[^\]\n]{0,60}\]/g, " ").toLowerCase().slice(0, 4000);
  const words = text.match(/[a-z]{4,9}/g) ?? [];
  const pool = [...new Set(words.filter((w) => !STOP.has(w) && !BAD.test(w) && !/(ing|ly)$/.test(w)))];
  return pool.length ? (pool[seed % pool.length] ?? null) : null;
}

const pick = <T>(arr: T[], seed: number): T => arr[seed % arr.length] as T;

/** A short two-host intro from a template, the same for a song all day, capped at BREAK_MAX_CHARS. */
export function writeBreak(f: BreakFacts, nameA: string, nameB: string): Turn[] {
  const s = hashStr(`${f.title}|${f.handle ?? ""}`);
  const tod = timeOfDay(f.hour);
  const title = cleanText(f.title).slice(0, 80) || "this one";
  // Handles are spoken as words: "@night_owl" reads "at night owl".
  const artist = f.handle ? `@${cleanText(f.handle.replace(/[_.]+/g, " ")).slice(0, 40)}` : "an ONUS artist";
  const where = cleanText(f.show ? `${f.show} on ${f.channel}` : f.channel).slice(0, 60);
  const genre = f.genres.map((g) => cleanText(g).toLowerCase()).filter((g) => g && g.length <= 24)[0] ?? null;
  const openers = [
    tod === "late night" ? `Still up? Good. This is ${where}.` : `Good ${tod === "night" ? "evening" : tod}, you are on ${where}.`,
    `${nameB}, you have that look. What is next on ${where}?`,
    `Right here on ${where}, and I have a feeling about this one.`,
  ];
  const middles = f.lyricWord
    ? [`I heard ${f.lyricWord} in this one and I was sold.`, `Anything with ${f.lyricWord} in it gets my vote.`]
    : genre
      ? [`A little ${genre} for your ${tod}. No notes.`, `${genre}, ${nameA}. You know I cannot sit still for ${genre}.`]
      : [`This one earns its spot.`, `No notes. Just press play.`];
  const closers = [`Here is ${title}, from ${artist}.`, `This is ${title}, by ${artist}.`, `Coming in now, ${artist} with ${title}.`];
  const turns: Turn[] = [
    { host: "A", text: pick(openers, s) },
    { host: "B", text: pick(middles, s >> 3) },
    { host: "A", text: pick(closers, s >> 5) },
  ];
  // Cap the whole break: drop the middle first, then shorten.
  let total = turns.reduce((n, t) => n + t.text.length, 0);
  if (total > BREAK_MAX_CHARS) {
    turns.splice(1, 1);
    total = turns.reduce((n, t) => n + t.text.length, 0);
  }
  if (total > BREAK_MAX_CHARS) return [{ host: "A", text: `On ${f.channel}, here is ${title.slice(0, 120)}.`.slice(0, BREAK_MAX_CHARS) }];
  return turns;
}

/* ------------------------------------------------------------------ the clock */

interface ClockItem {
  kind: string;
  starts_ms: number;
  ends_ms: number;
  track: { id: string; song_id: string; title: string; handle: string | null };
}
interface ClockNow {
  server_now_ms: number;
  channel?: { id: string; name: string } | null;
  block?: { name: string; ends_ms?: number } | null;
  next_block?: { name: string; starts_ms?: number } | null;
  items: ClockItem[];
}

/** The current song and the next one (host items skipped). */
export function currentAndNext(now: ClockNow): ClockItem[] {
  return (Array.isArray(now.items) ? now.items : []).filter((i) => i && i.kind === "song" && i.ends_ms > now.server_now_ms).slice(0, 2);
}

async function channelNow(ch: string, cfg: RadioConfig): Promise<ClockNow | null> {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/radio_channel_now`, {
    method: "POST",
    headers: { apikey: cfg.supabaseKey, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ p_channel: ch }),
    signal: AbortSignal.timeout(4000),
  });
  if (!res.ok) return null;
  const j = (await res.json()) as ClockNow;
  return j && Array.isArray(j.items) ? j : null;
}

async function songFacts(songId: string, cfg: RadioConfig): Promise<{ genres: string[]; lyrics: string | null }> {
  const h = { apikey: cfg.supabaseKey, accept: "application/json" };
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/songs?id=eq.${songId}&select=genres,share_lyrics,hosts_may_use_lyrics`, { headers: h, signal: AbortSignal.timeout(4000) });
  if (!res.ok) return { genres: [], lyrics: null };
  const row = ((await res.json()) as Array<{ genres?: unknown; share_lyrics?: unknown; hosts_may_use_lyrics?: unknown }>)[0];
  const genres = Array.isArray(row?.genres) ? row.genres.filter((g): g is string => typeof g === "string").slice(0, 4) : [];
  if (row?.share_lyrics !== true || row?.hosts_may_use_lyrics !== true) return { genres, lyrics: null };
  try {
    const lr = await fetch(`${cfg.supabaseUrl}/rest/v1/song_lyrics?song_id=eq.${songId}&select=lyrics`, { headers: h, signal: AbortSignal.timeout(4000) });
    if (!lr.ok) return { genres, lyrics: null };
    const l = ((await lr.json()) as Array<{ lyrics?: unknown }>)[0]?.lyrics;
    return { genres, lyrics: typeof l === "string" ? l : null };
  } catch {
    return { genres, lyrics: null };
  }
}

/* ------------------------------------------------------------------ voicing */

async function voice(env: HostsEnv, turns: Turn[], seed: number): Promise<Uint8Array | null> {
  const body = {
    inputs: turns.map((t) => ({ text: t.text, voice_id: t.host === "A" ? env.HOST_VOICE_A : env.HOST_VOICE_B })),
    model_id: env.HOSTS_MODEL && /^[a-z0-9_]{3,40}$/.test(env.HOSTS_MODEL) ? env.HOSTS_MODEL : "eleven_v3",
    seed: seed % 4294967295,
  };
  const res = await fetch(`${ELEVEN_BASE}/v1/text-to-dialogue?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY ?? "", "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    return null;
  }
  const bytes = new Uint8Array(await res.arrayBuffer());
  return bytes.byteLength > 1000 && bytes.byteLength <= BREAK_MAX_BYTES ? bytes : null;
}

/** Make one break and store it. Null when it cannot be made now (locked, budget, any error). */
async function makeBreak(env: HostsEnv, cfg: RadioConfig, ch: string, now: ClockNow, item: ClockItem): Promise<Uint8Array | null> {
  const bucket = env.RADIO;
  if (!bucket) return null;
  const { day, hour } = stationDay(item.starts_ms);
  const key = breakKey(ch, item.track.id, day);
  const lock = await readJson(bucket, lockKey(ch));
  if (lock && Date.now() - Number(lock.at ?? 0) < LOCK_MS) return null;
  await bucket.put(lockKey(ch), new TextEncoder().encode(JSON.stringify({ at: Date.now(), item: item.track.id })), { httpMetadata: { contentType: "application/json" } });
  try {
    const facts = await songFacts(item.track.song_id, cfg);
    const seed = hashStr(`${item.track.id}|${day}`);
    const showOn = now.block && (now.block.ends_ms === undefined || item.starts_ms < now.block.ends_ms) ? now.block.name : (now.next_block?.name ?? null);
    const turns = writeBreak(
      {
        title: item.track.title,
        handle: item.track.handle,
        genres: facts.genres,
        channel: now.channel?.name ?? "ONUS Radio",
        show: showOn ?? null,
        hour,
        lyricWord: lyricImageWord(facts.lyrics, seed >> 2),
      },
      cleanText(env.HOST_NAME_A ?? "").slice(0, 24) || DEFAULT_NAME_A,
      cleanText(env.HOST_NAME_B ?? "").slice(0, 24) || DEFAULT_NAME_B,
    );
    const chars = turns.reduce((n, t) => n + t.text.length, 0);
    const used = await charsToday(env, item.starts_ms);
    if (used + chars > maxCharsPerDay(env)) return null;
    // Count the characters before the call: ElevenLabs bills what it is sent.
    await bucket.put(usageKey(day), new TextEncoder().encode(JSON.stringify({ chars: used + chars })), { httpMetadata: { contentType: "application/json" } });
    const mp3 = await voice(env, turns, seed);
    if (!mp3) return null;
    await bucket.put(key, mp3, { httpMetadata: { contentType: "audio/mpeg", cacheControl: "public, max-age=86400" }, customMetadata: { channel: ch, track: item.track.id } });
    return mp3;
  } catch {
    return null;
  } finally {
    await bucket.delete(lockKey(ch)).catch(() => undefined);
  }
}

function mp3Response(body: Uint8Array | ReadableStream<Uint8Array>, size?: number): Response {
  const h = new Headers({ "content-type": "audio/mpeg", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff", "x-host-voices": "ElevenLabs" });
  if (size !== undefined) h.set("content-length", String(size));
  return new Response(body as BodyInit, { status: 200, headers: h });
}

export async function handleHostBreak(request: Request, env: HostsEnv, ctx: Ctx, cfg: RadioConfig): Promise<Response> {
  if (request.method !== "GET") return new Response(null, { status: 405, headers: { allow: "GET" } });
  if (!hostsOn(env) || !env.RADIO) return noBreak();
  const bucket = env.RADIO;
  try {
    const q = new URL(request.url).searchParams;
    const ch = (q.get("ch") ?? "").toLowerCase();
    const track = (q.get("item") ?? "").toLowerCase();
    const atRaw = q.get("at") ?? "";
    if (!CHANNEL.test(ch) || !UUID.test(track) || !/^\d{10,15}$/.test(atRaw)) return refuse();
    const at = Number(atRaw);

    const now = await channelNow(ch, cfg);
    if (!now) return noBreak(30);
    const pair = currentAndNext(now);
    const idx = pair.findIndex((i) => i.track.id.toLowerCase() === track && i.starts_ms === at);
    if (idx < 0) return refuse();
    const item = pair[idx] as ClockItem;

    const key = breakKey(ch, item.track.id, stationDay(item.starts_ms).day);
    const hit = await bucket.get(key);
    const made = hit ? null : await makeBreak(env, cfg, ch, now, item);

    // Then warm the song after this one (after, so the two never fight over the channel's lock).
    const next = idx === 0 ? pair[1] : undefined;
    if (next) {
      ctx.waitUntil(
        (async () => {
          const k = breakKey(ch, next.track.id, stationDay(next.starts_ms).day);
          if (!(await bucket.head(k))) await makeBreak(env, cfg, ch, now, next);
        })().catch(() => undefined),
      );
    }
    if (hit) return mp3Response(hit.body, hit.size);
    return made ? mp3Response(made, made.byteLength) : noBreak(30);
  } catch {
    return noBreak(30);
  }
}
