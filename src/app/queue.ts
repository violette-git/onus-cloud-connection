/**
 * The song queue, as plain data. No imports that run, so queue.test.mjs loads this file directly.
 * The one playing is always list[index]; nothing here ever moves the listener to another song.
 */
export interface QueueTrack {
  id: string;
  title: string;
  /** Without the @. */
  handle: string | null;
  cover_url: string | null;
  /** Full address of the audio file. */
  audio: string;
  explicit: boolean;
  /** 0 when not known. */
  duration_ms: number;
  made_with: string | null;
  model_version: string | null;
  ai_level: string | null;
}

export interface SongQueue {
  list: QueueTrack[];
  index: number;
  /** Where it came from, in words: "Liked songs", "Trending". */
  from: string;
}

export const EMPTY_QUEUE: SongQueue = { list: [], index: 0, from: "" };

export const current = (q: SongQueue): QueueTrack | null => q.list[q.index] ?? null;

/** A queue starting on one song. Repeats of a song are dropped, so its place is never in doubt. */
export function makeQueue(tracks: readonly QueueTrack[], startId: string, from: string): SongQueue {
  const seen = new Set<string>();
  const list = tracks.filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)));
  return { list, index: Math.max(0, list.findIndex((t) => t.id === startId)), from };
}

/** Puts a song right after the one playing, moving it there when it was already in the queue. */
export function playNext(q: SongQueue, track: QueueTrack): SongQueue {
  const cur = current(q);
  if (!cur) return { list: [track], index: 0, from: "Your queue" };
  if (cur.id === track.id) return q;
  const list = q.list.filter((t) => t.id !== track.id);
  const index = list.findIndex((t) => t.id === cur.id);
  list.splice(index + 1, 0, track);
  return { ...q, list, index };
}

/** Puts a song at the end. A song already waiting keeps its place. */
export function playLast(q: SongQueue, track: QueueTrack): SongQueue {
  if (!current(q)) return { list: [track], index: 0, from: "Your queue" };
  return q.list.some((t) => t.id === track.id) ? q : { ...q, list: [...q.list, track] };
}

/** Takes a waiting song out. The one playing stays. */
export function takeOut(q: SongQueue, id: string): SongQueue {
  const cur = current(q);
  if (!cur || cur.id === id) return q;
  const list = q.list.filter((t) => t.id !== id);
  return { ...q, list, index: list.findIndex((t) => t.id === cur.id) };
}

/** Moves a waiting song one place up or down. */
export function nudge(q: SongQueue, id: string, by: -1 | 1): SongQueue {
  const cur = current(q);
  const at = q.list.findIndex((t) => t.id === id);
  const to = at + by;
  if (!cur || at < 0 || to < 0 || to >= q.list.length) return q;
  const list = [...q.list];
  [list[at], list[to]] = [list[to]!, list[at]!];
  return { ...q, list, index: list.findIndex((t) => t.id === cur.id) };
}

/** Shuffles everything after the one playing. */
export function shuffleRest(q: SongQueue, random: () => number = Math.random): SongQueue {
  const rest = q.list.slice(q.index + 1);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  return { ...q, list: [...q.list.slice(0, q.index + 1), ...rest] };
}

/** Puts the songs back in the order they had before a shuffle. Songs added since go after them. */
export function unshuffle(q: SongQueue, order: readonly string[]): SongQueue {
  const cur = current(q);
  if (!cur) return q;
  const place = new Map(order.map((id, i) => [id, i]));
  const list = q.list.map((t, i) => ({ t, k: place.get(t.id) ?? order.length + i })).sort((a, b) => a.k - b.k).map((x) => x.t);
  return { ...q, list, index: list.findIndex((t) => t.id === cur.id) };
}

/** The place to go for Next or at the end of a song: null when the queue is over. */
export function nextIndex(q: SongQueue, wrap: boolean): number | null {
  if (q.index + 1 < q.list.length) return q.index + 1;
  return wrap && q.list.length > 0 ? 0 : null;
}

/** Reads a saved queue back. Anything that does not look right gives an empty one. */
export function readQueue(raw: string | null): SongQueue {
  try {
    const v = JSON.parse(raw ?? "null") as SongQueue | null;
    if (!v || !Array.isArray(v.list) || !Number.isInteger(v.index)) return EMPTY_QUEUE;
    const list = v.list.filter((t) => t && typeof t.id === "string" && typeof t.title === "string" && typeof t.audio === "string" && t.audio);
    if (list.length !== v.list.length || !list[v.index]) return EMPTY_QUEUE;
    return { list, index: v.index, from: typeof v.from === "string" ? v.from : "" };
  } catch {
    return EMPTY_QUEUE;
  }
}
