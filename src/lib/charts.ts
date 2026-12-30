// The charts beside the Top 100: their names, their words and reading rpc charts and charts_menu
// (supabase/migrations/20261230060000_onus_trending_charts.sql). No React and no Supabase here.

import type { Song } from "./types";
import { mergeRanked, readHotRows, readHosts, withHosts, type TrendingSong } from "./trending";

export type ChartKind = "rising" | "following" | "new_artists" | "gems" | "genre" | "month" | "all_time" | "week";

/** What the row of charts offers, in order. "top" is the Top 100 itself. */
export const CHART_CHIPS: Array<{ key: "top" | ChartKind; label: string }> = [
  { key: "top", label: "Top 100" },
  { key: "rising", label: "Rising now" },
  { key: "genre", label: "By channel" },
  { key: "new_artists", label: "New artists" },
  { key: "gems", label: "Hidden gems" },
  { key: "following", label: "Following" },
  { key: "month", label: "By month" },
  { key: "all_time", label: "All time" },
  { key: "week", label: "Past weeks" },
];

export interface ChartsMenu {
  channels: Array<{ id: string; name: string }>;
  months: string[];
  weeks: string[];
}
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export function readMenu(data: unknown): ChartsMenu {
  const d = (data ?? {}) as Record<string, unknown>;
  const channels = Array.isArray(d.channels) ? d.channels.flatMap((c) => (typeof c?.id === "string" && typeof c?.name === "string" ? [{ id: c.id as string, name: c.name as string }] : [])) : [];
  return { channels, months: strings(d.months), weeks: strings(d.weeks) };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (key: string): string => `${MONTHS[Number(key.slice(5, 7)) - 1] ?? key} ${key.slice(0, 4)}`;
export const weekName = (day: string): string => `Week to ${(MONTHS[Number(day.slice(5, 7)) - 1] ?? "").slice(0, 3)} ${Number(day.slice(8, 10))}`;

/** What a second row offers for a kind that needs one: channels, months or weeks. */
export function chartChoices(kind: string, menu: ChartsMenu | undefined): Array<{ key: string; label: string }> {
  if (kind === "genre") return (menu?.channels ?? []).map((c) => ({ key: c.id, label: c.name }));
  if (kind === "month") return (menu?.months ?? []).map((m) => ({ key: m, label: monthName(m) }));
  if (kind === "week") return (menu?.weeks ?? []).map((w) => ({ key: w, label: weekName(w) }));
  return [];
}

export interface ChartWords {
  title: string;
  line: string;
  /** Over the songs that only fill the list. */
  more: string;
  empty: string;
}
export function chartWords(kind: ChartKind, label = ""): ChartWords {
  switch (kind) {
    case "rising":
      return { title: "Rising now", line: "Songs that got more love in the last 24 hours than on their usual day.", more: "", empty: "Nothing is rising right now. A like, a comment or a play today can start it." };
    case "genre":
      return { title: `Top on ${label}`, line: `The songs ONUS ${label} plays, ranked the same way as the Top 100.`, more: "Hardly heard yet", empty: "No songs on this channel yet." };
    case "new_artists":
      return { title: "New artists", line: "Artists whose first song came in the last 60 days. Only their first songs count, one place each.", more: "Nobody found these yet", empty: "No new artists in the last 60 days." };
    case "gems":
      return { title: "Hidden gems", line: "Heard by few people, and loved by the ones who heard them.", more: "", empty: "No hidden gems right now. Like a song hardly anyone has heard, and it can show up here." };
    case "following":
      return { title: "Following", line: "What the people you follow like, talk about and keep right now.", more: "New from people you follow", empty: "The people you follow have been quiet for two weeks. Follow a few more to fill this up." };
    case "month":
      return { title: label, line: "Everything songs got in this month. Nothing fades here.", more: "", empty: "Nothing counted in this month." };
    case "all_time":
      return { title: "All time", line: "Everything a song ever got. Nothing fades here.", more: "", empty: "Nothing counted yet." };
    case "week":
      return { title: label, line: "The Top 100 as it stood when that week ended.", more: "", empty: "No chart was kept for that week." };
  }
}

export const SECOND_LOOK = "Second look";
export const SECOND_LOOK_LINE = "Songs few people have heard, however old they are. New picks every day.";

export interface ChartResult {
  items: TrendingSong[];
  next: Song[];
}
/** Splits rpc charts into the ranked songs and the ones that fill the list, in the rpc's order. */
export function splitChart(data: unknown, songs: Song[]): ChartResult {
  const fills = new Set(Array.isArray(data) ? data.filter((r) => r?.ranked === false).map((r) => r.song_id as string) : []);
  const all = mergeRanked(readHotRows(data), songs);
  return { items: all.filter((i) => !fills.has(i.song.id)), next: withHosts(all.filter((i) => fills.has(i.song.id)).map((i) => i.song), readHosts(data)) };
}
