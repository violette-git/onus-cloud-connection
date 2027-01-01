/**
 * What a signed-in listener does that trending counts and no other table holds: a song played, heard to the end,
 * opened from a shared link, or an artist followed from it. Sent to supabase.rpc('note_signal'), which keeps no
 * name (supabase/migrations/20261226220000_onus_trending_score.sql) and decides what counts.
 * Only src/lib/track.ts calls send(): nothing goes out signed out, or with usage counts switched off.
 */
import { supabase } from "./supabase";
import { finishAt } from "./trending";

export type SignalKind = "play" | "finish" | "share" | "follow";

const MINUTE = 60_000;

/* ---------------- where a play came from ---------------- */
let pressed: { id: string; at: number } | null = null;
/** A song was pressed on the chart itself. A play of it soon after is the chart's doing, and counts half. */
export function markChartPress(songId: string): void {
  pressed = { id: songId, at: Date.now() };
}
/** For a list's onClickCapture: the row's data-chart-song says which song was pressed. */
export function chartPressed(e: { target: EventTarget | null }): void {
  const id = (e.target as Element | null)?.closest?.("[data-chart-song]")?.getAttribute("data-chart-song");
  if (id) markChartPress(id);
}
export const fromChart = (songId: string): boolean => pressed?.id === songId && Date.now() - pressed.at < 10 * MINUTE;

/* ---------------- hearing a song to the end ---------------- */
const started = new Map<string, number>();
/** True once for each play, when enough of the song was heard. Safe to ask on every tick of a player. */
export function heardEnough(songId: string, seconds: number, length: number): boolean {
  const at = started.get(songId);
  const need = finishAt(length);
  if (at === undefined || need === null || seconds < need || Date.now() - at < need * 800) return false;
  started.delete(songId);
  return true;
}

/* ---------------- the song page an artist was found on ---------------- */
let page: { owner: string; song: string; at: number } | null = null;
export function rememberSong(owner: string, song: string): void {
  page = { owner, song, at: Date.now() };
}
/** The song of this artist looked at in the last half hour, for a follow that came from it. */
export const songThatLedTo = (owner: string): string | null => (page && page.owner === owner && Date.now() - page.at < 30 * MINUTE ? page.song : null);

/* ---------------- shared links ---------------- */
const VIA = "onus.via";
const MINE = "onus.shared";
const read = (kind: "localStorage" | "sessionStorage", key: string): string => {
  try {
    return window[kind].getItem(key) ?? "";
  } catch {
    return "";
  }
};
const write = (kind: "localStorage" | "sessionStorage", key: string, v: string) => {
  try {
    window[kind].setItem(key, v);
  } catch {
    /* storage blocked: the share is not counted */
  }
};
/** The address to share for a page: a song's says it was shared. */
export const shareUrl = (origin: string, path: string): string => `${origin}${path}${/^\/songs\/[0-9a-f-]{36}$/i.test(path) ? "?via=share" : ""}`;
/** This browser shared the song itself, so opening its own link is not somebody brought in. */
export function rememberMyShare(path: string): void {
  const list = read("localStorage", MINE).split(",").filter(Boolean);
  write("localStorage", MINE, [path.split("/").pop() ?? "", ...list].slice(0, 200).join(","));
}
/** Opened from a shared link: kept for this visit, so it still counts for someone who signs up first. */
export function rememberArrival(songId: string): void {
  if (!read("localStorage", MINE).split(",").includes(songId)) write("sessionStorage", VIA, songId);
}
export function takeArrival(songId: string): boolean {
  if (read("sessionStorage", VIA) !== songId) return false;
  write("sessionStorage", VIA, "");
  return true;
}

/* ---------------- sending ---------------- */
export async function send(kind: SignalKind, songId: string): Promise<void> {
  if (kind === "play") started.set(songId, Date.now());
  const chart = kind === "play" || kind === "finish" ? fromChart(songId) : false;
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.rpc("note_signal", { p_kind: kind, p_song: songId, p_from_chart: chart });
  } catch {
    /* best effort, like every count */
  }
}
