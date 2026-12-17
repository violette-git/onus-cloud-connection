/**
 * 9. Weather Takes: other Suno takes of one song, each tied to a moment (a time of day or a kind of
 * weather). The song page cues the take that fits the listener's moment.
 *
 * Privacy: the listener's place never goes to ONUS. With "Match my weather" on, the browser sends a
 * rounded position (or the typed city name) straight to Open-Meteo, a free weather service with no
 * key, and keeps the choice in localStorage on this device only.
 */
import { supabase } from "../supabase";
import { parseSunoUrl } from "../suno";
import { rows } from "./shared";

export type TimeMoment = "morning" | "afternoon" | "evening" | "late_night";
export type WeatherMoment = "clear" | "cloudy" | "rain" | "snow" | "storm" | "hot" | "cold";
export type TakeMoment = TimeMoment | WeatherMoment;

export interface WeatherTake {
  id: string;
  song_id: string;
  moment: TakeMoment;
  suno_url: string;
  suno_song_id: string | null;
  label: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export const MAX_TAKES = 8;
export const TAKE_LABEL_MAX = 60;

export const TIME_MOMENTS: TimeMoment[] = ["morning", "afternoon", "evening", "late_night"];
export const WEATHER_MOMENTS: WeatherMoment[] = ["clear", "cloudy", "rain", "snow", "storm", "hot", "cold"];
export const ALL_MOMENTS: TakeMoment[] = [...TIME_MOMENTS, ...WEATHER_MOMENTS];

/** Names and one-line meanings. `name` fits "the ___ take", `now` fits "cued for ___". */
export const MOMENT_INFO: Record<TakeMoment, { label: string; name: string; now: string; when: string }> = {
  morning: { label: "Morning", name: "morning", now: "the morning", when: "5 AM to noon, on the listener's own clock." },
  afternoon: { label: "Afternoon", name: "afternoon", now: "the afternoon", when: "Noon to 5 PM." },
  evening: { label: "Evening", name: "evening", now: "the evening", when: "5 PM to 9 PM." },
  late_night: { label: "Late night", name: "late night", now: "late night", when: "9 PM to 5 AM." },
  clear: { label: "Clear sky", name: "clear sky", now: "the clear sky", when: "Sun or a clear night, few clouds." },
  cloudy: { label: "Cloudy", name: "cloudy", now: "the grey sky", when: "Grey sky or fog." },
  rain: { label: "Rain", name: "rain", now: "the rain", when: "Drizzle, rain or showers." },
  snow: { label: "Snow", name: "snow", now: "the snow", when: "Snow or snow showers." },
  storm: { label: "Storm", name: "storm", now: "the storm", when: "Thunderstorms." },
  hot: { label: "Hot day", name: "hot day", now: "the heat", when: "30°C (86°F) or warmer." },
  cold: { label: "Cold day", name: "cold day", now: "the cold", when: "5°C (41°F) or colder, like the first cold day of the year." },
};

export const weatherTakeKeys = {
  all: ["weather-takes"] as const,
  song: (songId: string) => ["weather-takes", "song", songId] as const,
};

/* ------------------------------------------------------------------ data */

interface MaybePgError {
  code?: string;
  message?: string;
  status?: number;
}

/**
 * True when the table or its save function is not in the database yet (the migration has not been
 * applied). PostgREST answers PGRST205 / PGRST202 (not in the schema cache); Postgres itself 42P01 / 42883.
 */
export function isFeatureMissing(err: unknown): boolean {
  const e = err as MaybePgError | null;
  if (!e) return false;
  if (e.code && ["PGRST205", "PGRST202", "42P01", "42883"].includes(e.code)) return true;
  return /could not find the (table|function)|schema cache|does not exist/i.test(e.message ?? "");
}

/** Takes of one song, in the creator's order. Null when the feature is not in the database yet. */
export async function listWeatherTakes(songId: string): Promise<WeatherTake[] | null> {
  try {
    return rows<WeatherTake>(await supabase.from("song_weather_takes").select("*").eq("song_id", songId).order("position"));
  } catch (err) {
    if (isFeatureMissing(err)) return null;
    throw err;
  }
}

export interface TakeInput {
  moment: TakeMoment;
  suno_url: string;
  label: string | null;
}

/** Replaces the song's whole set of takes, in this order. Only the song's creator gets past RLS. */
export async function saveWeatherTakes(songId: string, takes: TakeInput[]): Promise<WeatherTake[]> {
  const payload = takes.map((t) => ({ moment: t.moment, suno_url: t.suno_url.trim(), label: t.label?.trim() || null }));
  const { data, error } = await supabase.rpc("set_weather_takes", { p_song: songId, p_takes: payload });
  if (error) throw error;
  return (data ?? []) as WeatherTake[];
}

/** A take link must be a full Suno song page, so the official player can load it. Returns the song id. */
export function takeSongId(url: string): string | null {
  const p = parseSunoUrl(url);
  return p?.kind === "song" ? p.id : null;
}

/* ------------------------------------------------------------------ matching */

export function timeMomentAt(date: Date): TimeMoment {
  const h = date.getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 21) return "evening";
  return "late_night";
}

export interface WeatherNow {
  /** Open-Meteo / WMO weather code. */
  code: number;
  tempC: number;
}

/** The sky from a WMO weather code, as used by Open-Meteo. */
export function skyFromCode(code: number): WeatherMoment | null {
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3 || code === 45 || code === 48) return "cloudy";
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95 && code <= 99) return "storm";
  return null;
}

/** Every weather moment that fits right now: the sky, plus hot or cold. */
export function weatherMoments(w: WeatherNow): WeatherMoment[] {
  const out: WeatherMoment[] = [];
  const sky = skyFromCode(w.code);
  if (sky) out.push(sky);
  if (w.tempC >= 30) out.push("hot");
  if (w.tempC <= 5) out.push("cold");
  return out;
}

export interface TakePick {
  /** The take to cue, or null for the song's own link. */
  take: WeatherTake | null;
  /** Why it was picked: "weather", "time" or "none" (nothing fit, so the song's own take). */
  reason: "weather" | "time" | "none";
}

/**
 * Weather beats time of day, because it is rarer. When more than one weather moment fits (rain and
 * cold), the take higher in the creator's list wins.
 */
export function pickTake(takes: WeatherTake[], now: Date, weather: WeatherNow | null): TakePick {
  const ordered = [...takes].sort((a, b) => a.position - b.position);
  if (weather) {
    const fits = new Set<TakeMoment>(weatherMoments(weather));
    const hit = ordered.find((t) => fits.has(t.moment));
    if (hit) return { take: hit, reason: "weather" };
  }
  const time = timeMomentAt(now);
  const hit = ordered.find((t) => t.moment === time);
  if (hit) return { take: hit, reason: "time" };
  return { take: null, reason: "none" };
}

/* ------------------------------------------------------------------ the listener's place (this device only) */

export type PlaceChoice = { kind: "time" } | { kind: "place"; source: "device" | "city"; name: string; lat: number; lon: number };

const PLACE_KEY = "onus:weather-place";

/** About 11 km: enough for the weather, not enough to find a home. */
export function roundCoord(n: number): number {
  return Math.round(n * 10) / 10;
}

export function readPlace(): PlaceChoice {
  if (typeof window === "undefined") return { kind: "time" };
  try {
    const raw = window.localStorage.getItem(PLACE_KEY);
    if (!raw) return { kind: "time" };
    const v = JSON.parse(raw) as Partial<PlaceChoice & { kind: string }>;
    if (v.kind === "place" && typeof v.lat === "number" && typeof v.lon === "number" && Number.isFinite(v.lat) && Number.isFinite(v.lon)) {
      return { kind: "place", source: v.source === "city" ? "city" : "device", name: typeof v.name === "string" ? v.name.slice(0, 120) : "", lat: roundCoord(v.lat), lon: roundCoord(v.lon) };
    }
  } catch {
    /* unreadable or blocked storage: fall back to time of day */
  }
  return { kind: "time" };
}

export function savePlace(p: PlaceChoice) {
  if (typeof window === "undefined") return;
  try {
    if (p.kind === "time") window.localStorage.removeItem(PLACE_KEY);
    else window.localStorage.setItem(PLACE_KEY, JSON.stringify({ ...p, lat: roundCoord(p.lat), lon: roundCoord(p.lon) }));
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
}

/* ------------------------------------------------------------------ Open-Meteo (free, no key) */

const TIMEOUT_MS = 8000;

function timeoutSignal(): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(TIMEOUT_MS) : undefined;
}

export async function fetchWeatherNow(lat: number, lon: number): Promise<WeatherNow> {
  const u = new URL("https://api.open-meteo.com/v1/forecast");
  u.searchParams.set("latitude", String(roundCoord(lat)));
  u.searchParams.set("longitude", String(roundCoord(lon)));
  u.searchParams.set("current", "temperature_2m,weather_code");
  u.searchParams.set("timezone", "auto");
  const res = await fetch(u.toString(), { signal: timeoutSignal(), credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error("The weather service did not answer.");
  const data = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
  const code = data.current?.weather_code;
  const tempC = data.current?.temperature_2m;
  if (typeof code !== "number" || typeof tempC !== "number") throw new Error("The weather service sent something unexpected.");
  return { code, tempC };
}

export interface CityResult {
  id: number;
  name: string;
  detail: string;
  lat: number;
  lon: number;
}

export async function searchCity(name: string): Promise<CityResult[]> {
  const q = name.trim();
  if (q.length < 2) return [];
  const u = new URL("https://geocoding-api.open-meteo.com/v1/search");
  u.searchParams.set("name", q.slice(0, 80));
  u.searchParams.set("count", "5");
  u.searchParams.set("language", "en");
  u.searchParams.set("format", "json");
  const res = await fetch(u.toString(), { signal: timeoutSignal(), credentials: "omit", referrerPolicy: "no-referrer" });
  if (!res.ok) throw new Error("The place search did not answer.");
  const data = (await res.json()) as { results?: Array<{ id: number; name: string; admin1?: string; country?: string; latitude: number; longitude: number }> };
  return (data.results ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(", "),
    lat: roundCoord(r.latitude),
    lon: roundCoord(r.longitude),
  }));
}

/** Asks the browser once, after the listener pressed the button. Coordinates are rounded straight away. */
export function askDevicePosition(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("This browser cannot share a location. Type a city instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: roundCoord(pos.coords.latitude), lon: roundCoord(pos.coords.longitude) }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location is turned off for this site. Type a city instead."
              : "Your location could not be found just now. Type a city instead.",
          ),
        ),
      { enableHighAccuracy: false, maximumAge: 30 * 60 * 1000, timeout: 15000 },
    );
  });
}
