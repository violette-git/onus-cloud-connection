/**
 * The songs this person added a moment ago, for the box and its last screen. A phone shares one song at a time and
 * may open ONUS anew for each, so the list is kept for this window (never on the server) for a few hours.
 */
export interface JustAdded {
  id: string;
  title: string;
}
type Kept = JustAdded & { at: number };
type Store = Pick<Storage, "getItem" | "setItem">;

const HOURS = 3 * 60 * 60 * 1000;
const MOST = 100;
const keyOf = (uid: string) => `onus:just-added:${uid}`;

function store(): Store | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function read(uid: string, s: Store | null, now: number): Kept[] {
  try {
    const list = JSON.parse(s?.getItem(keyOf(uid)) ?? "[]") as unknown;
    if (!Array.isArray(list)) return [];
    return (list as Kept[]).filter((x) => typeof x?.id === "string" && typeof x.title === "string" && now - x.at < HOURS);
  } catch {
    return [];
  }
}

/** Newest first. */
export const justAdded = (uid: string, s = store(), now = Date.now()): JustAdded[] => read(uid, s, now).map(({ id, title }) => ({ id, title }));

export function rememberAdded(uid: string, songs: JustAdded[], s = store(), now = Date.now()): void {
  const ids = new Set(songs.map((x) => x.id));
  const list = [...songs.map((x) => ({ id: x.id, title: x.title, at: now })), ...read(uid, s, now).filter((x) => !ids.has(x.id))].slice(0, MOST);
  try {
    s?.setItem(keyOf(uid), JSON.stringify(list));
  } catch {
    // Storage full or blocked: the songs are up all the same.
  }
}
