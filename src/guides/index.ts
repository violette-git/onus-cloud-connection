/** Every member guide in one place. See types.ts for the format and search.ts for the search. */
import { ACCOUNT_GUIDES } from "./content/account";
import { WORDS } from "./content/glossary";
import { HEARD_GUIDES } from "./content/heard";
import { PEOPLE_GUIDES } from "./content/people";
import { RADIO_GUIDES } from "./content/radio";
import { ADD_SONG_NEW, ADD_SONG_NOW, SONGS_GUIDES } from "./content/songs";
import { START_GUIDES } from "./content/start";
import { TOPICS } from "./content/topics";
import type { Guide, GuideBlock, TopicId } from "./types";

/**
 * Which "Add a song" guide shows. The one for the single box (files and links in one place) goes with that
 * screen: turn this on in the same release, never before it.
 */
export const ONE_BOX: boolean = true;

export const GUIDES: Guide[] = [...START_GUIDES, ONE_BOX ? ADD_SONG_NEW : ADD_SONG_NOW, ...SONGS_GUIDES, ...RADIO_GUIDES, ...PEOPLE_GUIDES, ...HEARD_GUIDES, ...ACCOUNT_GUIDES];
export { ADD_SONG_NEW, ADD_SONG_NOW, TOPICS, WORDS };

/** What a new artist needs first, at the top of Help. */
export const FIRST: string[] = ["first-steps", "add-a-song", "song-on-the-radio", "find-collabs"];

const BY_SLUG = new Map(GUIDES.map((g) => [g.slug, g]));
export const findGuide = (slug: string | undefined): Guide | undefined => (slug ? BY_SLUG.get(slug) : undefined);
export const guidesIn = (topic: TopicId): Guide[] => GUIDES.filter((g) => g.topic === topic);
export const topicOf = (g: Guide) => TOPICS.find((t) => t.id === g.topic)!;

/** The blocks for where the reader is: the website or the app, and an app that takes shared songs or not. */
export const blocksFor = (g: Guide, app: boolean, share = false): GuideBlock[] =>
  g.blocks.filter((b) => !b.on || (app ? b.on === "app" || b.on === (share ? "app-share" : "app-paste") : b.on === "site"));

/** Sections of the older one-page Help. Links to them are out in the world, so each one leads to its guide. */
export const OLD_SECTIONS: Record<string, string> = {
  what: "/help/what-is-onus",
  requests: "/help/ask-for-a-song",
  pitches: "/help/fill-a-request",
  collabs: "/help/find-collabs",
  collaborators: "/help#word-collaborator",
  songs: "/help/add-a-song",
  drafts: "/help/drafts",
};

export const wordId = (term: string): string => `word-${term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
