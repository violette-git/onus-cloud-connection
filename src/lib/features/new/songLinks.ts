/**
 * Many Suno links pasted at once: a list, a chat message or the words Suno's Share button copies. Short links are
 * looked up a few at a time and never faster than the worker allows one person (ASKS_A_MINUTE in src/suno/route.ts),
 * so a list of sixty goes through on its own instead of ending in "try again".
 *
 * Links to songs on other sites are found too (readSongPages). ONUS keeps those as they are and never opens them.
 */
import { parseMusicLink } from "../../musicLinks";
import { findSunoLinks } from "../../suno";
import { TOOLS, toolLinkOk, type ToolId } from "../../tools";
import type { Lookup, SunoLinkAnswer } from "./sunoLink";

export interface PastedLink {
  /** The full link, or the short one that still has to be looked up. */
  url: string;
  /** The song's id on Suno, when the link holds it. */
  sunoId: string | null;
  /** The code of a short link. */
  code: string | null;
  /** The song's name, when the pasted line plainly gives it. The person can change it. */
  title: string;
}

/** Most links taken from one paste. */
export const PASTE_MOST = 200;
const TITLE_MOST = 120;

/** The name in a line that says it plainly: "Listen to X on Suno", "X by @you | Suno", "X - link", "3. X: link". */
function nameIn(line: string): string {
  // Copied from a spreadsheet: the cell before the link.
  if (/\t\s*$/.test(line)) line = `${line.trim().split("\t").pop()!} -`;
  let t = line.replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  const said = /^(?:check out|listen to|hear)\s+(.+?)\s+(?:on|by .+ on|made with|with)\s+suno\b/i.exec(t);
  if (said) t = said[1]!;
  else {
    const split = /^(?:\d{1,3}[.)]\s+|[-*\u2022]\s+)?(.+?)\s*[-:|\u2013\u2014\u2192]+$/.exec(t);
    const listed = /^\d{1,3}[.)]\s+(.+)$/.exec(t);
    const suno = /^(.+?)\s+(?:by\s+\S.*?)?\s*\|\s*suno$/i.exec(t);
    if (suno) t = suno[1]!;
    else if (split) t = split[1]!;
    else if (listed) t = listed[1]!;
    else return "";
  }
  t = t.replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, "").trim();
  // Words that lead up to a link in a message aren't a song's name.
  if (!/[\p{L}\p{N}]/u.test(t) || /^(link|url|suno|song|here|this|my (new )?song|check (it|this) out|listen( here)?|new song)$/i.test(t)) return "";
  return Array.from(t).slice(0, TITLE_MOST).join("").trim();
}

export function readPaste(text: string): { links: PastedLink[]; more: number } {
  const found = findSunoLinks(text.slice(0, 200_000));
  const links = found.slice(0, PASTE_MOST).map(({ link, at }): PastedLink => {
    // The words before the link on its own line.
    const start = text.lastIndexOf("\n", at - 1) + 1;
    const before = text.slice(start, at);
    return {
      url: link.url,
      sunoId: link.kind === "song" ? link.id : null,
      code: link.kind === "short" ? link.code : null,
      title: /suno\.com\//i.test(before) ? "" : nameIn(before.replace(/https?:\/\/\S*$/i, "")),
    };
  });
  return { links, more: Math.max(0, found.length - links.length) };
}

/* ------------------------------------------------------------------ songs on other sites */

/** Which tool a link belongs to: the tool's own site says so, a music site such as YouTube is "other", anything else null. */
export function pageTool(url: string): ToolId | null {
  if (!url) return null;
  const own = TOOLS.find((t) => t.id !== "other" && t.linkPattern && toolLinkOk(t.id, url));
  return own?.id ?? (parseMusicLink(url) ? "other" : null);
}

export interface SongPage {
  url: string;
  tool: ToolId;
  /** The song's name, when the pasted line plainly gives it. */
  title: string;
}

// The start of a web address inside other words. (No lookbehind: older iPhones can't read a script that has one.)
const PAGE_IN_TEXT = /(^|[^A-Za-z0-9@._~%/&?=#-])(https?:\/\/[^\s<>"'`\\,|\u200b-\u200f\u2028-\u202f\u2060\ufeff]+)/gi;
const AFTER_PAGE = /[.;:!?)\]}*\u2026\u201d\u2019]+$/;

/** Every link to a song on another tool's site or a music site in pasted text, in order and each one once. */
export function readSongPages(text: string): { pages: SongPage[]; more: number } {
  const t = text.slice(0, 200_000);
  const found = new Map<string, SongPage>();
  for (const m of t.matchAll(PAGE_IN_TEXT)) {
    const url = m[2]!.replace(AFTER_PAGE, "").replace(/^http:/i, "https:");
    const tool = pageTool(url);
    if (!tool || found.has(url)) continue;
    const at = m.index + m[1]!.length;
    const before = t.slice(t.lastIndexOf("\n", at - 1) + 1, at);
    found.set(url, { url, tool, title: /https?:\/\//i.test(before) ? "" : nameIn(before) });
  }
  const pages = [...found.values()];
  return { pages: pages.slice(0, PASTE_MOST), more: Math.max(0, pages.length - PASTE_MOST) };
}

/** Is there any song link in this text, on Suno or somewhere else? */
export const hasSongLink = (text: string): boolean => readPaste(text).links.length > 0 || readSongPages(text).pages.length > 0;

/** A little under the worker's 30 a minute, so the boxes on the page can still ask too. */
export const LOOKUPS_A_MINUTE = 24;
const MINUTE = 60_000;

/**
 * Looks many codes up, a few at once, waiting when the minute is used up and trying again when Suno is busy.
 * `tell` hears each answer; `waiting` hears true while the line stands still. Stops when `gone` says so.
 */
export function makeLine(
  lookup: Lookup,
  opts: { perMinute?: number; atOnce?: number; tries?: number; now?: () => number; sleep?: (ms: number) => Promise<void> } = {},
) {
  const { perMinute = LOOKUPS_A_MINUTE, atOnce = 3, tries = 4, now = Date.now, sleep = (ms) => new Promise((go) => setTimeout(go, ms)) } = opts;
  // Shared by every paste on the page, because the limit is per person and not per paste.
  const asked: number[] = [];
  return async (codes: string[], tell: (code: string, answer: SunoLinkAnswer) => void, more: { waiting?: (on: boolean) => void; gone?: () => boolean } = {}): Promise<void> => {
    const line = codes.map((code) => ({ code, tries: 0 }));
    let busyUntil = 0;
    let still = 0;
    const pause = async (ms: number) => {
      if (++still === 1) more.waiting?.(true);
      await sleep(ms);
      if (--still === 0) more.waiting?.(false);
    };
    const one = async () => {
      for (let job = line.shift(); job; job = line.shift()) {
        for (;;) {
          if (more.gone?.()) return;
          while (asked.length && asked[0]! <= now() - MINUTE) asked.shift();
          const wait = Math.max(busyUntil - now(), asked.length >= perMinute ? asked[0]! + MINUTE - now() : 0);
          if (wait <= 0) break;
          await pause(wait + 50);
        }
        asked.push(now());
        const answer = await lookup(job.code);
        if (more.gone?.()) return;
        if (!answer.ok && answer.problem === "busy" && ++job.tries < tries) {
          // The worker rests a full minute when it is told to slow down.
          busyUntil = Math.max(busyUntil, now() + MINUTE);
          line.push(job);
          continue;
        }
        tell(job.code, answer);
      }
    };
    await Promise.all(Array.from({ length: Math.min(atOnce, line.length) }, one));
  };
}
