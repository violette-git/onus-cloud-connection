import type { Accent, ForumCategory, RequestStatus } from "./types";

export const GENRE_PRESETS = [
  "Pop",
  "Hip hop",
  "R&B",
  "Rock",
  "Indie",
  "Country",
  "Electronic",
  "House",
  "Drum and bass",
  "Hardstyle",
  "Jungle",
  "Lo-fi",
  "Experimental",
  "Jazz",
  "Soul",
  "Gospel",
  "Folk",
  "Metal",
  "Punk",
  "Latin",
  "Afrobeats",
  "K-pop",
  "Reggae",
  "Ambient",
  "Cinematic",
  "Musical theatre",
  "Children's",
  "Comedy",
] as const;

/** The genre chips on Explore and the requests board: the list down to Metal. */
export const GENRE_FILTERS = GENRE_PRESETS.slice(0, 18);

export const LOOKING_FOR = [
  "Vocals",
  "Lyrics",
  "Beat/arrangement",
  "Cover art",
  "Video",
  "Mixing/mastering",
  "Feature verse",
  "Other",
] as const;

export const SKILL_PRESETS = [
  "Songwriting",
  "Lyrics",
  "Prompt craft",
  "Vocals",
  "Production",
  "Mixing/mastering",
  "Cover art",
  "Video",
  "Personas",
] as const;

export const STATUS_LABEL: Record<RequestStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  delivered: "Delivered",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Limits mirror the database constraints. */
export const LIMITS = {
  handle: { min: 3, max: 24, pattern: /^[A-Za-z0-9_]{3,24}$/ },
  displayName: 60,
  bio: 600,
  sunoHandle: /^[A-Za-z0-9_.-]{1,40}$/,
  requestTitle: { min: 3, max: 90 },
  requestBrief: { min: 10, max: 2000 },
  occasion: 60,
  mood: 60,
  /** Most song tokens a budget, price, goal or pledge can say (whole numbers). */
  songTokens: 100000,
  pitchMessage: { min: 5, max: 1000 },
  deliveryNote: 1000,
  collabTitle: { min: 3, max: 90 },
  collabDescription: { min: 10, max: 2000 },
  replyMessage: { min: 2, max: 1000 },
  messageBody: { min: 1, max: 2000 },
  reportReason: { min: 3, max: 500 },
  tags: 8,
  tagLength: 30,
  /* Social suite */
  location: 60,
  links: 5,
  songTitle: { min: 1, max: 120 },
  songDescription: 1000,
  songGenres: 6,
  postBody: { min: 1, max: 2000 },
  commentBody: { min: 1, max: 1000 },
  playlistTitle: { min: 1, max: 100 },
  playlistDescription: 600,
  videoTitle: { min: 1, max: 120 },
  topicTitle: { min: 3, max: 140 },
  topicBody: { min: 1, max: 5000 },
  forumReply: { min: 1, max: 5000 },
} as const;

/** Comment replies nest this many levels deep (top-level comments are level 1). Mirrors the database rule. */
export const COMMENT_MAX_DEPTH = 8;

export const FORUM_CATEGORIES: Array<{ key: ForumCategory; label: string; blurb: string }> = [
  { key: "general", label: "General", blurb: "Anything about making music with AI tools." },
  { key: "feedback", label: "Feedback", blurb: "Share a song and ask for honest notes." },
  { key: "prompts", label: "Prompts", blurb: "Styles, tags and prompt craft that worked." },
  { key: "showcase", label: "Showcase", blurb: "Show off something you are proud of." },
  { key: "collabs", label: "Collabs", blurb: "Talk about working together." },
  { key: "help", label: "Help", blurb: "Questions about ONUS or your music tools." },
];

export const FORUM_LABEL: Record<ForumCategory, string> = Object.fromEntries(FORUM_CATEGORIES.map((c) => [c.key, c.label])) as Record<ForumCategory, string>;

export const ACCENTS: Accent[] = ["violet", "blue", "teal", "green", "amber", "rose", "mono"];
