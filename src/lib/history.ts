/**
 * Collects the listening history on this device, for someone who turned it on (off is the default, and nothing is
 * noted before the switch is known). Every few seconds it asks the players what sounds, adds up the seconds, and
 * hands finished songs to history_add() every few minutes, after a pause and when the page goes away. It waits in
 * localStorage in between, belongs to one person, and goes when they sign out. It never stands in a player's way.
 */
import { supabase } from "./supabase";
import { isNetworkError } from "./errors";
import { HEARD_MOST, finish, fromPhone, heardFor, readHistory, readOpen, readWaiting, step, type Heard, type HeardNow } from "./features/new/heard";

const LOOK_MS = 5_000;
const SEND_MS = 4 * 60_000;
/** After a pause the list goes out too, but not more often than this. */
const REST_MS = 2 * 60_000;
/** The switch may have been changed on another device: ask again after this long. */
const CHECK_MS = 12 * 3_600_000;

const SWITCH = "onus:history:";
const WAITING = "onus:heard:wait:";
const OPEN = "onus:heard:open:";

function get(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function put(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* full or private storage: this part is not kept */
  }
}

/* ---------------- who sounds ---------------- */
type Source = () => HeardNow | null;
const sources = new Map<string, Source>();
/** A player says which song it is sounding at this moment, or null while it is quiet. Returns the way out. */
export function heardFrom(name: string, source: Source): () => void {
  sources.set(name, source);
  return () => {
    if (sources.get(name) === source) sources.delete(name);
  };
}

/** The phone's own player keeps a log while the page sleeps (the Android app only). */
export interface PhoneLog {
  take: () => Promise<unknown>;
  set: (on: boolean) => Promise<unknown>;
}
let phone: PhoneLog | null = null;
export function setPhoneLog(log: PhoneLog) {
  phone = log;
}

/* ---------------- the state ---------------- */
let person: string | null = null;
let token: string | null = null;
let on = false;
let last: { on: HeardNow | null; at: number } | null = null;
let timers: number[] = [];
let sentAt = 0;
let refused = false;
let sending: Promise<void> | null = null;

export function setHistoryToken(t: string | null) {
  token = t;
}

function readSwitch(uid: string): { on: boolean; at: number } | null {
  try {
    const s = JSON.parse(get(SWITCH + uid) ?? "null") as { on?: unknown; at?: unknown } | null;
    return s && typeof s.on === "boolean" ? { on: s.on, at: Number(s.at) || 0 } : null;
  } catch {
    return null;
  }
}

/** What the server said about the switch. */
export function noteSwitch(uid: string, value: boolean) {
  put(SWITCH + uid, JSON.stringify({ on: value, at: Date.now() }));
  if (person === uid) apply(value);
}

function apply(value: boolean) {
  void phone?.set(value).catch(() => undefined);
  if (value === on) return;
  on = value;
  last = null;
  timers.forEach((t) => window.clearInterval(t));
  timers = value ? [window.setInterval(look, LOOK_MS), window.setInterval(() => void collect(), SEND_MS)] : [];
  if (!value && person) forget(person);
  if (value) void collect();
}

async function checkSwitch(uid: string) {
  const { data, error } = await supabase.rpc("history_mine", { p_days: 1 });
  const mine = error ? null : readHistory(data);
  if (mine) noteSwitch(uid, mine.on_since !== null);
}

/* ---------------- noting ---------------- */
function add(uid: string, done: Heard[]) {
  if (!done.length) return;
  const now = Date.now();
  put(WAITING + uid, JSON.stringify(readWaiting(JSON.stringify([...readWaiting(get(WAITING + uid), now), ...done]), now)));
}

function look() {
  if (!person || !on) return;
  let hit: HeardNow | null = null;
  for (const source of sources.values()) {
    try {
      hit ??= source();
    } catch {
      /* that player is on its way out */
    }
  }
  const now = Date.now();
  const before = last?.on ?? null;
  const open = readOpen(get(OPEN + person));
  const next = step(open, hit, heardFor(last, hit, now), now);
  last = { on: hit, at: now };
  if (next.open !== open) put(OPEN + person, next.open && JSON.stringify(next.open));
  add(person, next.done);
  if (before && !hit && now - sentAt > REST_MS) void send();
}

function forget(uid: string) {
  put(WAITING + uid, null);
  put(OPEN + uid, null);
  last = null;
}

/* ---------------- sending ---------------- */
/** The phone's log first, then everything that waits. */
async function collect() {
  const uid = person;
  if (!uid || !on) return;
  if (phone) {
    const log = fromPhone(await phone.take().catch(() => null));
    if (person !== uid || !on) return;
    add(uid, log);
  }
  await send();
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

function takeWaiting(uid: string): Heard[] {
  const all = readWaiting(get(WAITING + uid), Date.now());
  const rest = all.slice(HEARD_MOST);
  put(WAITING + uid, rest.length ? JSON.stringify(rest) : null);
  return all.slice(0, HEARD_MOST);
}
/** It did not arrive: it waits for the next time, unless the switch went off meanwhile. */
function putBack(uid: string, list: Heard[]) {
  if (!readSwitch(uid)?.on) return;
  const newer = readWaiting(get(WAITING + uid), Date.now());
  put(WAITING + uid, null);
  add(uid, [...list, ...newer]);
}

function send(): Promise<void> {
  if (sending) return sending;
  const uid = person;
  if (!uid || !on) return Promise.resolve();
  const list = takeWaiting(uid);
  if (!list.length) return Promise.resolve();
  sentAt = Date.now();
  sending = (async () => {
    const { data, error } = await supabase.rpc("history_add", { p_heard: list });
    if (!error) {
      refused = false;
      // Nothing was kept: it is probably off now, on another device.
      if (data === 0) await checkSwitch(uid);
      // More than one handful waited (a phone that played all day): the next one right after.
      else if (list.length === HEARD_MOST) window.setTimeout(() => void send(), 1000);
    } else if (isNetworkError(error)) putBack(uid, list);
    else if (!refused) {
      // The server said no. Once more, then this list is dropped.
      refused = true;
      putBack(uid, list);
    } else refused = false;
  })()
    .catch(() => undefined)
    .finally(() => {
      sending = null;
    });
  return sending;
}

/** The page is going away, and a request with keepalive outlives it. */
function sendLeaving() {
  if (!person || !on || !token || !SUPABASE_URL || !SUPABASE_KEY) return;
  const uid = person;
  const list = takeWaiting(uid);
  if (!list.length) return;
  sentAt = Date.now();
  fetch(`${SUPABASE_URL}/rest/v1/rpc/history_add`, {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json", apikey: SUPABASE_KEY, authorization: `Bearer ${token}` },
    body: JSON.stringify({ p_heard: list }),
  }).then(
    (res) => {
      if (!res.ok) putBack(uid, list);
    },
    () => putBack(uid, list),
  );
}

/** Sends what waits, so the summary on screen is up to date. */
export const sendHeard = (): Promise<void> => collect();

/** Before the history is deleted: nothing on its way, nothing waiting, here or on the phone. */
export async function dropHeard(uid: string): Promise<void> {
  await sending;
  forget(uid);
  await phone?.take().catch(() => null);
}

/* ---------------- one person at a time ---------------- */
export function startHistory(uid: string): () => void {
  person = uid;
  const known = readSwitch(uid);
  if (known) apply(known.on);
  const check = () => {
    const s = readSwitch(uid);
    if (!s || Date.now() - s.at > CHECK_MS) void checkSwitch(uid).catch(() => undefined);
  };
  check();
  const seen = () => {
    if (document.visibilityState === "hidden") return sendLeaving();
    check();
    if (readSwitch(uid)) void phone?.set(on).catch(() => undefined);
    void collect();
  };
  const leave = () => {
    if (!on) return;
    look();
    // Only the page that sounds ends the song: another tab may still be playing one.
    if (last?.on) {
      add(uid, finish(readOpen(get(OPEN + uid))));
      put(OPEN + uid, null);
    }
    last = null;
    sendLeaving();
  };
  // Another tab changed the switch.
  const heard = (e: StorageEvent) => {
    if (e.key === SWITCH + uid) apply(readSwitch(uid)?.on === true);
  };
  document.addEventListener("visibilitychange", seen);
  window.addEventListener("pagehide", leave);
  window.addEventListener("storage", heard);
  return () => {
    document.removeEventListener("visibilitychange", seen);
    window.removeEventListener("pagehide", leave);
    window.removeEventListener("storage", heard);
    timers.forEach((t) => window.clearInterval(t));
    timers = [];
    on = false;
    last = null;
    person = null;
  };
}

/** Signing out: nothing of this person's listening stays on the device. */
export function clearHistoryHere() {
  timers.forEach((t) => window.clearInterval(t));
  timers = [];
  on = false;
  last = null;
  person = null;
  token = null;
  try {
    for (const key of Object.keys(window.localStorage)) if ([SWITCH, WAITING, OPEN].some((k) => key.startsWith(k))) window.localStorage.removeItem(key);
  } catch {
    /* nothing was kept */
  }
  if (phone) {
    const log = phone;
    void log.set(false).then(() => log.take()).catch(() => undefined);
  }
}
