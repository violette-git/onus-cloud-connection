/**
 * Songs shared to ONUS from another app (Share in the Suno app, then ONUS). Whatever catches the share keeps it and
 * opens SHARED_PATH, and the one box for adding songs takes it from here with takeShared().
 *
 * The website's own catcher is public/sw.js with shareInWeb.ts. The phone app registers its own with
 * registerShareSource() and calls tellShared() when something arrives while ONUS is open.
 *
 * Shared words come from another app: they are only ever text, they are cut short, and nothing is added until the
 * person presses Add.
 */
import { findSunoLinks } from "../../suno";
import { readPaste, type PastedLink } from "./songLinks";

export type SharedIn = {
  text: string;
  title: string;
  files: File[];
  /** A file was shared too, but the phone could not hand it over (no room, too big). */
  lost?: boolean;
};
export type ShareSource = () => Promise<SharedIn | null>;

/** Where a share opens. */
export const SHARED_PATH = "/songs/new?shared=1";
/** Said on `window` when something was shared while ONUS is open. */
export const SHARED_EVENT = "onus:shared";

const TEXT_MOST = 4000;
const LINE_MOST = 300;
const FILES_MOST = 20;
const SHARES_MOST = 20;
const TITLE_MOST = 120;

/* ------------------------------------------------------------------ taking it */

const sources = new Set<ShareSource>();
/** Taken from a source, but the page that asked for it was gone by then. */
let kept: SharedIn[] = [];
let line: Promise<unknown> = Promise.resolve();

/**
 * `fn` hands over one share and forgets it, or answers null when none waits (it is asked again until then).
 * Answers a way to take the source out again.
 */
export function registerShareSource(fn: ShareSource): () => void {
  sources.add(fn);
  return () => void sources.delete(fn);
}

const words = (v: unknown, most: number): string => (typeof v === "string" ? v.slice(0, most) : "");

/** What was shared, from every source together, one time only. Null when there is nothing. */
export function takeShared(): Promise<SharedIn | null> {
  // One at a time, so two asks never get the same share.
  const run = line.then(async () => {
    const got = kept;
    kept = [];
    for (const source of sources) {
      try {
        for (let s = await source(); s; s = await source()) {
          got.push(s);
          if (got.length >= SHARES_MOST) break;
        }
      } catch {
        // One source that fails doesn't take the others with it.
      }
    }
    const some = got.filter((s) => s.text || s.title || s.files?.length || s.lost);
    if (!some.length) return null;
    // Each share's title belongs to its own text, so more than one share is said as lines "title\tlink".
    const one = some.length === 1 ? some[0]! : null;
    return {
      title: one ? words(one.title, LINE_MOST) : "",
      text: one ? words(one.text, TEXT_MOST) : some.map((s) => withTitle(s)).join("\n"),
      files: some.flatMap((s) => (Array.isArray(s.files) ? s.files : [])).slice(0, FILES_MOST),
      ...(some.some((s) => s.lost) ? { lost: true } : {}),
    };
  });
  line = run.catch(() => undefined);
  return run;
}

/** Puts a share back for the next one who asks. */
export function giveBack(s: SharedIn): void {
  kept.push(s);
}

/** For whatever caught a share while ONUS is open. True when the box is open and takes it; false: open SHARED_PATH. */
export function tellShared(): boolean {
  return typeof window !== "undefined" && !window.dispatchEvent(new Event(SHARED_EVENT, { cancelable: true }));
}

/** One share as pasted lines: the song's name in front of its link, the way a spreadsheet pastes. */
function withTitle(s: SharedIn): string {
  const { links } = readShared({ ...s, title: words(s.title, LINE_MOST), text: words(s.text, TEXT_MOST) });
  if (!links.length) return words(s.text, TEXT_MOST);
  return links.map((l) => (l.title ? `${l.title}\t${l.url}` : l.url)).join("\n");
}

/* ------------------------------------------------------------------ reading it */

const LEAD = /^(?:check out|listen to):?\s+/i;
/** What can stand behind the name: "on Suno", "| Suno", "- made with Suno". */
const TAIL = /\s*(?:[|\u2013\u2014\u00b7:-]\s*suno(?:\s+ai|\s+music)?|[|\u2013\u2014\u00b7:,-]?\s*(?:made |created |shared )?(?:on|with|via|from)\s+suno(?:\s+ai|\s+music)?)\s*[.!:]*$/i;
/** Words that a share says about any song. A line made only of these, with at least one that gives it away, is no name. */
const ANY_SONG = /^(?:check|checking|out|listen|listening|to|hear|play|this|these|that|the|a|an|my|our|new|latest|song|songs|track|tune|music|audio|clip|on|in|at|from|with|via|by|made|make|created|just|i|we|you|it|is|here|here's|heres|share|shared|sharing|sent|send|suno|ai|app|link|url|for|and|your|me|now|playing|open|untitled|new_song)$/i;
const GIVES_AWAY = /^(?:suno|song|songs|track|tune|music|audio|clip|share|shared|sharing|link|url|check|listen|untitled|this)$/i;

function tidy(s: string): string {
  return s
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/(?:www\.|m\.)?suno\.com\/\S+/gi, " ")
    .replace(/[\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "")
    .replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, " ")
    .trim();
}

function plausible(name: string): string {
  const t = name.replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return "";
  const parts = t.split(/[\s,.!?:;|()-]+/).filter(Boolean);
  if (parts.every((w) => ANY_SONG.test(w)) && parts.some((w) => GIVES_AWAY.test(w))) return "";
  return Array.from(t).slice(0, TITLE_MOST).join("").trim();
}

/** The name in quotes, when the quotes hold all that isn't said about any song: `Check out "X" by @you on Suno`. */
function quotedIn(s: string): string {
  const m = /^(.*?)["\u201c\u201d\u00ab\u201e]([^"\u201c\u201d\u00ab\u00bb\u201e]+)["\u201c\u201d\u00bb](.*)$/.exec(s);
  if (!m) return "";
  const before = m[1]!.trim();
  const after = m[3]!.replace(TAIL, "").trim();
  if (before && plausible(before)) return "";
  if (after && !/^[.!:,-]+$/.test(after) && !/^by\s+\S.*$/i.test(after)) return "";
  return plausible(m[2]!);
}

/**
 * The name said without quotes. `bare`: a line with nothing around it counts too (the share's own title).
 * "X by Someone" could be the name itself ("Stand by Me"), so without an @ nobody can tell, and it stays empty.
 */
function plainIn(s: string, bare: boolean): string {
  const lead = LEAD.test(s);
  const tail = TAIL.test(s);
  if (!lead && !tail && !bare) return "";
  let t = s.replace(LEAD, "").replace(TAIL, "").trim();
  t = t.replace(/\s+by\s+@\S+$/i, "");
  if (/\sby\s/i.test(t) || /[@"\u201c\u201d\u00ab\u00bb\u201e]/.test(t) || /^(?:this|my|our|the|a|an|some)\b.*\b(?:song|track|tune|music|one|beat|remix)\b/i.test(t)) return "";
  // A sentence is a message, not a name.
  if (t.length > 80 || /[.!?]\s+\p{L}/u.test(t)) return "";
  return plausible(t.replace(/[\s:|\u2013\u2014-]+$/, ""));
}

/**
 * The song's name, only where the share plainly says it: its title, or words like `"X" on Suno` and "Listen to X".
 * Nobody promised what an app writes here, so anything unclear answers "" and the person types the name.
 */
export function sharedTitle(title: string, text: string): string {
  const head = tidy(title.slice(0, LINE_MOST));
  const lines = text.slice(0, TEXT_MOST).split(/\r?\n/).map(tidy).filter(Boolean);
  for (const l of [head, ...lines]) {
    const q = l && quotedIn(l);
    if (q) return q;
  }
  const own = head && plainIn(head, true);
  if (own) return own;
  for (const l of lines) {
    const p = plainIn(l, false);
    if (p) return p;
  }
  return "";
}

/** The Suno links in a share. A single song gets the name the share says; a list is read like a pasted one. */
export function readShared(s: Pick<SharedIn, "text" | "title">): { links: PastedLink[]; more: number } {
  const text = words(s.text, TEXT_MOST);
  const title = words(s.title, LINE_MOST);
  // Some apps put the link in the title.
  const { links, more } = readPaste(findSunoLinks(text).length ? text : `${text}\n${title}`);
  return links.length === 1 ? { links: [{ ...links[0]!, title: sharedTitle(title, text) || (/\t/.test(text) ? links[0]!.title : "") }], more } : { links, more };
}
