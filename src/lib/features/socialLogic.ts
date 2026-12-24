/**
 * Pure parts of the launch post scheduler (/admin/posts): the sites, where "Open" goes (with the text
 * filled in where the site allows it), character counts per site, the calendar file (.ics) and the
 * grouping by day. No imports, so node can test it (scripts/social-test.mjs).
 */

export type SocialSite =
  | "x"
  | "bluesky"
  | "instagram"
  | "threads"
  | "facebook"
  | "tiktok"
  | "youtube"
  | "reddit"
  | "discord"
  | "suno"
  | "hackernews"
  | "producthunt";
export type SocialStatus = "planned" | "posted" | "skipped" | "failed";

export interface SocialPost {
  id: string;
  site: SocialSite;
  kind: string;
  title: string;
  body: string;
  parts: string[] | null;
  media: string | null;
  note: string;
  scheduled_at: string;
  auto: boolean;
  status: SocialStatus;
  posted_at: string | null;
  post_url: string | null;
  last_error: string | null;
  claimed_at: string | null;
  updated_at: string;
}

export interface SiteInfo {
  label: string;
  /** Character limit per post, when the site has a short one. */
  limit?: number;
  /** True when Open fills the text in for him. */
  prefills: boolean;
}

export const SITES: Record<SocialSite, SiteInfo> = {
  x: { label: "X", limit: 280, prefills: true },
  bluesky: { label: "Bluesky", limit: 300, prefills: true },
  threads: { label: "Threads", limit: 500, prefills: true },
  instagram: { label: "Instagram", limit: 2200, prefills: false },
  facebook: { label: "Facebook", prefills: false },
  tiktok: { label: "TikTok", limit: 2200, prefills: false },
  youtube: { label: "YouTube", prefills: false },
  reddit: { label: "Reddit", prefills: false },
  discord: { label: "Discord", limit: 2000, prefills: false },
  suno: { label: "Suno", prefills: false },
  hackernews: { label: "Hacker News", prefills: false },
  producthunt: { label: "Product Hunt", prefills: false },
};
export const SITE_ORDER = Object.keys(SITES) as SocialSite[];

export const FACEBOOK_PAGE = "https://www.facebook.com/profile.php?id=61597957197914";

/** Plain upload or home pages for sites with no way to fill the text in. */
const PLAIN_PAGE: Partial<Record<SocialSite, string>> = {
  instagram: "https://www.instagram.com/",
  facebook: FACEBOOK_PAGE,
  tiktok: "https://www.tiktok.com/upload",
  youtube: "https://studio.youtube.com",
  reddit: "https://www.reddit.com/",
  discord: "https://discord.com/channels/@me",
  suno: "https://suno.com/me",
  hackernews: "https://news.ycombinator.com/submit",
  producthunt: "https://www.producthunt.com/posts/new",
};

const enc = encodeURIComponent;

/**
 * Where "Open" goes for a post (or one part of a thread). X, Bluesky and Threads get the text filled in;
 * the r/SideProject post gets its title and text; everything else opens the site's page to paste into.
 */
export function composerUrl(post: Pick<SocialPost, "id" | "site" | "title" | "note">, text: string): string {
  switch (post.site) {
    case "x":
      return `https://x.com/intent/post?text=${enc(text)}`;
    case "bluesky":
      return `https://bsky.app/intent/compose?text=${enc(text)}`;
    case "threads":
      return `https://www.threads.com/intent/post?text=${enc(text)}`;
    case "reddit":
      if (post.id === "reddit-sideproject" || /r\/SideProject\b/i.test(post.note)) {
        return `https://www.reddit.com/r/SideProject/submit?title=${enc(post.title)}&text=${enc(text)}`;
      }
      return PLAIN_PAGE.reddit!;
    default:
      return PLAIN_PAGE[post.site] ?? "https://onus.social/";
  }
}

/** True when Open fills this post's text in. */
export function opensPrefilled(post: Pick<SocialPost, "id" | "site" | "note">): boolean {
  if (post.site === "reddit") return post.id === "reddit-sideproject" || /r\/SideProject\b/i.test(post.note);
  return SITES[post.site]?.prefills ?? false;
}

/* ---------------- character counts ---------------- */

const LINK_RE = /\bhttps?:\/\/[^\s<>"']+|\b(?:www\.)?[a-z0-9-]+\.(?:social|com|net|org|app|io|co|gg|fm)(?:\/[^\s<>"']*)?/gi;

function graphemes(text: string): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<unknown> } }).Segmenter;
  if (!Seg) return Array.from(text).length;
  let n = 0;
  for (const _ of new Seg(undefined, { granularity: "grapheme" }).segment(text)) n++;
  return n;
}

/**
 * How long a post is the way the site counts it. X counts every link as 23 characters (its t.co
 * length); Bluesky and Threads count characters as you see them.
 */
export function countFor(site: SocialSite, text: string): { count: number; limit: number | null; over: boolean } {
  const limit = SITES[site]?.limit ?? null;
  let count: number;
  if (site === "x") {
    let links = 0;
    const rest = text.replace(LINK_RE, () => {
      links++;
      return "";
    });
    count = graphemes(rest) + links * 23;
  } else {
    count = graphemes(text);
  }
  return { count, limit, over: limit != null && count > limit };
}

/** The texts of a post: each thread part, or the one body. */
export function textsOf(post: Pick<SocialPost, "body" | "parts">): string[] {
  const parts = Array.isArray(post.parts) ? post.parts.filter((p) => typeof p === "string") : [];
  return parts.length ? parts : [post.body ?? ""];
}

/* ---------------- media ---------------- */

/** Art files shipped with the site (public/launch/). */
export const LAUNCH_ART = ["post-launch-1080x1350.png", "story-launch-1080x1920.png"];

/** A download link for the media when it is one of the launch art files, else null (it is a note, like "car clip"). */
export function mediaHref(media: string | null): string | null {
  if (!media) return null;
  const name = media.trim().replace(/^.*\//, "");
  return LAUNCH_ART.includes(name) ? `/launch/${name}` : null;
}

/* ---------------- days and times ---------------- */

/** YYYY-MM-DD of a moment in a time zone (the browser's when none is given). */
export function dayKey(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  const p = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function groupByDay<T extends { scheduled_at: string }>(posts: T[], timeZone?: string): Array<{ day: string; posts: T[] }> {
  const sorted = [...posts].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at) || 0);
  const out: Array<{ day: string; posts: T[] }> = [];
  for (const p of sorted) {
    const day = dayKey(p.scheduled_at, timeZone);
    const last = out[out.length - 1];
    if (last && last.day === day) last.posts.push(p);
    else out.push({ day, posts: [p] });
  }
  return out;
}

/** "2026-12-27T10:00" in local time, for a datetime-local field. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A datetime-local value (local time) back to an ISO time, or null when it is not a time. */
export function fromLocalInput(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A claim older than this means a post got stuck going out. */
export const STUCK_MS = 10 * 60_000;
export function isStuck(post: Pick<SocialPost, "claimed_at" | "status">, now = Date.now()): boolean {
  if (!post.claimed_at || (post.status !== "planned" && post.status !== "failed")) return false;
  return now - new Date(post.claimed_at).getTime() > STUCK_MS;
}

/* ---------------- calendar file ---------------- */

function icsTime(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds a content line at 75 octets (RFC 5545), never inside a UTF-8 character. */
export function icsFold(line: string): string {
  const te = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  let max = 75;
  for (const ch of line) {
    const n = te.encode(ch).length;
    if (bytes + n > max) {
      out.push(cur);
      cur = "";
      bytes = 0;
      max = 74; // continuation lines start with one space
    }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join("\r\n ");
}

/**
 * A calendar of the planned posts: one 15 minute event per post at its time, with the text and the
 * Open link in the notes and an alarm 10 minutes before. `stamp` is the file's DTSTAMP (now).
 */
export function buildIcs(posts: SocialPost[], stamp: string, adminUrl = "https://onus.social/admin/posts"): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ONUS//Launch posts//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:ONUS launch posts"];
  const planned = posts.filter((p) => p.status === "planned").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  for (const p of planned) {
    const site = SITES[p.site]?.label ?? p.site;
    const texts = textsOf(p);
    const open = composerUrl(p, texts[0] ?? "");
    const desc = [
      texts.length > 1 ? texts.map((t, i) => `${i + 1}/${texts.length}: ${t}`).join("\n\n") : texts[0] ?? "",
      p.media ? `Media: ${p.media}` : "",
      p.note ? `Note: ${p.note}` : "",
      `Open ${site}: ${open}`,
      `ONUS posts page: ${adminUrl}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    const start = new Date(p.scheduled_at);
    const end = new Date(start.getTime() + 15 * 60_000).toISOString();
    lines.push(
      "BEGIN:VEVENT",
      `UID:${p.id}@onus.social`,
      `DTSTAMP:${icsTime(stamp)}`,
      `DTSTART:${icsTime(p.scheduled_at)}`,
      `DTEND:${icsTime(end)}`,
      `SUMMARY:${icsEscape(`Post on ${site}: ${p.title}`)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      `URL:${adminUrl}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${icsEscape(`Post on ${site} in 10 minutes: ${p.title}`)}`,
      "TRIGGER:-PT10M",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(icsFold).join("\r\n")}\r\n`;
}

/** "2026-12-27T10:00" read as wall-clock time in `timeZone` (like America/Chicago), as an ISO time. */
export function zonedToIso(local: string, timeZone: string): string {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) throw new Error(`Not a local time: ${local}`);
  const want = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  const offsetAt = (t: number) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)?.value ?? 0);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - t;
  };
  let t = want - offsetAt(want);
  t = want - offsetAt(t);
  return new Date(t).toISOString();
}
