/**
 * Song conversations: pure helpers for Reddit-style comment trees, vote scores and sorting.
 * No React and no Supabase here, so scripts/conversation-test.mjs can check it in Node.
 */

/** The fixed reaction set. Must match the reactions.emoji check in the database. */
export const REACTION_EMOJIS = ["❤️", "😂", "😮", "😢", "🤯", "🎧", "👏", "💀"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

/** Names for screen readers and tooltips. */
export const REACTION_NAMES: Record<ReactionEmoji, string> = {
  "❤️": "love",
  "😂": "laughing",
  "😮": "surprised",
  "😢": "sad",
  "🤯": "mind blown",
  "🎧": "headphones on",
  "👏": "applause",
  "💀": "dead",
};

export function isReactionEmoji(x: string): x is ReactionEmoji {
  return (REACTION_EMOJIS as readonly string[]).includes(x);
}

export type SortMode = "best" | "top" | "new" | "moment";
export const SORT_MODES: Array<{ key: SortMode; label: string; hint: string }> = [
  { key: "best", label: "Best", hint: "Most liked, with fair room for new comments" },
  { key: "top", label: "Top", hint: "Most upvotes minus downvotes" },
  { key: "new", label: "New", hint: "Newest first" },
];

/** Only where enough comments point at a moment of the song (lib/features/new/moments.ts). */
export const MOMENT_SORT: (typeof SORT_MODES)[number] = { key: "moment", label: "By moment", hint: "In the order of the song" };

/** The choices kept on this device. "By moment" is for one song, so it is not. */
export function isSortMode(x: unknown): x is SortMode {
  return x === "best" || x === "top" || x === "new";
}

/** The fields the tree needs. Any extra fields on the rows ride along untouched. */
export interface FlatComment {
  id: string;
  parent_id: string | null;
  created_at: string;
  at_ms?: number | null;
}

export interface Score {
  ups: number;
  downs: number;
}

export interface TreeNode<C extends FlatComment = FlatComment> {
  comment: C;
  /** Top-level comments are depth 1. */
  depth: number;
  children: Array<TreeNode<C>>;
  /** Every reply under this one, at any depth. */
  descendants: number;
  ups: number;
  downs: number;
}

/**
 * Wilson score lower bound (95%): Reddit's "Best". A comment with 9 ups and 1 down ranks
 * above one with 1 up and 0 downs, because the bound is honest about small samples.
 */
export function wilsonLowerBound(ups: number, downs: number, z = 1.959964): number {
  const u = Math.max(0, ups);
  const n = u + Math.max(0, downs);
  if (n === 0) return 0;
  const p = u / n;
  const z2 = z * z;
  const centre = p + z2 / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return (centre - margin) / (1 + z2 / n);
}

export function netScore(s: Score | undefined): number {
  return s ? s.ups - s.downs : 0;
}

function ms(value: string): number {
  const t = Date.parse(value);
  return Number.isFinite(t) ? t : 0;
}

/** Comparator for one sort mode. Ties fall back to newer first, then id, so the order is stable. */
export function compareNodes(mode: SortMode) {
  return (a: Pick<TreeNode, "comment" | "ups" | "downs">, b: Pick<TreeNode, "comment" | "ups" | "downs">): number => {
    const newer = ms(b.comment.created_at) - ms(a.comment.created_at);
    const byId = a.comment.id < b.comment.id ? -1 : a.comment.id > b.comment.id ? 1 : 0;
    if (mode === "new") return newer || byId;
    if (mode === "moment") {
      const [x, y] = [a.comment.at_ms ?? Infinity, b.comment.at_ms ?? Infinity];
      if (x !== y) return x < y ? -1 : 1;
    }
    const net = b.ups - b.downs - (a.ups - a.downs);
    if (mode === "top") return net || newer || byId;
    const wilson = wilsonLowerBound(b.ups, b.downs) - wilsonLowerBound(a.ups, a.downs);
    return (Math.abs(wilson) > 1e-12 ? Math.sign(wilson) : 0) || net || newer || byId;
  };
}

/**
 * Build a tree from flat comments joined by parent_id, sorted at every level.
 * A reply whose parent is missing (not loaded, or a loop) becomes a top-level comment, so nothing is lost.
 * Depth is capped at maxDepth: anything deeper is attached at the deepest allowed level.
 */
export function buildTree<C extends FlatComment>(
  flat: readonly C[],
  opts: { sort?: SortMode; scores?: ReadonlyMap<string, Score>; maxDepth?: number } = {},
): Array<TreeNode<C>> {
  const sort = opts.sort ?? "best";
  const maxDepth = Math.max(1, opts.maxDepth ?? Number.POSITIVE_INFINITY);
  const byId = new Map<string, C>();
  for (const c of flat) if (!byId.has(c.id)) byId.set(c.id, c);

  // A parent chain that loops (bad data) is cut at the first repeat: that comment becomes a root.
  const rootOf = new Map<string, string | null>();
  const effectiveParent = (c: C): string | null => {
    if (rootOf.has(c.id)) return rootOf.get(c.id)!;
    let parent: string | null = c.parent_id && byId.has(c.parent_id) && c.parent_id !== c.id ? c.parent_id : null;
    if (parent) {
      const seen = new Set<string>([c.id]);
      let cur: string | null = parent;
      while (cur) {
        if (seen.has(cur)) {
          parent = null;
          break;
        }
        seen.add(cur);
        const next: C | undefined = byId.get(cur);
        cur = next && next.parent_id && byId.has(next.parent_id) ? next.parent_id : null;
      }
    }
    rootOf.set(c.id, parent);
    return parent;
  };

  const kids = new Map<string | null, C[]>();
  for (const c of byId.values()) {
    const p = effectiveParent(c);
    const list = kids.get(p);
    if (list) list.push(c);
    else kids.set(p, [c]);
  }

  const cmp = compareNodes(sort);
  const make = (c: C, depth: number): TreeNode<C> => {
    const s = opts.scores?.get(c.id);
    return { comment: c, depth, children: [], descendants: 0, ups: s?.ups ?? 0, downs: s?.downs ?? 0 };
  };
  const grow = (node: TreeNode<C>) => {
    const direct = kids.get(node.comment.id) ?? [];
    const childDepth = Math.min(node.depth + 1, maxDepth);
    for (const c of direct) {
      const child = make(c, childDepth);
      grow(child);
      // At the cap, deeper replies sit beside their parent instead of under it.
      if (node.depth >= maxDepth) node.children.push(...flattenOut(child));
      else node.children.push(child);
    }
    node.children.sort(cmp);
    node.descendants = node.children.reduce((n, ch) => n + 1 + ch.descendants, 0);
  };

  const flattenOut = (n: TreeNode<C>): Array<TreeNode<C>> => {
    const below = n.children.flatMap(flattenOut);
    n.children = [];
    n.descendants = 0;
    return [n, ...below];
  };

  const roots = (kids.get(null) ?? []).map((c) => make(c, 1));
  for (const r of roots) grow(r);
  roots.sort(cmp);
  return roots;
}

/** Every node in display order (depth first), skipping the children of collapsed ones. */
export function flattenVisible<C extends FlatComment>(roots: ReadonlyArray<TreeNode<C>>, collapsed: ReadonlySet<string> = new Set()): Array<TreeNode<C>> {
  const out: Array<TreeNode<C>> = [];
  const walk = (n: TreeNode<C>) => {
    out.push(n);
    if (!collapsed.has(n.comment.id)) n.children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

export function countAll(roots: ReadonlyArray<TreeNode>): number {
  return roots.reduce((n, r) => n + 1 + r.descendants, 0);
}

export function findNode<C extends FlatComment>(roots: ReadonlyArray<TreeNode<C>>, id: string): TreeNode<C> | null {
  for (const r of roots) {
    if (r.comment.id === id) return r;
    const hit = findNode(r.children, id);
    if (hit) return hit;
  }
  return null;
}

/** Toggle one id in a collapsed set, returning a new set (safe for React state). */
export function toggleCollapsed(set: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Comments that start collapsed: buried by votes (net at or below the threshold), like Reddit. */
export function autoCollapsedIds(roots: ReadonlyArray<TreeNode>, threshold = -4): Set<string> {
  const out = new Set<string>();
  const walk = (n: TreeNode) => {
    if (n.ups - n.downs <= threshold) out.add(n.comment.id);
    n.children.forEach(walk);
  };
  roots.forEach(walk);
  return out;
}

/**
 * How many children to show before a "n more replies" button. Top-level shows more,
 * deep levels fewer, so a long thread stays readable.
 */
export function initialChildLimit(depth: number): number {
  if (depth <= 1) return 5;
  if (depth <= 3) return 3;
  return 2;
}

/** Split children into the shown ones and the hidden count (plus everything under the hidden ones). */
export function splitChildren<C extends FlatComment>(node: TreeNode<C>, limit: number): { shown: Array<TreeNode<C>>; hiddenCount: number } {
  const shown = node.children.slice(0, Math.max(0, limit));
  const hidden = node.children.slice(shown.length);
  return { shown, hiddenCount: hidden.reduce((n, h) => n + 1 + h.descendants, 0) };
}

/* ---------------- votes ---------------- */

/**
 * Show a vote the person just made before the server confirms it.
 * serverMine is their vote as the server last said (-1, 0 or 1), pendingMine what they just chose.
 */
export function applyVoteOverride(score: Score, serverMine: number, pendingMine: number | undefined): Score & { mine: number } {
  const mine = pendingMine ?? serverMine;
  let { ups, downs } = score;
  if (serverMine === 1) ups -= 1;
  if (serverMine === -1) downs -= 1;
  if (mine === 1) ups += 1;
  if (mine === -1) downs += 1;
  return { ups: Math.max(0, ups), downs: Math.max(0, downs), mine };
}

/** Pressing the same arrow again clears the vote; pressing the other one switches it. */
export function nextVote(current: number, pressed: 1 | -1): -1 | 0 | 1 {
  return current === pressed ? 0 : pressed;
}

/** Same idea for a count of reactions: n from the server, whether the server has mine, and what I just chose. */
export function applyReactionOverride(n: number, serverMine: boolean, pendingMine: boolean | undefined): { n: number; mine: boolean } {
  const mine = pendingMine ?? serverMine;
  return { n: Math.max(0, n - (serverMine ? 1 : 0) + (mine ? 1 : 0)), mine };
}

export function pluralize(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Short counts like 1.2K, matching formatCount on the site. */
export function shortCount(n: number): string {
  if (Math.abs(n) < 1000) return String(n);
  if (Math.abs(n) < 1_000_000) return `${(n / 1000).toFixed(Math.abs(n) < 10_000 ? 1 : 0).replace(/\.0$/, "")}K`;
  return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/* ---------------- heat ---------------- */

export const HEAT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** The database says "You can move your heat again 2026-12-20T14:45:00Z". Pull the time out. */
export function parseHeatCooldown(message: string | null | undefined): Date | null {
  if (!message || !/move your heat again/i.test(message)) return null;
  const m = /(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)/.exec(message);
  if (!m) return null;
  const d = new Date(m[1]!);
  return Number.isFinite(d.getTime()) ? d : null;
}

/** When the person may move their heat again, from when they gave it. Null if they may move it now. */
export function heatMoveAt(givenAt: string | null | undefined, now = Date.now()): Date | null {
  if (!givenAt) return null;
  const t = ms(givenAt) + HEAT_COOLDOWN_MS;
  return t > now ? new Date(t) : null;
}

function dayKey(d: Date, timeZone?: string): string {
  return d.toLocaleDateString("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
}

/** "today at 2:45 PM", "tomorrow at 2:45 PM" or "Dec 21 at 2:45 PM", in the person's own time zone. */
export function formatWhen(at: Date, now: Date = new Date(), timeZone?: string): string {
  const time = at.toLocaleTimeString("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  const today = dayKey(now, timeZone);
  const tomorrow = dayKey(new Date(now.getTime() + 86_400_000), timeZone);
  const day = dayKey(at, timeZone);
  if (day === today) return `today at ${time}`;
  if (day === tomorrow) return `tomorrow at ${time}`;
  return `${at.toLocaleDateString("en-US", { timeZone, month: "short", day: "numeric" })} at ${time}`;
}

export function heatCooldownSentence(at: Date, now: Date = new Date(), timeZone?: string): string {
  return `You can move your heat again ${formatWhen(at, now, timeZone)}.`;
}

/* ---------------- errors ---------------- */

/** A table, view or function that is not in the database yet (before the migration is live). */
export function isMissingFeature(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code && ["42P01", "42883", "PGRST202", "PGRST205", "PGRST200", "42703"].includes(e.code)) return true;
  return /does not exist|could not find the (table|function|relation)|schema cache/i.test(e.message ?? "");
}

/** The comment rate limit and depth rule speak for themselves; keep their words. */
export function conversationErrorText(err: unknown): string | null {
  const msg = (err as { message?: string } | null)?.message ?? "";
  if (/slow down/i.test(msg)) return "Slow down a little. You can post again in a minute.";
  if (/levels? deep|too deep|depth/i.test(msg)) return "This thread is as deep as it goes. Reply higher up instead.";
  const cooldown = parseHeatCooldown(msg);
  if (cooldown) return heatCooldownSentence(cooldown);
  return null;
}

/**
 * Move comments the person just posted to the front of their level, so a new comment does not
 * vanish below the fold under Best or Top. Changes the tree in place and returns the roots.
 */
export function pinToFront<C extends FlatComment>(roots: Array<TreeNode<C>>, ids: ReadonlySet<string>): Array<TreeNode<C>> {
  if (ids.size === 0) return roots;
  const reorder = (list: Array<TreeNode<C>>) => {
    const pinned = list.filter((n) => ids.has(n.comment.id));
    if (pinned.length) {
      const rest = list.filter((n) => !ids.has(n.comment.id));
      list.splice(0, list.length, ...pinned, ...rest);
    }
    list.forEach((n) => reorder(n.children));
  };
  reorder(roots);
  return roots;
}

/** Ids of every ancestor of a comment, nearest first (to open a collapsed thread around it). */
export function ancestorIds(flat: ReadonlyArray<FlatComment>, id: string): string[] {
  const byId = new Map(flat.map((c) => [c.id, c]));
  const out: string[] = [];
  const seen = new Set<string>([id]);
  let cur = byId.get(id)?.parent_id ?? null;
  while (cur && byId.has(cur) && !seen.has(cur)) {
    out.push(cur);
    seen.add(cur);
    cur = byId.get(cur)!.parent_id;
  }
  return out;
}
