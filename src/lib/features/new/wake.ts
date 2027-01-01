/** The wake-up song: what a plan holds and how it is said. No imports, so wake.test.mjs loads this file directly. */

export type WakeKind = "station" | "liked" | "playlist" | "song";
export interface WakePlan {
  on: boolean;
  hour: number;
  minute: number;
  /** 1 (Monday) to 7 (Sunday). Empty: once. */
  days: number[];
  kind: WakeKind;
  /** The channel, playlist or song. */
  id: string;
  name: string;
  artist?: string;
  art?: string;
  /** Where a song's file is. */
  audio?: string;
}

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function daysText(days: number[]): string {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (!d.length) return "Once";
  if (d.length === 7) return "Every day";
  if (d.join() === "1,2,3,4,5") return "Weekdays";
  if (d.join() === "6,7") return "Weekends";
  return d.map((n) => DAY_SHORT[n - 1]).join(", ");
}

/** "07:30" for a time field, and back. Null for anything that is not a time. */
export const timeValue = (hour: number, minute: number): string => `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
export function readTime(v: string): { hour: number; minute: number } | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(v);
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

/** "Tomorrow at 7:30 AM", "Today at 9:05 PM", "Friday at 7:30 AM", in the reader's own clock. */
export function whenText(at: number, now: number, locale?: string): string {
  const t = new Date(at);
  const clock = t.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const away = Math.round((day(t) - day(new Date(now))) / 86_400_000);
  const name = away <= 0 ? "Today" : away === 1 ? "Tomorrow" : t.toLocaleDateString(locale, { weekday: "long" });
  return `${name} at ${clock}`;
}
