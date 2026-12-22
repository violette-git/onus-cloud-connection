/**
 * ONUS Radio, 24/7: a few channels for everyone on ONUS (radioChannels.ts). The database keeps one
 * shared schedule per channel (radio_channel_now(); radio_now() is the flagship, in
 * 20261217210000_onus_radio.sql); every listener plays the same item at the same second by working
 * out how far into it the channel is right now:
 *
 *   offset = (client clock + skew) - item start      where skew = server clock - client clock
 *
 * The audio files are the creators' own Suno downloads, stored in Cloudflare R2 and streamed by the
 * Pages worker at /radio/audio/<key> (src/radio/routes.ts). ONUS never plays Suno's own files.
 */
import { supabase } from "../supabase";
import { rows } from "./shared";
import { FLAGSHIP_CHANNEL, normalizeChannelId, parseChannelExtras, parseLineup, type RadioBlockRef, type RadioLineup } from "./radioChannels";

export const HOST_NAME = "Vesper";
export const RADIO_MAX_BYTES = 20 * 1024 * 1024;
/** A WAV is uncompressed, so it may be bigger (it always goes with the smaller car copy). */
export const WAV_MAX_BYTES = 64 * 1024 * 1024;
export const RADIO_MIN_SECONDS = 30;
export const RADIO_MAX_SECONDS = 600;
/** Radio sends now go through song files, which allow 20 a day (the old 5 a day route is kept for older pages). */
export const RADIO_DAILY_UPLOADS = 20;
export const RADIO_REPORTS_TO_HIDE = 3;

export interface RadioTrackInfo {
  id: string;
  song_id: string;
  title: string;
  handle: string | null;
  audio_key: string;
  content_type: string;
  duration_ms: number;
  first_upload: boolean;
  /** Explicit lyrics (song files migration; missing before it). */
  explicit?: boolean;
  /** The smaller copy for phones and cars (song files migration), or null. A wav always has one. */
  car_audio_key?: string | null;
  /** The song's cover from its Suno page (song covers migration), or null. */
  cover_url?: string | null;
}

export interface RadioItem {
  id: number;
  kind: "song" | "host";
  starts_ms: number;
  ends_ms: number;
  /** For a break: what the host says. For a song: the break line that introduced it. */
  line: string | null;
  track: RadioTrackInfo;
}

export interface RadioNow {
  server_now_ms: number;
  on_air: boolean;
  track_count: number;
  host: { name: string };
  items: RadioItem[];
  /** The channel this schedule is for (channels migration; missing before it). */
  channel?: { id: string; name: string; live: boolean } | null;
  /** The time block on air and the next one (channels migration). */
  block?: RadioBlockRef | null;
  next_block?: RadioBlockRef | null;
}

/** radio_now() plus how far this device's clock is behind the server's (ms; negative when ahead). */
export interface RadioSync {
  now: RadioNow;
  skewMs: number;
  syncedAt: number;
}

export const radioKeys = {
  all: ["radio"] as const,
  /** The flagship's schedule from radio_now() (also the prefix of every channel's schedule key). */
  now: ["radio", "now"] as const,
  channelNow: (id: string) => ["radio", "now", id] as const,
  lineup: ["radio", "lineup"] as const,
  status: ["radio", "status"] as const,
  mine: (uid: string) => ["radio", "mine", uid] as const,
  myReports: (uid: string) => ["radio", "reports", uid] as const,
};

/* ------------------------------------------------------------------ clock */

/** Server minus client, from one round trip: assume the server answered halfway through it. */
export function estimateSkew(serverMs: number, sentAt: number, receivedAt: number): number {
  return Math.round(serverMs - (sentAt + receivedAt) / 2);
}

/** The item on the air at station time t, or the next one when the station is between items. */
export function itemAt(items: RadioItem[], t: number): { item: RadioItem; index: number; started: boolean } | null {
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    if (it.ends_ms > t) return { item: it, index: i, started: it.starts_ms <= t };
  }
  return null;
}

/** Seconds into an item at station time t (never negative). */
export function offsetSeconds(item: RadioItem, t: number): number {
  return Math.max(0, (t - item.starts_ms) / 1000);
}

/** "3:07" */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "in about 3 minutes" style wording for when an item starts. */
export function startsIn(ms: number): string {
  if (ms < 45_000) return "next";
  const m = Math.round(ms / 60_000);
  return m <= 1 ? "in about a minute" : `in about ${m} minutes`;
}

/** The worker's address for a track's audio. */
export function audioUrl(key: string): string {
  return `/radio/audio/${key.replace(/^radio\//, "")}`;
}

/** The key a listener's browser plays: a WAV's smaller copy when it has one (the full WAV is very large). */
export function playKey(track: { audio_key: string; content_type: string; car_audio_key?: string | null }): string {
  return track.content_type === "audio/wav" && track.car_audio_key ? track.car_audio_key : track.audio_key;
}

/** True when the file looks like a WAV by its name or the browser's word (the worker checks the bytes). */
export function isWavFile(file: File): boolean {
  return /\.wav$/i.test(file.name) || ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"].includes(file.type);
}

/* ------------------------------------------------------------------ data */

function readSync(data: unknown, sentAt: number, receivedAt: number): RadioSync {
  const now = data as RadioNow | null;
  if (!now || !Array.isArray(now.items)) throw new Error("The radio sent an answer ONUS did not understand.");
  const extras = parseChannelExtras(now);
  return { now: { ...now, ...extras }, skewMs: estimateSkew(Number(now.server_now_ms), sentAt, receivedAt), syncedAt: receivedAt };
}

/** The flagship's shared clock (the one station before channels). */
export async function fetchRadioNow(): Promise<RadioSync> {
  const sentAt = Date.now();
  const res = await supabase.rpc("radio_now");
  const receivedAt = Date.now();
  if (res.error) throw res.error;
  return readSync(res.data, sentAt, receivedAt);
}

/** The station's channels and their time blocks. Throws when the lineup is missing or unreadable. */
export async function fetchLineup(): Promise<RadioLineup> {
  const res = await supabase.rpc("radio_lineup");
  if (res.error) throw res.error;
  const lineup = parseLineup(res.data);
  if (!lineup) throw new Error("The radio lineup is empty.");
  return lineup;
}

/** One channel's shared clock. The flagship falls back to radio_now() if the channel call fails. */
export async function fetchChannelNow(channelId: string): Promise<RadioSync> {
  const id = normalizeChannelId(channelId) ?? FLAGSHIP_CHANNEL;
  const sentAt = Date.now();
  const res = await supabase.rpc("radio_channel_now", { p_channel: id });
  const receivedAt = Date.now();
  if (res.error) {
    if (id === FLAGSHIP_CHANNEL) return fetchRadioNow();
    throw res.error;
  }
  return readSync(res.data, sentAt, receivedAt);
}

export interface RadioStatus {
  on: boolean;
  uploads: boolean;
  /** Cloud host voices (ElevenLabs) for the shared clock channels: off until the owner adds the key. */
  hosts?: { enabled: boolean; chars_today: number; max_chars_per_day?: number };
}

/** Is the transmitter (the worker's R2 storage) connected? Anything but a clear yes counts as off the air. */
export async function fetchRadioStatus(): Promise<RadioStatus> {
  try {
    const res = await fetch("/radio/status", { headers: { accept: "application/json" } });
    const type = res.headers.get("content-type") ?? "";
    if (!type.includes("application/json")) return { on: false, uploads: false };
    const body = (await res.json()) as Partial<RadioStatus>;
    const h = body.hosts;
    const hosts = h && typeof h === "object"
      ? { enabled: h.enabled === true, chars_today: Number(h.chars_today) || 0, max_chars_per_day: Number(h.max_chars_per_day) || undefined }
      : { enabled: false, chars_today: 0 };
    return { on: res.ok && body.on === true, uploads: res.ok && body.uploads === true, hosts };
  } catch {
    return { on: false, uploads: false };
  }
}

export interface MyRadioTrack {
  id: string;
  song_id: string;
  status: "active" | "hidden" | "removed";
  on_radio?: boolean;
  duration_ms: number;
  created_at: string;
  song: { id: string; title: string } | Array<{ id: string; title: string }> | null;
}

/** The joined song, whichever shape PostgREST used. */
export function trackSong(t: MyRadioTrack): { id: string; title: string } | null {
  return Array.isArray(t.song) ? (t.song[0] ?? null) : t.song;
}

export async function listMyRadioTracks(uid: string): Promise<MyRadioTrack[]> {
  return rows<MyRadioTrack>(
    await supabase
      .from("radio_tracks")
      .select("id, song_id, status, on_radio, duration_ms, created_at, song:songs!radio_tracks_song_id_fkey(id, title)")
      .eq("uploader_id", uid)
      .neq("status", "removed")
      .eq("on_radio", true)
      .order("created_at", { ascending: false }),
  );
}

export async function listMyRadioReports(uid: string): Promise<string[]> {
  const list = rows<{ track_id: string }>(await supabase.from("radio_reports").select("track_id").eq("reporter_id", uid));
  return list.map((r) => r.track_id);
}

export async function reportRadioTrack(trackId: string, reason: string): Promise<{ hidden: boolean }> {
  const res = await supabase.rpc("radio_report", { p_track: trackId, p_reason: reason.trim() || null });
  if (res.error) throw res.error;
  return { hidden: Boolean((res.data as { hidden?: boolean } | null)?.hidden) };
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to send a song to the radio.");
  return token;
}

/** Takes the uploader's own song off the station. The worker also deletes the file; without it, the database still takes it off. */
export async function removeRadioTrack(trackId: string): Promise<void> {
  const token = await accessToken();
  let res: Response | null = null;
  try {
    res = await fetch("/radio/remove", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ track_id: trackId }),
    });
  } catch {
    res = null;
  }
  if (res && res.ok) return;
  const isJson = res?.headers.get("content-type")?.includes("application/json");
  if (res && isJson && res.status !== 503) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? "ONUS could not take the song off the radio just now.");
  }
  const rpc = await supabase.rpc("radio_remove_track", { p_track: trackId });
  if (rpc.error) throw rpc.error;
}

export interface UploadInput {
  songId: string;
  file: File;
  durationMs: number | null;
  onProgress?: (fraction: number) => void;
}

/** Sends the file to the worker (XMLHttpRequest, for upload progress). Resolves with the stored length in ms. */
export async function uploadRadioTrack({ songId, file, durationMs, onProgress }: UploadInput): Promise<number> {
  const token = await accessToken();
  const params = new URLSearchParams({ song: songId, rights: "1" });
  if (durationMs) params.set("duration_ms", String(Math.round(durationMs)));
  return new Promise<number>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/radio/upload?${params.toString()}`);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.setRequestHeader("accept", "application/json");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new Error("The upload stopped. Check your connection and try again."));
    xhr.onload = () => {
      let body: { error?: string; duration_ms?: number } = {};
      try {
        body = JSON.parse(xhr.responseText) as typeof body;
      } catch {
        body = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(Number(body.duration_ms ?? durationMs ?? 0));
      else reject(new Error(body.error ?? (xhr.status === 404 ? "The radio is not switched on yet." : "ONUS could not add the song just now. Try again in a minute.")));
    };
    xhr.send(file);
  });
}

/** Reads a file's play length in the browser (seconds), or null if the browser cannot tell within a few seconds. */
export function measureDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    if (typeof document === "undefined") return resolve(null);
    const url = URL.createObjectURL(file);
    const el = document.createElement("audio");
    el.preload = "metadata";
    let done = false;
    const finish = (v: number | null) => {
      if (done) return;
      done = true;
      el.removeAttribute("src");
      el.load();
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = window.setTimeout(() => finish(null), 8000);
    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    el.src = url;
  });
}

/** Client-side check before sending (the worker checks again by the file's bytes). */
export function checkRadioFile(file: File, seconds: number | null): string | null {
  const name = file.name.toLowerCase();
  const wav = isWavFile(file);
  const okType = wav || /\.(mp3|m4a)$/.test(name) || ["audio/mpeg", "audio/mp3", "audio/mp4", "audio/x-m4a", "audio/m4a"].includes(file.type);
  if (!okType) return "Choose an mp3, m4a or wav file: the audio you downloaded from the tool you made the song with.";
  if (wav && file.size > WAV_MAX_BYTES) return "That wav is over 64 MB. Choose the mp3 download instead.";
  if (!wav && file.size > RADIO_MAX_BYTES) return "That file is over 20 MB. Choose a smaller mp3 or m4a.";
  if (seconds !== null && seconds < RADIO_MIN_SECONDS) return "Radio songs need to be at least 30 seconds long.";
  if (seconds !== null && seconds > RADIO_MAX_SECONDS) return "Radio songs can be up to 10 minutes long.";
  return null;
}

/* ------------------------------------------------------------------ this device's choices */

const VOICE_KEY = "onus:radio:voice";
const VOLUME_KEY = "onus:radio:volume";
const CHANNEL_KEY = "onus:radio:channel";

/** The channel this device last chose, or null. */
export function readChannelPref(): string | null {
  try {
    return typeof window === "undefined" ? null : normalizeChannelId(window.localStorage.getItem(CHANNEL_KEY));
  } catch {
    return null;
  }
}
export function saveChannelPref(id: string) {
  try {
    window.localStorage.setItem(CHANNEL_KEY, id);
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
}

export function readVoicePref(): boolean {
  try {
    return typeof window === "undefined" ? true : window.localStorage.getItem(VOICE_KEY) !== "off";
  } catch {
    return true;
  }
}
export function saveVoicePref(on: boolean) {
  try {
    window.localStorage.setItem(VOICE_KEY, on ? "on" : "off");
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
}
export function readVolume(): number {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(VOLUME_KEY);
    const v = raw === null ? NaN : Number(raw);
    return Number.isFinite(v) && v >= 0 && v <= 100 ? v : 80;
  } catch {
    return 80;
  }
}
export function saveVolume(v: number) {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(Math.round(v)));
  } catch {
    /* as above */
  }
}

/* ------------------------------------------------------------------ the host's voice */

/** The line as it should be spoken: handles read as names ("@night_owl" says "night owl"). */
export function spokenLine(line: string): string {
  return line.replace(/@([A-Za-z0-9_]+)/g, (_, h: string) => h.replace(/_+/g, " "));
}

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const english = voices.filter((v) => /^en(-|_|$)/i.test(v.lang));
  const pool = english.length ? english : voices;
  // A low, warm voice when the device has one we know; the same order everywhere.
  const prefer = [/samantha/i, /daniel/i, /google uk english male/i, /google us english/i, /aria/i, /guy/i, /karen/i, /moira/i];
  for (const re of prefer) {
    const v = pool.find((x) => re.test(x.name));
    if (v) return v;
  }
  return pool.find((v) => v.default) ?? pool[0] ?? null;
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

/** Speaks a host line with the browser's own speech (nothing leaves the device). */
export function speakHost(line: string, volume: number) {
  if (!canSpeak()) return;
  const u = new SpeechSynthesisUtterance(spokenLine(line));
  const voice = pickVoice();
  if (voice) u.voice = voice;
  u.rate = 0.96;
  u.pitch = 0.88;
  u.volume = Math.max(0, Math.min(1, volume / 100));
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

export function hushHost() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/** Called inside the Tune in tap: some browsers only allow speech that a tap started. */
export function unlockSpeech() {
  if (!canSpeak()) return;
  const u = new SpeechSynthesisUtterance(" ");
  u.volume = 0;
  window.speechSynthesis.speak(u);
}
