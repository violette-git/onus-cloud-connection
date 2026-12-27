/**
 * Review swaps, the pure part: the time field, the listening wait and what is owed, in words.
 * No imports, so the node test (swap.test.mjs) loads this file directly. The database keeps the same limits.
 */

export const SWAP_REVIEWS = 3;
export const SWAP_TEXT = { min: 40, max: 600 } as const;
export const SWAP_ASK_MAX = 200;
/** Send opens this long after the song was handed out. */
export const LISTEN_SECONDS = 45;
const LAST_MOMENT_MS = 3_600_000;

/** "1:23" to milliseconds. Empty is null (the field is optional), and "bad" is anything that is not a time in the first hour. */
export function parseAt(text: string): number | null | "bad" {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d{1,2})[:.](\d{2})$/.exec(t);
  if (!m || Number(m[2]) > 59) return "bad";
  const ms = (Number(m[1]) * 60 + Number(m[2])) * 1000;
  return ms > LAST_MOMENT_MS ? "bad" : ms;
}

/** 83000 to "1:23". */
export function formatAt(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Whole seconds until Send opens. claimedAt is the server's clock and gotAt this device's, so a phone with a wrong clock
 * waits at most 45 seconds from the moment the song arrived.
 */
export function listenLeft(claimedAt: string, gotAt: number, now: number): number {
  const claimed = Date.parse(claimedAt);
  const since = Math.max(Number.isFinite(claimed) ? now - claimed : 0, now - gotAt, 0);
  return Math.max(0, Math.ceil(LISTEN_SECONDS - since / 1000));
}

export const reviewsWord = (n: number): string => `${n} ${n === 1 ? "review" : "reviews"}`;

/** The three boxes at the top: how many are full. The first song goes in on trust, so nothing owed means all full. */
export const boxesFull = (owed: number): number => Math.max(0, SWAP_REVIEWS - Math.max(0, owed));

/** Where someone stands, in one sentence. sent counts every song they ever put in line. */
export function standingLine(owed: number, sent: number): string {
  if (owed > 0) return `Give ${owed} more ${owed === 1 ? "review" : "reviews"} and your next song can go in line.`;
  return sent === 0 ? "Your first song goes in on trust." : "Your next song can go in line.";
}

/** Characters as the database counts them. */
export const lengthOf = (text: string): number => [...text.trim()].length;

/** The hint under a box while it is still short, or null once it is long enough. */
export function moreNeeded(text: string): string | null {
  const left = SWAP_TEXT.min - lengthOf(text);
  if (left <= 0) return null;
  return left === SWAP_TEXT.min ? `At least ${SWAP_TEXT.min} characters.` : `${left} more ${left === 1 ? "character" : "characters"} to go.`;
}

export interface ReviewText {
  works: string;
  change: string;
  at: string;
}

/** What is wrong with a review before it is sent, per field. Empty when it can go. */
export function reviewErrors(r: ReviewText): { works?: string; change?: string; at?: string } {
  const out: { works?: string; change?: string; at?: string } = {};
  const size = (text: string, short: string) => {
    const n = lengthOf(text);
    if (n < SWAP_TEXT.min) return `${short} ${SWAP_TEXT.min} characters or more.`;
    return n > SWAP_TEXT.max ? `Keep it to ${SWAP_TEXT.max} characters.` : undefined;
  };
  const works = size(r.works, "Say what works in");
  const change = size(r.change, "Say what you would change in");
  if (works) out.works = works;
  if (change) out.change = change;
  if (!works && !change && r.works.trim().toLowerCase() === r.change.trim().toLowerCase()) out.change = "Write something different in each box.";
  if (parseAt(r.at) === "bad") out.at = "Write the time like 1:23, up to 60:00.";
  return out;
}

/** What a refused send means: the hold ran out, it already went through, it was too early, or something else. */
export function sendRefusal(message: string): "gone" | "already" | "early" | "other" {
  if (/no longer in line/i.test(message)) return "gone";
  if (/already reviewed/i.test(message)) return "already";
  if (/listen a little longer/i.test(message)) return "early";
  return "other";
}

/** The label on one of your songs: in line with how many reviews in, all in, or taken out. */
export function swapState(s: { closed_at: string | null; wanted: number; reviews: ArrayLike<unknown> }): { open: boolean; label: string } {
  const n = s.reviews.length;
  if (!s.closed_at) return { open: true, label: n === 0 ? "In line" : `${n} of ${s.wanted} in` };
  return { open: false, label: n >= s.wanted ? `All ${s.wanted} in` : "Out of line" };
}
