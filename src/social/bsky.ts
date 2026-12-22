/**
 * Bluesky (AT Protocol) posting for the ONUS launch scheduler (/admin/posts, src/social/routes.ts).
 *
 * - linkFacets(text): app.bsky.richtext.facet#link facets for every https:// link and every bare
 *   onus.social link in the text, with UTF-8 byte offsets (what Bluesky counts, not JS string indexes).
 * - postToBluesky(...): signs in with com.atproto.server.createSession (BSKY_HANDLE + an app password),
 *   then writes one app.bsky.feed.post per part (a thread when there are several, each a reply to the one
 *   before), with the link facets and, on the first post, an external link card for its first link when
 *   that page's og tags can be read.
 *
 * No imports, so node --experimental-strip-types can test the pure parts (scripts/social-test.mjs).
 */

export const BSKY_SERVICE = "https://bsky.social";
/** Bluesky's limit is 300 graphemes per post. */
export const BSKY_LIMIT = 300;

export interface LinkFacet {
  index: { byteStart: number; byteEnd: number };
  features: Array<{ $type: "app.bsky.richtext.facet#link"; uri: string }>;
}

/** https:// or http:// links, and bare onus.social links (with an optional path). */
const LINK_RE = /\bhttps?:\/\/[^\s<>"']+|\b(?:www\.)?onus\.social(?:\/[^\s<>"']*)?/gi;
/** Punctuation that ends a sentence is not part of the link. */
const TRAILING = /[.,!?;:)\]}'"]+$/;

function utf8Length(s: string): number {
  return new TextEncoder().encode(s).length;
}

export interface FoundLink {
  /** The link as written in the text. */
  text: string;
  /** The address it points at (bare onus.social links get https://). */
  uri: string;
  /** JS string offsets (UTF-16) in the text. */
  start: number;
  end: number;
}

export function findLinks(text: string): FoundLink[] {
  const out: FoundLink[] = [];
  for (const m of text.matchAll(LINK_RE)) {
    let raw = m[0];
    const start = m.index ?? 0;
    // Part of a longer host (like notonus.social) or of an e-mail address: skip it.
    const before = start > 0 ? text[start - 1] : "";
    if (!/^https?:/i.test(raw) && before && /[\w.@-]/.test(before)) continue;
    const trail = raw.match(TRAILING);
    if (trail) raw = raw.slice(0, raw.length - trail[0].length);
    if (!raw || /^https?:\/\/$/i.test(raw)) continue;
    const uri = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    out.push({ text: raw, uri, start, end: start + raw.length });
  }
  return out;
}

export function linkFacets(text: string): LinkFacet[] {
  return findLinks(text).map((l) => {
    const byteStart = utf8Length(text.slice(0, l.start));
    return {
      index: { byteStart, byteEnd: byteStart + utf8Length(l.text) },
      features: [{ $type: "app.bsky.richtext.facet#link", uri: l.uri }],
    };
  });
}

/** Graphemes, the unit Bluesky's 300 limit counts. */
export function graphemes(text: string): number {
  const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<unknown> } }).Segmenter;
  if (!Seg) return Array.from(text).length;
  let n = 0;
  for (const _ of new Seg(undefined, { granularity: "grapheme" }).segment(text)) n++;
  return n;
}

/** The bsky.app address of a post, from its at:// uri and the account handle. */
export function postWebUrl(atUri: string, handle: string): string | null {
  const m = atUri.match(/^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([A-Za-z0-9]+)$/);
  if (!m) return null;
  return `https://bsky.app/profile/${handle || m[1]}/post/${m[2]}`;
}

/** og:title, og:description and og:image from a page's HTML head (or null when there is no title). */
export function readOgTags(html: string): { title: string; description: string; image: string | null } | null {
  const head = html.slice(0, 200_000);
  const tag = (prop: string): string | null => {
    const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, "i");
    const m = head.match(re);
    if (!m) return null;
    const c = m[0].match(/content=["']([^"']*)["']/i);
    return c ? decodeEntities(c[1] ?? "").trim() : null;
  };
  const title = tag("og:title") ?? tag("twitter:title");
  if (!title) return null;
  return { title: title.slice(0, 300), description: (tag("og:description") ?? tag("description") ?? "").slice(0, 1000), image: tag("og:image") };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/* ------------------------------------------------------------------ posting */

export interface BskyCreds {
  handle: string;
  appPassword: string;
  service?: string;
}

export interface PostResult {
  ok: boolean;
  /** bsky.app address of the first post (the one people open). */
  url?: string;
  error?: string;
  /** How many posts went out (a thread can stop part way). */
  sent: number;
}

interface Ref {
  uri: string;
  cid: string;
}

class BskyError extends Error {}

async function xrpc(fetcher: typeof fetch, service: string, method: string, body: unknown, jwt?: string, raw?: { bytes: Uint8Array; type: string }): Promise<Record<string, unknown>> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (jwt) headers.authorization = `Bearer ${jwt}`;
  headers["content-type"] = raw ? raw.type : "application/json";
  const res = await fetcher(`${service}/xrpc/${method}`, {
    method: "POST",
    headers,
    body: raw ? (raw.bytes as BodyInit) : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const why = typeof data.message === "string" ? data.message : typeof data.error === "string" ? data.error : `status ${res.status}`;
    if (method === "com.atproto.server.createSession" && (res.status === 401 || data.error === "AuthenticationRequired")) {
      throw new BskyError("Bluesky did not accept BSKY_HANDLE and BSKY_APP_PASSWORD. Make a new app password in Bluesky settings and update the Pages secret.");
    }
    throw new BskyError(`Bluesky said: ${why}`.slice(0, 400));
  }
  return data;
}

/** A link card for the first link, when its page has og tags. Never throws: no card is fine. */
async function linkCard(fetcher: typeof fetch, service: string, jwt: string, uri: string): Promise<Record<string, unknown> | null> {
  try {
    const page = await fetcher(uri, { headers: { accept: "text/html", "user-agent": "ONUS-link-card/1.0" }, signal: AbortSignal.timeout(5000), redirect: "follow" });
    if (!page.ok || !(page.headers.get("content-type") ?? "").includes("text/html")) return null;
    const og = readOgTags(await page.text());
    if (!og) return null;
    const external: Record<string, unknown> = { uri, title: og.title, description: og.description };
    if (og.image && /^https:\/\//.test(og.image)) {
      try {
        const img = await fetcher(og.image, { signal: AbortSignal.timeout(5000) });
        const type = img.headers.get("content-type") ?? "";
        if (img.ok && /^image\/(png|jpeg|webp|gif)$/.test(type)) {
          const bytes = new Uint8Array(await img.arrayBuffer());
          if (bytes.length > 0 && bytes.length <= 950_000) {
            const up = await xrpc(fetcher, service, "com.atproto.repo.uploadBlob", null, jwt, { bytes, type });
            if (up.blob) external.thumb = up.blob;
          }
        }
      } catch {
        /* A card without a picture. */
      }
    }
    return { $type: "app.bsky.embed.external", external };
  } catch {
    return null;
  }
}

/**
 * Posts `parts` (one part is a single post; more make a thread). Returns the first post's address, or why
 * it did not go out. `now` is for tests.
 */
export async function postToBluesky(creds: BskyCreds, parts: string[], fetcher: typeof fetch = (i, init) => fetch(i, init), now: () => Date = () => new Date()): Promise<PostResult> {
  const service = (creds.service || BSKY_SERVICE).replace(/\/+$/, "");
  const texts = parts.map((p) => p.trim()).filter(Boolean);
  if (!texts.length) return { ok: false, error: "The post has no text.", sent: 0 };
  const long = texts.findIndex((t) => graphemes(t) > BSKY_LIMIT);
  if (long >= 0) return { ok: false, error: `Post ${long + 1} is over Bluesky's ${BSKY_LIMIT} characters. Shorten it and try again.`, sent: 0 };
  let sent = 0;
  let firstUrl: string | undefined;
  try {
    const session = await xrpc(fetcher, service, "com.atproto.server.createSession", { identifier: creds.handle, password: creds.appPassword });
    const jwt = String(session.accessJwt ?? "");
    const did = String(session.did ?? "");
    const handle = String(session.handle ?? creds.handle);
    if (!jwt || !did) throw new BskyError("Bluesky sign-in gave no session.");
    let root: Ref | null = null;
    let parent: Ref | null = null;
    for (let i = 0; i < texts.length; i++) {
      const text = texts[i]!;
      const record: Record<string, unknown> = { $type: "app.bsky.feed.post", text, createdAt: now().toISOString(), langs: ["en"] };
      const facets = linkFacets(text);
      if (facets.length) record.facets = facets;
      if (i === 0 && facets.length) {
        const card = await linkCard(fetcher, service, jwt, findLinks(text)[0]!.uri);
        if (card) record.embed = card;
      }
      if (root && parent) record.reply = { root, parent };
      const made = await xrpc(fetcher, service, "com.atproto.repo.createRecord", { repo: did, collection: "app.bsky.feed.post", record }, jwt);
      const ref = { uri: String(made.uri ?? ""), cid: String(made.cid ?? "") };
      if (!ref.uri || !ref.cid) throw new BskyError("Bluesky did not say where the post went.");
      sent++;
      if (i === 0) {
        root = ref;
        firstUrl = postWebUrl(ref.uri, handle) ?? undefined;
      }
      parent = ref;
    }
    if (!firstUrl) return { ok: false, error: "Posted, but the post address could not be read.", sent };
    return { ok: true, url: firstUrl, sent };
  } catch (e) {
    const msg = e instanceof BskyError ? e.message : "Bluesky did not answer just now.";
    // A thread that stopped part way still counts as posted, with a note.
    if (sent > 0 && firstUrl) return { ok: true, url: firstUrl, sent, error: `Only ${sent} of ${texts.length} posts went out: ${msg}` };
    return { ok: false, error: msg, sent };
  }
}
