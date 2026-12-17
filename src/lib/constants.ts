import type { RequestStatus } from "./types";

export const GENRE_PRESETS = [
  "Pop",
  "Hip hop",
  "R&B",
  "Rock",
  "Indie",
  "Country",
  "Electronic",
  "House",
  "Lo-fi",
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
  budgetDollars: 10000,
  pitchMessage: { min: 5, max: 1000 },
  deliveryNote: 1000,
  collabTitle: { min: 3, max: 90 },
  collabDescription: { min: 10, max: 2000 },
  replyMessage: { min: 2, max: 1000 },
  messageBody: { min: 1, max: 2000 },
  reportReason: { min: 3, max: 500 },
  tags: 8,
  tagLength: 30,
} as const;
