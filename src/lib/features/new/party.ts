/** A listening party runs on one clock: every song has its second, so everyone hears the same thing. */
export interface PartySpot {
  state: "before" | "on" | "over";
  /** The song on now, or in the short gap after it the next one. */
  index: number;
  /** Seconds into that song. Below 0 in the gap before it. */
  offset: number;
}
export function partySpot(list: Array<{ at_ms: number; duration_ms: number }>, startMs: number, nowMs: number): PartySpot {
  const t = nowMs - startMs;
  if (t < 0 || !list.length) return { state: list.length ? "before" : "over", index: 0, offset: t / 1000 };
  const i = list.findIndex((s) => t < s.at_ms + s.duration_ms);
  return i < 0 ? { state: "over", index: list.length - 1, offset: 0 } : { state: "on", index: i, offset: (t - list[i]!.at_ms) / 1000 };
}
/** Far enough off to jump? A small drift is left alone, because a jump is what people hear. */
export const offBeat = (have: number, want: number): boolean => Math.abs(have - want) > 1.2;

/** The server's clock from one answer: it was read about halfway through the request. */
export const clockGap = (serverMs: number, askedMs: number, gotMs: number): number => serverMs - (askedMs + gotMs) / 2;

export interface Said {
  id: number;
}
/** New messages after the ones already here, once each, without the ones that were taken off. */
export function addSaid<T extends Said>(have: T[], more: T[], gone: number[], max = 200): T[] {
  const off = new Set(gone);
  const all = new Map(have.map((m) => [m.id, m]));
  for (const m of more) all.set(m.id, m);
  return [...all.values()].filter((m) => !off.has(m.id)).sort((a, b) => a.id - b.id).slice(-max);
}
/** "in 4 minutes", "in 20 seconds" */
export function soonText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 90) return `in ${s} ${s === 1 ? "second" : "seconds"}`;
  const m = Math.round(s / 60);
  return m < 60 ? `in ${m} minutes` : `in ${Math.round(m / 60)} ${Math.round(m / 60) === 1 ? "hour" : "hours"}`;
}

export const TOPICS: Array<[key: string, label: string]> = [
  ["prompts", "Style prompts"],
  ["lyrics", "Lyrics"],
  ["vocals", "Singing and voices"],
  ["mixing", "Mixing"],
  ["release", "Putting songs out"],
  ["covers", "Cover art"],
  ["live", "Playing live"],
];
export const topicLabel = (key: string): string => TOPICS.find(([k]) => k === key)?.[1] ?? key;
