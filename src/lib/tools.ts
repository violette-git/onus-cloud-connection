/**
 * Provider adapters: one entry per AI music tool ONUS knows. The database twin is tool_plans(),
 * tool_link_ok() and tool_radio_ok() (migration 20261221060000_onus_multitool_core.sql); keep both in step.
 * Adding the next tool means adding one entry here and one branch in each of those three SQL functions.
 */
export type ToolId = "suno" | "treblo" | "flow_music" | "eleven_music" | "udio" | "other";
export type AiLevel = "ai_generated" | "ai_core" | "ai_production" | "no_ai";
export type ProvenanceStatus = "verified" | "no_record" | "unclear" | "error";

export interface ToolPlan {
  id: string;
  label: string;
  /** Can this plan's songs be shared on a streaming site like ONUS (the tool's own terms)? */
  streamOk: boolean;
}

export interface ToolInfo {
  id: ToolId;
  label: string;
  /** Short line for pickers. */
  blurb: string;
  /** The tool's own site, for "Open on ..." links. */
  site: string | null;
  /** Song page link pattern on the tool's own site (non-Suno tools). Mirrors tool_link_ok(). */
  linkPattern: RegExp | null;
  linkExample: string | null;
  /** Link only: no song files, never on the radio (Udio while downloads are off). */
  linkOnly: boolean;
  plans: ToolPlan[];
  /** Which content credential check reads this tool's files at upload, if any (src/radio/provenance.ts). */
  provenance: "suno_c2pa" | "eleven_watermark" | null;
  /** The tool's own page where anyone can check a file by hand, if it has one. */
  checkPage: string | null;
  /** Plain words on where the song may go, shown on the form and the song page. */
  rightsNote: string;
}

export const TOOLS: ToolInfo[] = [
  {
    id: "suno",
    label: "Suno",
    blurb: "Paste your suno.com song link",
    site: "https://suno.com",
    linkPattern: null,
    linkExample: null,
    linkOnly: false,
    plans: [
      { id: "free", label: "Free", streamOk: false },
      { id: "pro", label: "Pro", streamOk: true },
      { id: "premier", label: "Premier", streamOk: true },
      { id: "platinum", label: "Platinum", streamOk: true },
    ],
    provenance: "suno_c2pa",
    checkPage: "https://suno.com/suno-credentials",
    rightsNote: "Song files for the radio and the app need a paid Suno plan download (Pro, Premier or Platinum).",
  },
  {
    id: "treblo",
    label: "Treblo",
    blurb: "Upload the file you downloaded from treblo.com",
    site: "https://treblo.com",
    linkPattern: /^https:\/\/(www\.)?treblo\.com\//,
    linkExample: "https://treblo.com/song/...",
    linkOnly: false,
    plans: [
      { id: "free", label: "Free", streamOk: true },
      { id: "pro", label: "Pro", streamOk: true },
      { id: "api", label: "API plan", streamOk: true },
    ],
    provenance: null,
    checkPage: null,
    rightsNote: "Treblo's terms say you own your songs, so they can go on the radio once you confirm the file.",
  },
  {
    id: "flow_music",
    label: "Google Flow Music",
    blurb: "Upload the file you downloaded from flowmusic.app",
    site: "https://flowmusic.app",
    linkPattern: /^https:\/\/(www\.)?flowmusic\.app\//,
    linkExample: "https://flowmusic.app/...",
    linkOnly: false,
    plans: [
      { id: "free", label: "Free", streamOk: true },
      { id: "ai_plus", label: "Google AI Plus", streamOk: true },
      { id: "ai_pro", label: "Google AI Pro", streamOk: true },
      { id: "ai_ultra", label: "Google AI Ultra", streamOk: true },
    ],
    provenance: null,
    checkPage: null,
    rightsNote: "Google claims no ownership of Flow Music songs. Google's files carry a hidden SynthID mark.",
  },
  {
    id: "eleven_music",
    label: "Eleven Music",
    blurb: "Upload a song you made with ElevenLabs (Creator plan or higher)",
    site: "https://elevenlabs.io/music",
    linkPattern: /^https:\/\/(www\.)?elevenlabs\.io\//,
    linkExample: "https://elevenlabs.io/...",
    linkOnly: false,
    plans: [
      { id: "free", label: "Free", streamOk: false },
      { id: "starter", label: "Starter", streamOk: false },
      { id: "creator", label: "Creator", streamOk: true },
      { id: "pro", label: "Pro", streamOk: true },
      { id: "scale", label: "Scale", streamOk: true },
      { id: "business", label: "Business", streamOk: true },
      { id: "enterprise", label: "Enterprise", streamOk: true },
    ],
    provenance: "eleven_watermark",
    checkPage: null,
    rightsNote:
      "ElevenLabs' plans leave out radio, so Eleven Music songs stay off ONUS Radio unless you have an Enterprise music license. They can still play on the site and in the app from the Creator plan up.",
  },
  {
    id: "udio",
    label: "Udio",
    blurb: "Link to your song on udio.com",
    site: "https://www.udio.com",
    linkPattern: /^https:\/\/(www\.)?udio\.com\/(songs|share|creators)\//,
    linkExample: "https://www.udio.com/songs/...",
    linkOnly: true,
    plans: [
      { id: "free", label: "Free", streamOk: false },
      { id: "standard", label: "Standard", streamOk: false },
      { id: "pro", label: "Pro", streamOk: false },
    ],
    provenance: null,
    checkPage: null,
    rightsNote: "Udio songs are links on ONUS. They open on udio.com and don't play on ONUS Radio.",
  },
  {
    id: "other",
    label: "Another tool",
    blurb: "Any other tool, or made without AI",
    site: null,
    linkPattern: /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/|$)/,
    linkExample: "https://...",
    linkOnly: false,
    plans: [],
    provenance: null,
    checkPage: null,
    rightsNote: "You confirm the song is yours to share before its file can play on the radio.",
  },
];

export const TOOL_BY_ID: Record<ToolId, ToolInfo> = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<ToolId, ToolInfo>;

export function toolInfo(id: string | null | undefined): ToolInfo {
  return TOOL_BY_ID[(id ?? "suno") as ToolId] ?? TOOL_BY_ID.other;
}

export function planLabel(tool: string | null | undefined, plan: string | null | undefined): string | null {
  if (!plan) return null;
  return toolInfo(tool).plans.find((p) => p.id === plan)?.label ?? plan;
}

/** Mirrors tool_link_ok() in the database. */
export function toolLinkOk(tool: ToolId, url: string | null | undefined): boolean {
  if (!url) return true;
  if (url.length > 400 || /\s/.test(url) || url.includes("..")) return false;
  const p = TOOL_BY_ID[tool]?.linkPattern;
  return !!p && p.test(url);
}

/** Mirrors tool_radio_ok() in the database: may this song's file play on ONUS Radio at all. */
export function toolRadioOk(tool: string | null | undefined, plan: string | null | undefined, elevenEnterprise?: boolean | null): boolean {
  switch (tool ?? "suno") {
    case "suno":
    case "treblo":
    case "flow_music":
    case "other":
      return true;
    case "eleven_music":
      return !!elevenEnterprise || plan === "enterprise";
    default:
      return false;
  }
}

/** The 4-level AI label (from Groover; it lines up with the DDEX AI credits that distributors use). */
export const AI_LEVELS: { id: AiLevel; label: string; short: string; help: string }[] = [
  { id: "ai_generated", label: "Fully AI", short: "AI", help: "The tool made the music and the vocals from your prompt." },
  { id: "ai_core", label: "AI-assisted core", short: "AI core", help: "AI made a main part (vocals, melody or the beat) and you made the rest." },
  { id: "ai_production", label: "AI-assisted production", short: "AI help", help: "You wrote and performed it; AI helped with mixing, stems or sounds." },
  { id: "no_ai", label: "Human-made", short: "Human", help: "No AI made any part of the music." },
];

export function aiLevelInfo(id: string | null | undefined) {
  return AI_LEVELS.find((l) => l.id === id) ?? null;
}

export const PROVENANCE_LABEL: Record<ProvenanceStatus, string> = {
  verified: "Verified by its content credential",
  no_record: "No record found by the tool's check",
  unclear: "The check couldn't tell",
  error: "The check didn't answer",
};
