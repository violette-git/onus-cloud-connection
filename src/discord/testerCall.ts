/**
 * The twice-a-day "help test the app" post in #general: the pure parts (no network, no imports, so the chat
 * bridge can use the marker check without pulling in the Discord panels). The tick in src/discord/routes.ts
 * posts it, and `npm run test:tester-call` checks it.
 *
 * The post only points to #app-testers, where people ask to test and an admin approves them. It never carries
 * the app download or the GitHub release: those stay behind the Tester role.
 *
 * Times are Central (America/Chicago) wall clock times, read with Intl so daylight saving changes stay right.
 * A slot is due from its start time until SLOT_WINDOW_MS after it: a missed 5 minute tick or two still posts,
 * a long outage skips that slot instead of posting at a wrong time.
 */

/** When the call goes up, Central time, 24 hour "HH:MM". Change this list to change the times. */
export const TESTER_CALL_TIMES = ["12:00", "19:00"] as const;
export const TESTER_CALL_ZONE = "America/Chicago";
/** How long after its start time a slot may still post. */
export const SLOT_WINDOW_MS = 50 * 60_000;
/** The feature_flags row that switches the call on. Missing, unreadable or anything but true means off. */
export const TESTER_CALL_FLAG = "discord_tester_call";
/** The channel it goes in ("main chat"). */
export const TESTER_CALL_CHANNEL = "general";

const KEY_RE = /^tc-\d{8}-\d{4}$/;

export interface Slot {
  /** "tc-YYYYMMDD-HHMM" in Central time, also the Discord nonce (25 characters at most). */
  key: string;
  startMs: number;
}

/* ------------------------------------------------------------------ Central time */

let fmt: Intl.DateTimeFormat | null = null;
function zoneFormat(): Intl.DateTimeFormat {
  fmt ??= new Intl.DateTimeFormat("en-US", {
    timeZone: TESTER_CALL_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return fmt;
}

interface Wall {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
}
/** The Central wall clock at one moment. */
export function centralWall(ms: number): Wall {
  const p: Record<string, number> = {};
  for (const part of zoneFormat().formatToParts(new Date(ms))) if (part.type !== "literal") p[part.type] = Number(part.value);
  return { y: p.year ?? 0, mo: p.month ?? 0, d: p.day ?? 0, h: (p.hour ?? 0) % 24, mi: p.minute ?? 0 };
}

/** The moment a Central wall clock time happens (for times that exist; the calls are never near 2 AM). */
export function centralToUtc(y: number, mo: number, d: number, h: number, mi: number): number {
  const want = Date.UTC(y, mo - 1, d, h, mi);
  let t = want;
  for (let i = 0; i < 3; i++) {
    const w = centralWall(t);
    const diff = want - Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi);
    if (diff === 0) break;
    t += diff;
  }
  return t;
}

function parseTime(t: string): { h: number; mi: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return m ? { h: Number(m[1]), mi: Number(m[2]) } : null;
}
const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** The slots of one Central day (y, mo, d may roll over: Date.UTC normalises them). */
function daySlots(y: number, mo: number, d: number, times: readonly string[]): Slot[] {
  const day = new Date(Date.UTC(y, mo - 1, d));
  const Y = day.getUTCFullYear();
  const M = day.getUTCMonth() + 1;
  const D = day.getUTCDate();
  const out: Slot[] = [];
  for (const t of times) {
    const hm = parseTime(t);
    if (!hm) continue;
    out.push({ key: `tc-${Y}${pad(M)}${pad(D)}-${pad(hm.h)}${pad(hm.mi)}`, startMs: centralToUtc(Y, M, D, hm.h, hm.mi) });
  }
  return out;
}

/** The slot that is due now (from its start until SLOT_WINDOW_MS after), or null. */
export function chicagoSlot(nowMs: number, times: readonly string[] = TESTER_CALL_TIMES): Slot | null {
  const w = centralWall(nowMs);
  // yesterday too, for a time late enough that its window runs past midnight
  const list = [...daySlots(w.y, w.mo, w.d - 1, times), ...daySlots(w.y, w.mo, w.d, times)];
  let best: Slot | null = null;
  for (const s of list) {
    if (nowMs >= s.startMs && nowMs < s.startMs + SLOT_WINDOW_MS && (!best || s.startMs > best.startMs)) best = s;
  }
  return best;
}

/** The next slot that starts after now. */
export function nextSlot(nowMs: number, times: readonly string[] = TESTER_CALL_TIMES): Slot | null {
  const w = centralWall(nowMs);
  let best: Slot | null = null;
  for (let i = 0; i < 3; i++) {
    for (const s of daySlots(w.y, w.mo, w.d + i, times)) if (s.startMs > nowMs && (!best || s.startMs < best.startMs)) best = s;
  }
  return best;
}

/* ------------------------------------------------------------------ the message */

/**
 * The owner's approved words, one per time (Dec 26 2026), posted as they are, as plain text. "#app-testers" becomes
 * a real channel link. No embed, no button, no download link.
 */
export const TESTER_CALL_TEXTS: Record<string, string> = {
  "12:00": "Got an Android phone? Help test the ONUS app before anyone else gets it. Request a spot in #app-testers. iPhone is on the way.",
  "19:00": "We're looking for people to try the ONUS app on Android and tell us what breaks. Ask to join in #app-testers and we'll get you in.",
};
const ASK_TAG = "#app-testers";

export interface TesterCallMessage {
  content: string;
  allowed_mentions: { parse: never[] };
}

const SNOWFLAKE = /^[0-9]{15,22}$/;

/** "HH:MM" of a slot key ("tc-YYYYMMDD-HHMM"). */
function slotTime(slotKey: string): string | null {
  const m = /-(\d{2})(\d{2})$/.exec(slotKey);
  return m ? `${m[1]}:${m[2]}` : null;
}

/** The words for one slot, with #app-testers as a working channel link when its id is known. */
export function testerCallText(slotKey: string, askChannelId: string | null): string {
  const t = KEY_RE.test(slotKey) ? slotTime(slotKey) : null;
  const words = (t && TESTER_CALL_TEXTS[t]) || TESTER_CALL_TEXTS["12:00"]!;
  const ask = askChannelId && SNOWFLAKE.test(askChannelId) ? askChannelId : null;
  return ask ? words.replace(ASK_TAG, `<#${ask}>`) : words;
}

/** The post: plain text, nobody pinged. */
export function buildTesterCall(slotKey: string, askChannelId: string | null): TesterCallMessage {
  return { content: testerCallText(slotKey, askChannelId), allowed_mentions: { parse: [] } };
}

interface MaybeCall {
  id?: string;
  webhook_id?: string | null;
  author?: { id?: string; bot?: boolean };
  content?: string | null;
  timestamp?: string | null;
  edited_timestamp?: string | null;
}

/** True when the text is one of the approved calls (with #app-testers as a tag or a channel link). */
export function isCallText(content: string | null | undefined): boolean {
  const c = String(content ?? "").replace(/<#[0-9]{15,22}>/g, ASK_TAG).trim();
  return Object.values(TESTER_CALL_TEXTS).some((t) => t === c);
}

/** Is this one of the bot's own tester calls? (author is a bot, not a webhook, and the text is an approved call) */
export function isTesterCall(msg: MaybeCall | null | undefined, botId: string | null = null): boolean {
  if (!msg || msg.webhook_id) return false;
  if (botId ? msg.author?.id !== botId : msg.author?.bot !== true) return false;
  return isCallText(msg.content);
}

/** The slot a moment belongs to: the newest slot that started at or before it (today's or yesterday's). */
export function slotAt(ms: number, times: readonly string[] = TESTER_CALL_TIMES): Slot | null {
  const w = centralWall(ms);
  let best: Slot | null = null;
  for (const s of [...daySlots(w.y, w.mo, w.d - 1, times), ...daySlots(w.y, w.mo, w.d, times)]) {
    if (s.startMs <= ms && (!best || s.startMs > best.startMs)) best = s;
  }
  return best;
}

/** When a call last went up or was rewritten: the later of its post and edit times, or null. */
export function callTime(msg: MaybeCall | null | undefined): number | null {
  const ts = [msg?.timestamp, msg?.edited_timestamp].map((t) => Date.parse(t ?? "")).filter(Number.isFinite);
  return ts.length ? Math.max(...ts) : null;
}

/** The slot key of a tester call post, from when it was posted or last rewritten, or null. */
export function readCallKey(msg: MaybeCall | null | undefined, times: readonly string[] = TESTER_CALL_TIMES): string | null {
  const at = callTime(msg);
  if (at === null) return null;
  return slotAt(at, times)?.key ?? null;
}
