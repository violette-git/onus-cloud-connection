/**
 * Short Suno links (suno.com/s/<code>) become full song links while someone fills in a form. The worker looks up
 * where the short link leads (src/suno/route.ts); ONUS saves only the full link. Nothing here needs a browser:
 * src/lib/features/sunoLink.ts adds the sign-in, src/hooks/useSunoLink.ts ties it to a box on a page.
 */
import { findSunoLink } from "../../suno";

export type SunoLinkProblem = "not_found" | "not_a_song" | "unreachable" | "offline" | "busy" | "sign_in";
export type SunoLinkAnswer = { ok: true; url: string } | { ok: false; problem: SunoLinkProblem };

export const FINDING_SONG = "Finding the song...";
export const FOUND_SONG = "Found it.";
export const SUNO_LINK_WORDS: Record<SunoLinkProblem, string> = {
  not_found: "Suno doesn't know that link. Copy it again from Share, then Copy link.",
  not_a_song: "That link doesn't open a song on Suno. Open the song, then choose Share, then Copy link.",
  unreachable: "Couldn't reach Suno just now. Try again, or paste the full song link.",
  offline: "You're offline. ONUS checks this link when you're back.",
  busy: "Suno links can't be checked right now. Try again in a minute, or paste the full song link.",
  sign_in: "Your sign-in has run out. Sign in again, then paste the link.",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CODE = /^[A-Za-z0-9_-]{4,64}$/;
/** A little longer than the worker's own wait for Suno. */
const WAIT_MS = 10_000;
/** How long "Suno doesn't know that link" is taken as said before asking again. */
const ASK_AGAIN_MS = 60_000;

export interface Lookup {
  (code: string): Promise<SunoLinkAnswer>;
}

/** Asks the worker about a code. Each code is asked once at a time, and a found one never again on this visit. */
export function makeLookup(deps: { fetch: typeof fetch; token: () => Promise<string | null>; online?: () => boolean; now?: () => number; waitMs?: number }): Lookup {
  const { token, online = () => true, now = Date.now, waitMs = WAIT_MS } = deps;
  const known = new Map<string, { answer: SunoLinkAnswer; until: number }>();
  const running = new Map<string, Promise<SunoLinkAnswer>>();
  const no = (problem: SunoLinkProblem): SunoLinkAnswer => ({ ok: false, problem });

  const ask = async (code: string): Promise<SunoLinkAnswer> => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), waitMs);
    try {
      const t = await token();
      if (!t) return no("sign_in");
      const res = await deps.fetch(`/api/suno-link/${code}`, { headers: { authorization: `Bearer ${t}`, accept: "application/json" }, signal: stop.signal });
      const out = (await res.json()) as { id?: unknown; error?: unknown } | null;
      if (res.ok) return typeof out?.id === "string" && UUID.test(out.id) ? { ok: true, url: `https://suno.com/song/${out.id}` } : no("unreachable");
      const e = out?.error;
      return no(e === "not_found" || e === "not_a_song" || e === "busy" || e === "sign_in" ? e : e === "bad_code" ? "not_found" : "unreachable");
    } catch {
      return no(online() ? "unreachable" : "offline");
    } finally {
      clearTimeout(timer);
    }
  };

  return (code) => {
    if (!CODE.test(code)) return Promise.resolve(no("not_found"));
    const old = known.get(code);
    if (old && old.until > now()) return Promise.resolve(old.answer);
    let p = running.get(code);
    if (!p) {
      p = ask(code).then((answer) => {
        if (answer.ok) known.set(code, { answer, until: Infinity });
        else if (answer.problem === "not_found" || answer.problem === "not_a_song") known.set(code, { answer, until: now() + ASK_AGAIN_MS });
        running.delete(code);
        return answer;
      });
      running.set(code, p);
    }
    return p;
  };
}

/** Is there a short link in this text that still has to be looked up? */
export function hasShortLink(text: string): boolean {
  return findSunoLink(text)?.kind === "short";
}

export interface SettledLink {
  /** The full link when there is one, or else the text as it was. */
  url: string;
  /** Why a short link could not become a full one, in words. Null for everything else. */
  error: string | null;
}

/**
 * For a form's submit: the link to check and save, waiting for the lookup when it is still a short one.
 * `waiting` is told true and then false, only when there is something to wait for.
 */
export async function settle(lookup: Lookup, text: string, waiting?: (on: boolean) => void): Promise<SettledLink> {
  const link = findSunoLink(text);
  if (!link) return { url: text.trim(), error: null };
  if (link.kind !== "short") return { url: link.url, error: null };
  waiting?.(true);
  try {
    const a = await lookup(link.code);
    return a.ok ? { url: a.url, error: null } : { url: link.url, error: SUNO_LINK_WORDS[a.problem] };
  } finally {
    waiting?.(false);
  }
}

/** What a box says about the text in it. It only counts while the box still holds `text`. */
export type BoxNote = { text: string } & ({ kind: "finding" } | { kind: "found" } | { kind: "failed"; problem: SunoLinkProblem });

/**
 * Watches one link box. `box.text()` is what it holds now (null once it is gone), `box.swap()` puts the full link in
 * and `box.say()` shows a note. An answer that comes back after the text changed is dropped.
 */
export function watchBox(lookup: Lookup, box: { text: () => string | null; swap: (url: string) => void; say: (note: BoxNote) => void }) {
  return async (text: string): Promise<void> => {
    const link = findSunoLink(text);
    if (!link) return;
    if (link.kind !== "short") {
      if (link.url !== text) box.swap(link.url);
      return;
    }
    box.say({ kind: "finding", text });
    const a = await lookup(link.code);
    if (box.text() !== text) return;
    if (!a.ok) return box.say({ kind: "failed", text, problem: a.problem });
    box.say({ kind: "found", text: a.url });
    box.swap(a.url);
  };
}

/** Did this change put in a whole piece at once (a paste, a drop, a keyboard's clipboard button), not a typed letter? */
export function looksPasted(before: string, after: string): boolean {
  const most = Math.min(before.length, after.length);
  let start = 0;
  while (start < most && before[start] === after[start]) start++;
  let end = 0;
  while (end < most - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return after.length - start - end >= 5;
}
