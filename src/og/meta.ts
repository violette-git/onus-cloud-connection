/**
 * Link preview tags: what each kind of page says in its card, and how the page's HTML head is
 * rewritten. Pure functions, no Workers APIs, so they are unit tested in Node (scripts/og-test.mjs).
 *
 * Safety:
 * - Every value is escaped for an HTML attribute (& < > " ').
 * - Image and page URLs are built here from the request's own origin and an id or handle that
 *   matched a strict pattern. Nothing from a row (no Suno link, avatar or user URL) becomes a URL.
 * - Only columns the anon key may already read are asked for, and RLS decides the rest.
 */

import { TOOLS, toolInfo, type ToolId } from "../lib/tools";
import { aiTag, modelTag } from "../lib/models";
import { oembedUrl } from "../lib/features/new/embed";

export type Kind = "song" | "profile" | "request" | "collab";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HANDLE = /^[A-Za-z0-9_]{3,24}$/;

export const SITE_NAME = "ONUS";
export const DEFAULT_TITLE = "ONUS: free 24/7 radio and a home for AI musicians";
export const DEFAULT_DESCRIPTION =
  "A free 24/7 radio station and community for AI musicians on any tool. Send your song and it plays on air for everyone listening. Find collabs, get feedback, hang out.";
/** ?v= changes whenever the default card is redrawn, so X, Facebook and Discord fetch the new picture. */
export const DEFAULT_IMAGE_PATH = "/og-default.png?v=3";
export const DEFAULT_IMAGE_ALT = "The ONUS mark on a two-ink riso print in acid and black.";

/** A page route that gets its own card: kind plus the id or handle from the path. */
export interface Target {
  kind: Kind;
  key: string;
}

export function matchPage(pathname: string): Target | null {
  // An artist's press kit is shared with the same picture and words as their profile.
  const m = pathname.replace(/^(\/u\/[^/]+)\/press\/?$/, "$1").match(/^\/(songs|u|requests|collabs)\/([^/]+)\/?$/);
  if (!m) return null;
  return checkTarget(m[1] === "songs" ? "song" : m[1] === "u" ? "profile" : m[1] === "requests" ? "request" : "collab", decodeSafe(m[2]!));
}

/** /og/song/<id>.png, /og/u/<handle>.png, /og/request/<id>.png, /og/collab/<id>.png */
export function matchImage(pathname: string): Target | null {
  const m = pathname.match(/^\/og\/(song|u|request|collab)\/([^/]+)\.png$/);
  if (!m) return null;
  return checkTarget(m[1] === "u" ? "profile" : (m[1] as Kind), decodeSafe(m[2]!));
}

function decodeSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return "";
  }
}

function checkTarget(kind: Kind, key: string): Target | null {
  if (kind === "profile") return HANDLE.test(key) ? { kind, key } : null;
  return UUID.test(key) ? { kind, key: key.toLowerCase() } : null;
}

/** PostgREST path (after /rest/v1/) for the one public row behind a target. Explicit columns only. */
export function restPath(t: Target): string {
  const P = "handle,display_name";
  const k = encodeURIComponent(t.key);
  switch (t.kind) {
    case "song":
      return `songs?select=id,title,description,genres,made_with,model_version,ai_level,owner:profiles!songs_owner_id_fkey(${P})&id=eq.${k}&limit=1`;
    case "profile":
      return `profiles?select=id,handle,display_name,bio,genres&handle=eq.${k}&limit=1`;
    case "request":
      return `song_requests?select=id,title,brief,genres,status,requester:profiles!song_requests_requester_id_fkey(${P})&id=eq.${k}&limit=1`;
    case "collab":
      return `collab_posts?select=id,title,description,looking_for,genres,status,author:profiles!collab_posts_author_id_fkey(${P})&id=eq.${k}&limit=1`;
  }
}

/** The fields a card needs, taken from a row. Unknown or malformed rows give null (default card). */
export interface Item {
  kind: Kind;
  key: string;
  /** Plate seed: the row id. */
  id: string;
  title: string;
  body: string;
  handle: string | null;
  name: string | null;
  tags: string[];
  /** Songs: the tool it was made with (a known tool id only; anything else counts as unknown). */
  tool?: ToolId | null;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : []);
function person(v: unknown): { handle: string | null; name: string | null } {
  const o = (Array.isArray(v) ? v[0] : v) as Record<string, unknown> | null | undefined;
  const h = str(o?.handle);
  return { handle: HANDLE.test(h) ? h : null, name: str(o?.display_name).trim() || null };
}

export function toItem(t: Target, rows: unknown): Item | null {
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  const r = rows[0] as Record<string, unknown>;
  if (!r || typeof r !== "object") return null;
  const id = str(r.id);
  if (!UUID.test(id)) return null;
  switch (t.kind) {
    case "song": {
      const title = str(r.title).trim();
      if (!title || id.toLowerCase() !== t.key) return null;
      const p = person(r.owner);
      const madeWith = str(r.made_with);
      const tool = (TOOLS.some((x) => x.id === madeWith) ? madeWith : null) as ToolId | null;
      // The model and AI tags lead the card's chips when the song has them (same words as the site).
      const made = [modelTag(madeWith, str(r.model_version) || null), aiTag(str(r.ai_level) || null)?.short ?? null].filter((x): x is string => !!x);
      return { kind: "song", key: t.key, id, title, body: str(r.description), handle: p.handle, name: p.name, tags: [...made, ...strs(r.genres)], tool };
    }
    case "profile": {
      const handle = str(r.handle);
      if (handle !== t.key) return null;
      const name = str(r.display_name).trim() || null;
      return { kind: "profile", key: t.key, id, title: name || `@${handle}`, body: str(r.bio), handle, name, tags: strs(r.genres) };
    }
    case "request": {
      const title = str(r.title).trim();
      if (!title || id.toLowerCase() !== t.key) return null;
      const p = person(r.requester);
      return { kind: "request", key: t.key, id, title, body: str(r.brief), handle: p.handle, name: p.name, tags: strs(r.genres) };
    }
    case "collab": {
      const title = str(r.title).trim();
      if (!title || id.toLowerCase() !== t.key) return null;
      const p = person(r.author);
      const tags = strs(r.looking_for).length ? strs(r.looking_for) : strs(r.genres);
      return { kind: "collab", key: t.key, id, title, body: str(r.description), handle: p.handle, name: p.name, tags };
    }
  }
}

/** ONUS's own label for each kind (shown on the card and in titles). */
export const KIND_LABEL: Record<Kind, string> = { song: "Song", profile: "Musician", request: "Request", collab: "Collab" };

export function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** Removes control characters, collapses whitespace and cuts at a word boundary with an ellipsis. */
export function truncate(s: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  const t = s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  const chars = Array.from(t);
  if (chars.length <= max) return t;
  let cut = chars.slice(0, max - 1).join("");
  const sp = cut.lastIndexOf(" ");
  if (sp > max * 0.6) cut = cut.slice(0, sp);
  return `${cut.replace(/[\s.,;:!?-]+$/u, "")}…`;
}

/** A short hash of what the card shows, so the image URL changes when the card would. */
export function cardVersion(item: Item): string {
  // "social" is the card design: change it when the card's look changes, so apps fetch the new picture.
  const s = ["social", item.title, item.handle ?? "", item.tags.slice(0, 3).join("|")].join("\n");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

export interface Meta {
  title: string;
  description: string;
  /** Absolute URL of the page (og:url), or null for the site-wide default. */
  url: string | null;
  image: string;
  imageAlt: string;
  type: "website" | "music.song" | "profile" | "article";
  /** Where other sites ask for this page's player (songs). */
  oembed?: string;
}

const IMAGE_SEGMENT: Record<Kind, string> = { song: "song", profile: "u", request: "request", collab: "collab" };
const PAGE_SEGMENT: Record<Kind, string> = { song: "songs", profile: "u", request: "requests", collab: "collabs" };

export function defaultMeta(origin: string): Meta {
  return { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, url: null, image: `${origin}${DEFAULT_IMAGE_PATH}`, imageAlt: DEFAULT_IMAGE_ALT, type: "website" };
}

/** "A Suno song", "A Treblo song", "An Eleven Music song", or "A song" when the tool is unknown or another tool. */
export function songNoun(tool: ToolId | null | undefined): string {
  if (!tool || tool === "other") return "A song";
  const label = toolInfo(tool).label;
  return `${/^[AEIOU]/.test(label) ? "An" : "A"} ${label} song`;
}

export function itemMeta(item: Item, origin: string): Meta {
  const by = item.handle ? ` by @${item.handle}` : "";
  const title = truncate(item.title, 80);
  const key = encodeURIComponent(item.key);
  const url = `${origin}/${PAGE_SEGMENT[item.kind]}/${key}`;
  const image = `${origin}/og/${IMAGE_SEGMENT[item.kind]}/${key}.png?v=${cardVersion(item)}`;
  const body = truncate(item.body, 180);
  const tags = item.tags.slice(0, 4).join(", ");
  switch (item.kind) {
    case "song":
      return {
        title: `${title}${by} | ONUS`,
        description: body || (tags ? `${songNoun(item.tool)}${by} on ONUS. ${tags}.` : `${songNoun(item.tool)}${by} on ONUS, a home for AI musicians.`),
        url,
        image,
        imageAlt: `Cover plate for the song ${title}${by}.`,
        type: "music.song",
        oembed: oembedUrl({ kind: "song", id: item.key }),
      };
    case "profile": {
      const who = item.name ? `${truncate(item.name, 60)} (@${item.handle})` : `@${item.handle}`;
      return {
        title: `${who} | ONUS`,
        description: body || `${who} makes music with AI. Songs, radio and collabs on ONUS.`,
        url,
        image,
        imageAlt: `ONUS card for ${who}.`,
        type: "profile",
      };
    }
    case "request":
      return {
        title: `Song request: ${title} | ONUS`,
        description: body || `A custom song request${by} on ONUS.`,
        url,
        image,
        imageAlt: `ONUS card for the song request ${title}.`,
        type: "article",
      };
    case "collab":
      return {
        title: `Collab: ${title} | ONUS`,
        description: body || (tags ? `Looking for ${tags}. A collab${by} on ONUS.` : `A collab${by} on ONUS.`),
        url,
        image,
        imageAlt: `ONUS card for the collab ${title}.`,
        type: "article",
      };
  }
}

/** The tags that go between <!--og:start--> and <!--og:end--> (and the <title>). */
export function headTags(m: Meta): string {
  const e = escapeAttr;
  const tags = [
    `<meta name="description" content="${e(m.description)}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:type" content="${e(m.type)}" />`,
    `<meta property="og:title" content="${e(m.title)}" />`,
    `<meta property="og:description" content="${e(m.description)}" />`,
    ...(m.url ? [`<meta property="og:url" content="${e(m.url)}" />`, `<link rel="canonical" href="${e(m.url)}" />`] : []),
    `<meta property="og:image" content="${e(m.image)}" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${e(m.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${e(m.title)}" />`,
    `<meta name="twitter:description" content="${e(m.description)}" />`,
    `<meta name="twitter:image" content="${e(m.image)}" />`,
    `<meta name="twitter:image:alt" content="${e(m.imageAlt)}" />`,
    ...(m.oembed ? [`<link rel="alternate" type="application/json+oembed" title="${e(m.title)}" href="${e(m.oembed)}" />`] : []),
  ];
  return tags.join("\n    ");
}

const BLOCK = /<!--og:start-->[\s\S]*?<!--og:end-->/;

/**
 * Puts the meta block and title into index.html. Returns the HTML unchanged when the markers are
 * missing, so a page is never broken by a preview problem.
 */
export function injectMeta(html: string, m: Meta): string {
  if (!BLOCK.test(html)) return html;
  const out = html.replace(BLOCK, () => `<!--og:start-->\n    ${headTags(m)}\n    <!--og:end-->`);
  return out.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeAttr(m.title)}</title>`);
}
