/** "Seen" under what you wrote: worked out from messages.read_at and, in a group, from when each person last looked. */

/** Nobody was told about this before it went live, so what was read earlier isn't shown. */
export const SEEN_SINCE = "2026-12-31T05:06:00Z";
const after = (a: string, b: string) => Date.parse(a) >= Date.parse(b);

interface Said {
  id: string;
  sender_id: string;
  created_at: string;
  read_at: string | null;
  deleted_at?: string | null;
}

/** Between two people: which of my messages get a line, and when it was seen. null = sent, not seen. */
export function seenBetween(messages: Said[], me: string | undefined): Map<string, string | null> {
  const out = new Map<string, string | null>();
  const mine = messages.filter((m) => m.sender_id === me && !m.deleted_at && after(m.created_at, SEEN_SINCE));
  const newest = mine.at(-1);
  if (!newest) return out;
  out.set(newest.id, newest.read_at);
  // The newest isn't seen yet: the last one that is says how far they got.
  if (!newest.read_at) {
    const last = mine.filter((m) => m.read_at).at(-1);
    if (last) out.set(last.id, last.read_at);
  }
  return out;
}

interface Looker {
  id: string;
  joined_at?: string;
  /** Empty when they or you don't show it. */
  seen_at?: string | null;
}

/** In a group: who saw this message. `all` when that is everyone it was sent to. */
export function seenInGroup<P extends Looker>(people: P[], me: string | undefined, createdAt: string): { who: P[]; all: boolean } | null {
  if (!after(createdAt, SEEN_SINCE)) return null;
  const others = people.filter((p) => p.id !== me && (!p.joined_at || after(createdAt, p.joined_at)));
  const who = others.filter((p) => p.seen_at && after(p.seen_at, createdAt));
  return { who, all: who.length > 1 && who.length === others.length };
}

/** "Seen 10:42 PM" today, "Seen Dec 30" before that. */
export function seenWords(at: string, now = new Date()): string {
  const d = new Date(at);
  const today = d.toDateString() === now.toDateString();
  return `Seen ${today ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
}
