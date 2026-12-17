/** Shared bits for Take Lineup, Happy Accident Vault and Prompt Detective (ideas 3, 4, 5). */
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import type { AccidentKind, ProfileMini } from "../../lib/types";
import { uniqueIds } from "../../lib/features/shared";

/** Plain names and one-line meanings for each kind of happy accident. */
export const ACCIDENT_LABEL: Record<AccidentKind, { label: string; blurb: string }> = {
  key_change: { label: "Surprise key change", blurb: "The song moves up or down to a new key nobody asked for." },
  stray_ad_lib: { label: "Stray ad lib", blurb: "An extra shout, word or hum appears out of nowhere." },
  surprise_instrument: { label: "Instrument out of nowhere", blurb: "A sound shows up that was not in the prompt, like a choir or a horn." },
  genre_swerve: { label: "Genre swerve", blurb: "The song turns into a different style for a while." },
  vocal_glitch: { label: "Vocal glitch", blurb: "The voice does something odd that works anyway." },
  lyric_twist: { label: "Lyric twist", blurb: "The words change in a way the writer did not plan." },
  other: { label: "Something else", blurb: "Any other surprise worth keeping." },
};

/** Common style tags offered as quick picks in Prompt Detective. People can type their own too. */
export const STYLE_TAG_PRESETS = [
  "pop",
  "r&b",
  "soul",
  "hip hop",
  "rock",
  "indie",
  "folk",
  "country",
  "house",
  "lo-fi",
  "jazz",
  "gospel",
  "ambient",
  "cinematic",
  "female vocals",
  "male vocals",
  "choir",
  "piano",
  "acoustic guitar",
  "synth",
  "upbeat",
  "melancholic",
  "dreamy",
  "dark",
] as const;

/** Value for an <input type="datetime-local"> some days from now, in local time. */
export function localInputValue(daysAhead: number, hour = 20): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  return toLocalInput(d);
}

export function toLocalInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** datetime-local text to an ISO time, or null when empty or not a date. */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A date and time in the reader's own words, like "Fri, Dec 19, 8:00 PM". */
export function whenText(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** "2 days 4 hours", "3 hours 10 minutes", "5 minutes". Null when the time has passed. */
export function timeLeft(iso: string, now: number): string | null {
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return null;
  const mins = Math.ceil(ms / 60000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (days > 0) return hours > 0 ? `${unit(days, "day")} ${unit(hours, "hour")}` : unit(days, "day");
  if (hours > 0) return m > 0 ? `${unit(hours, "hour")} ${unit(m, "minute")}` : unit(hours, "hour");
  return unit(Math.max(m, 1), "minute");
}

/** The current time, refreshed every 30 seconds, for countdowns. */
export function useNow(intervalMs = 30000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

const PROFILE_COLS = "id,handle,display_name,avatar_url";

/** Small profiles for a list of user ids (for views that do not embed them). */
export function useProfiles(ids: string[]) {
  const list = uniqueIds(ids);
  return useQuery({
    queryKey: ["profiles-by-id", list.join(",")],
    enabled: list.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_COLS).in("id", list);
      if (error) throw error;
      return new Map(((data ?? []) as ProfileMini[]).map((p) => [p.id ?? "", p]));
    },
  });
}

/** True when the error is Postgres "already exists". */
export function isDuplicate(err: unknown): boolean {
  return (err as { code?: string } | null)?.code === "23505";
}

/** Shared limits for these three features (kept here so they do not touch the site-wide LIMITS). */
export const IDEAS_C_LIMITS = {
  title: { min: 3, max: 90 },
  prompt: { max: 1000 },
  takeLabel: { max: 60 },
  reason: { max: 500 },
  accidentNote: { max: 300 },
  promptNote: { max: 1000 },
  tags: { max: 20, length: 40 },
  maxSeconds: 3600,
} as const;
