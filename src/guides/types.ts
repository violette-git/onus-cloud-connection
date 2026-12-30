/**
 * Member guides (/help and /help/<slug>). The words are plain data, so the pages, the search, the sitemap
 * and the checks in src/guides/guides.test.mjs all read the same thing.
 *
 * Text may hold **bold** (a button or label exactly as the screen shows it) and [words](/path) links.
 */
export type TopicId = "start" | "songs" | "radio" | "people" | "heard" | "account";

export interface Topic {
  id: TopicId;
  title: string;
  /** One line under the topic's name. */
  note: string;
}

/**
 * Leave `on` out for both. "site" shows only on the website, "app" only in the ONUS app. "app-share" and "app-paste"
 * split the app in two: versions that songs can be shared into from the Suno app, and the ones before that.
 */
interface On {
  on?: "site" | "app" | "app-share" | "app-paste";
}

export type GuideBlock = On &
  (
    | { k: "p"; t: string }
    /** A heading inside the guide. The id is its address: /help/<slug>#<id>. */
    | { k: "h"; id: string; t: string }
    | { k: "steps"; items: string[] }
    | { k: "list"; items: string[] }
    /** One thing worth knowing before you go on. */
    | { k: "note"; t: string }
    /** A button to the screen the guide is about. */
    | { k: "go"; to: string; label: string }
    /** Something that goes wrong, and what to do. Several in a row read as one list. */
    | { k: "fix"; q: string; a: string }
  );

export interface Guide {
  /** The address: /help/<slug>. Lower case words with hyphens. Never change one that is live. */
  slug: string;
  topic: TopicId;
  /** What someone wants to do, or the question they have. Sentence case. */
  title: string;
  /** The answer in one or two sentences. Shown under the title and in search results. */
  summary: string;
  /** Everyday words and phrases people would type, that the text itself doesn't use. */
  words: string[];
  blocks: GuideBlock[];
  /** Slugs of guides to read next, up to three. */
  related: string[];
}

export interface Word {
  term: string;
  /** Same small markup as the guides. */
  t: string;
}
