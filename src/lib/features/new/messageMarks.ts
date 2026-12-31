/** The emoji on messages and the reading of a finger: the parts of message actions that need no network. */

/** The six under your thumb, then the rest. The database takes these and no others (message_reactions_emoji). */
export const QUICK_EMOJI = ["❤️", "👍", "😂", "🔥", "😮", "😢"] as const;
export const MORE_EMOJI = ["🙏", "👏", "🎉", "💯", "🤯", "👀", "😍", "😎", "🤔", "😅", "😭", "😡", "👎", "💀", "🎧", "🎤", "🎵", "🎹", "🥁", "🎸", "💪", "🤝", "✨", "🚀"] as const;
export const EMOJI_NAMES: Record<string, string> = {
  "❤️": "heart", "👍": "thumbs up", "😂": "laughing", "🔥": "fire", "😮": "surprised", "😢": "sad", "🙏": "thank you", "👏": "applause", "🎉": "party", "💯": "one hundred",
  "🤯": "mind blown", "👀": "eyes", "😍": "heart eyes", "😎": "cool", "🤔": "thinking", "😅": "phew", "😭": "crying", "😡": "angry", "👎": "thumbs down", "💀": "dead",
  "🎧": "headphones", "🎤": "microphone", "🎵": "music note", "🎹": "keys", "🥁": "drum", "🎸": "guitar", "💪": "strong", "🤝": "handshake", "✨": "sparkles", "🚀": "rocket",
};

/** One emoji on a message: how many people, and whether you are one of them. */
export interface Mark {
  e: string;
  n: number;
  me: boolean;
}

/** Rows as the database keeps them, folded: the emoji that came first stays first. People you blocked don't count. */
export function foldMarks(rows: ReadonlyArray<{ emoji: string; user_id: string; created_at?: string }> | null | undefined, me: string | undefined, blocked?: ReadonlySet<string>): Mark[] {
  const out = new Map<string, Mark>();
  for (const r of [...(rows ?? [])].sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? ""))) {
    if (blocked?.has(r.user_id)) continue;
    const m = out.get(r.emoji) ?? { e: r.emoji, n: 0, me: false };
    m.n++;
    if (r.user_id === me) m.me = true;
    out.set(r.emoji, m);
  }
  return [...out.values()];
}

/** What you just pressed shows at once, before the answer is back. `pressed`: emoji to on or off. */
export function pressMarks(marks: Mark[], pressed: Readonly<Record<string, boolean>>): Mark[] {
  const out = marks.map((m) => (m.e in pressed && pressed[m.e] !== m.me ? { ...m, me: !m.me, n: m.n + (m.me ? -1 : 1) } : m)).filter((m) => m.n > 0);
  for (const [e, on] of Object.entries(pressed)) if (on && !marks.some((m) => m.e === e)) out.push({ e, n: 1, me: true });
  return out;
}

/** How far a message follows a swipe to the right, and when letting go means reply. */
export const SWIPE_READY = 56;
/** The outer strip of the screen belongs to the phone's own back gesture. */
export const EDGE = 28;
/** The first few pixels decide: a swipe to the right is ours, everything else is the page's (scrolling, or nothing). */
export function readMove(dx: number, dy: number): "wait" | "swipe" | "page" {
  if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return "wait";
  return dx > 0 && dx > Math.abs(dy) * 1.4 ? "swipe" : "page";
}
/** It follows the finger, then pulls back, so it never leaves the screen. */
export const swipeAt = (dx: number): number => (dx <= 0 ? 0 : dx <= 64 ? dx : 64 + (dx - 64) * 0.2);

/**
 * Where the menu goes: the message stays where it is when emoji fit above it and the actions below, and moves only as
 * much as it must. On a screen too small for all of it the message leaves and the menu scrolls.
 */
export function menuSpot(box: { top: number; height: number }, view: { top: number; height: number }, bar: number, list: number, pad = 10): { top: number; lift: number; max: number } {
  const room = view.height - pad * 2;
  const most = Math.min(box.height, Math.max(0, room - bar - list - 16), Math.round(view.height * 0.42));
  const lift = most >= Math.min(box.height, 36) ? most : 0;
  const all = Math.min(room, bar + list + (lift ? lift + 16 : 8));
  const top = Math.max(view.top + pad, Math.min(box.top - bar - 8, view.top + view.height - pad - all));
  return { top, lift, max: room };
}
