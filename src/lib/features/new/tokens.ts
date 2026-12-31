/**
 * ONUS tokens, the pure part: the name, the words and how a rule reads. No imports, so the node test loads it directly.
 * The name lives here and nowhere else on the screens; the guides, Terms and Privacy spell it out.
 */
export const TOKEN = { one: "token", many: "tokens", name: "ONUS tokens" } as const;
export const TOKENS_AT = "/tokens";

/** What they are, everywhere the same. */
export const TOKENS_NOTE = "ONUS tokens are a thank-you for taking part. They aren't money or crypto, they have nothing to do with Suno credits, and they can't be bought, sold or sent.";

export type Part = "start" | "songs" | "help" | "together" | "play" | "people";
export const PARTS: Array<[Part, string]> = [
  ["start", "Getting started"],
  ["songs", "Your songs"],
  ["together", "Together"],
  ["help", "Helping out"],
  ["play", "Listen and play"],
  ["people", "Bring people"],
];

export interface TokenRule {
  kind: string;
  part: Part;
  title: string;
  how: string | null;
  amount: number;
  /** The biggest amount, when it varies. */
  most: number | null;
  per_day: number | null;
  per_week: number | null;
  once: boolean;
  link: string | null;
}
export interface TokenLine {
  id: number;
  title: string;
  amount: number;
  at: string;
}
export interface MyTokens {
  total: number;
  today: number;
  done: Record<string, { n: number; today: number }>;
  lines: TokenLine[];
}

export const count = (n: number) => n.toLocaleString("en-US");
/** "1 ONUS token", "92 ONUS tokens" */
export const tokensText = (n: number) => `${count(n)} ONUS ${n === 1 ? TOKEN.one : TOKEN.many}`;

/** "10", "5 to 300" */
export const amountText = (r: Pick<TokenRule, "amount" | "most">) => (r.most && r.most > r.amount ? `${r.amount} to ${r.most}` : String(r.amount));

/** "Once", "Up to 3 a day", "Up to 5 a week", or null when every time counts. */
export function limitText(r: Pick<TokenRule, "once" | "per_day" | "per_week">): string | null {
  if (r.once) return "Once";
  if (r.per_day) return r.per_day === 1 ? "Once a day" : `Up to ${r.per_day} a day`;
  if (r.per_week) return r.per_week === 1 ? "Once a week" : `Up to ${r.per_week} a week`;
  return null;
}

/** Where someone stands with one rule: all done, done for today, or how far along today. */
export function standing(r: TokenRule, mine: MyTokens | null | undefined): "done" | "today" | string | null {
  const d = mine?.done[r.kind];
  if (!d) return null;
  if (r.once) return "done";
  if (r.per_day && d.today >= r.per_day) return "today";
  if (r.per_day && d.today > 0) return `${d.today} of ${r.per_day} today`;
  return null;
}

/** Three things to do next: what they never did, the getting-started ones first. */
export function nextUp(rules: TokenRule[], mine: MyTokens | null | undefined, shows: (to: string) => boolean = () => true): TokenRule[] {
  const open = rules.filter((r) => r.link && r.kind !== "days" && shows(r.link) && !mine?.done[r.kind]);
  const start = open.filter((r) => r.part === "start");
  const easy = ["guess", "vote", "swap_review", "challenge_enter", "curator", "song_add", "invite"].flatMap((k) => open.filter((r) => r.kind === k));
  return [...start, ...easy].slice(0, 3);
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export function readMine(v: unknown): MyTokens | null {
  const o = v as MyTokens | null;
  if (!o || typeof o !== "object" || !num(o.total) || !Array.isArray(o.lines)) return null;
  return { total: o.total, today: num(o.today) ? o.today : 0, done: o.done && typeof o.done === "object" ? o.done : {}, lines: o.lines };
}

/** Lines by day, newest first, for the list of what someone earned. */
export function byDay(lines: TokenLine[], dayOf: (iso: string) => string): Array<[string, TokenLine[]]> {
  const out = new Map<string, TokenLine[]>();
  for (const l of lines) out.set(dayOf(l.at), [...(out.get(dayOf(l.at)) ?? []), l]);
  return [...out];
}

/** The same thing done three times in a day reads as one line: "Add a song × 3". */
export function together(lines: TokenLine[]): Array<{ key: string; title: string; n: number; amount: number }> {
  const out = new Map<string, { key: string; title: string; n: number; amount: number }>();
  for (const l of lines) {
    const had = out.get(l.title);
    if (had) {
      had.n += 1;
      had.amount += l.amount;
    } else out.set(l.title, { key: String(l.id), title: l.title, n: 1, amount: l.amount });
  }
  return [...out.values()];
}
