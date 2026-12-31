/**
 * The stops of the tour, as plain data: which screen, what to light up there, and the words.
 * A screen marks what a stop points at with data-tour="<name>". The first one that can be seen is used, and a stop
 * whose mark is missing still shows its words. A handful of stops, one idea each.
 */
import type { Path } from "./types";

export type Who = "listen" | "make";

export interface Stop {
  key: string;
  /** Its name on the dial. */
  name: string;
  who?: Who;
  /** The screen. Left out: whatever screen they are on. */
  to?: Path;
  /** Marks to light up, best first. */
  at: string[];
  /** The one thing in the light that can really be pressed, when there is one. */
  press?: string;
  title: string;
  text: string;
  /** Leaves this stop out for someone who switched that page off (lib/myOnus.ts). */
  needs?: Path;
  /** Only while a challenge is open, and only for someone who has challenges on. */
  challenge?: true;
  /** Only while ONUS tokens are on. */
  tokens?: true;
  /** Makes room for the tokens stop, so the tour stays the same length. */
  gives?: true;
}

const mark = (name: string) => `[data-tour="${name}"]`;

export const APP_STOPS: Stop[] = [
  { key: "radio", name: "Radio", to: "/", at: [mark("play")], press: mark("play"), title: "Press play", text: "This is ONUS Radio. It plays all day and all night, and everyone on a channel hears the same second." },
  { key: "challenge", name: "Challenge", to: "/", at: [mark("challenge")], challenge: true, title: "Enter the challenge", text: "One idea, one song each, and a judge picks up to three winners. This stays here while a challenge is open." },
  { key: "channels", name: "Channels", who: "listen", to: "/", at: [mark("channels")], title: "Turn the dial", text: "Every channel has its own sound and its own host. Slide the cover sideways or tap a name." },
  { key: "explore", name: "Explore", to: "/explore", at: [mark("search")], title: "Look for anything", text: "Songs, people and genres. Tap a song and it plays, with the rest of the list lined up behind it." },
  { key: "likes", name: "Likes", who: "listen", gives: true, to: "/library", at: [mark("likes")], title: "Hearts land here", text: "Press the heart on anything you hear, the radio included. You find it again in your Library." },
  { key: "songs", name: "Your songs", who: "make", to: "/you", at: [mark("add")], title: "Put your songs in", text: "Add files or links, one or many at once. With its file, a song can play on the radio, in the app and in the car." },
  { key: "people", name: "People", to: "/community", at: [mark("rooms"), mark("wall")], title: "Come say hi", text: "This tab is for people: chat rooms, the forum and songs that need a hand." },
  { key: "yours", name: "You", who: "make", gives: true, to: "/you", at: [mark("mine")], title: "Hide what you don't use", text: "Switch things off here and they leave your menus. Your page, messages and settings are on this tab too." },
  { key: "tokens", name: "Tokens", to: "/you", at: [mark("tokens")], tokens: true, title: "It all adds up", text: "Songs, comments, reviews and games earn ONUS tokens. Your total is here and on your page. Tap it for what earns what." },
];

export const SITE_STOPS: Stop[] = [
  { key: "radio", name: "Radio", to: "/radio", at: [mark("play"), mark("channels")], press: mark("play"), title: "Press Tune in", text: "This is ONUS Radio. It plays all day and all night, and everyone on a channel hears the same second." },
  { key: "channels", name: "Channels", who: "listen", to: "/radio", at: [mark("channels")], title: "Pick a channel", text: "Every channel has its own sound and its own host. Change whenever you like." },
  { key: "explore", name: "Explore", to: "/explore", at: [mark("explore")], title: "Find songs and people", text: "What's trending, what's new, musicians and genres. Each has its own tab here." },
  { key: "follow", name: "People", who: "listen", to: "/explore?tab=musicians", at: [mark("person")], press: `${mark("person")} button`, title: "Follow someone", text: "Their new songs and posts show up on your Home page. Press Follow now, or come back later." },
  { key: "songs", name: "Your songs", who: "make", to: "/", at: [mark("add")], title: "Put your songs in", text: "Add files or links, one or many at once. With its file, a song can play on the radio and in the app." },
  { key: "challenge", name: "Challenge", to: "/", at: [mark("challenge")], challenge: true, title: "Enter the challenge", text: "One idea, one song each, and a judge picks up to three winners. This stays here while a challenge is open." },
  { key: "make", name: "Together", who: "make", to: "/make", at: [mark("collabs")], needs: "/collabs", title: "Make one with someone", text: "Ask for vocals, lyrics or cover art, or lend a hand on someone else's song." },
  { key: "rest", name: "The rest", gives: true, at: [mark("menu"), mark("help")], title: "Everything else", text: "The other pages are up here, and Help has a short guide for each thing you can do." },
  { key: "tokens", name: "Tokens", to: "/tokens", at: [mark("tokens")], tokens: true, title: "It all adds up", text: "Songs, comments, reviews and games earn ONUS tokens, and your total shows on your page. Everything else is in the menu, with Help." },
];
