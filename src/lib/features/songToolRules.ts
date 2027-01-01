/**
 * The pure rules for a song's tool fields (no network): what the add-song and edit forms check before
 * they write, mirroring the database rules in 20261221060000_onus_multitool_core.sql
 * (songs_link_by_tool, songs_made_plan_check, songs_model_version_check, songs_ai_level_check).
 * Tested by scripts/song-tools-test.mjs. The database calls live in songTools.ts.
 */
import { AI_LEVELS, TOOL_BY_ID, toolInfo, toolLinkOk, type AiLevel, type ToolId } from "../tools";
import { findSunoLink } from "../suno";
import { SUNO_LINK_WORDS } from "./new/sunoLink";
import { normalizeModel } from "../models";
import { SUNO_SONG_LINK_ERROR } from "./shared";

export interface SongToolFields {
  tool: ToolId;
  /** Suno only: the song link as pasted. */
  sunoUrl?: string;
  /** Every other tool: the song's page on the tool's own site. Optional, except Udio. */
  sourceUrl?: string | null;
  madePlan?: string | null;
  modelVersion?: string | null;
  aiLevel?: AiLevel | null;
  /** The artist's own credits line, in their words ("my lyrics and vocals, Suno instrumental"). */
  credits?: string | null;
  /** Eleven Music only. */
  elevenEnterpriseLicense?: boolean;
}

export type SongToolErrors = Partial<Record<"tool" | "sunoUrl" | "sourceUrl" | "madePlan" | "modelVersion" | "aiLevel" | "credits", string>>;

/** Same rule as songs_credits_check: up to 200 characters, one line. */
export const CREDITS_MAX = 200;
export function cleanCredits(v: string | null | undefined): string | null {
  const t = (v ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return t ? t : null;
}

/** Same pattern as songs_model_version_check. */
export const MODEL_VERSION = /^[A-Za-z0-9 ._+-]{1,40}$/;

/**
 * The canonical Suno link the database reads the song id from, or null for anything else. A short link is null here:
 * the forms look it up first (settleSunoLink in sunoLink.ts).
 */
export function canonicalSunoUrl(value: string | undefined | null): string | null {
  const p = findSunoLink(value ?? "");
  return p?.kind === "song" ? p.url : null;
}

/** requireAiLevel: the song forms (add and edit) need an AI label; the artist picks it, ONUS never guesses. */
export function validateSongTool(v: SongToolFields, opts: { requireAiLevel?: boolean } = {}): SongToolErrors {
  const e: SongToolErrors = {};
  if (!TOOL_BY_ID[v.tool]) {
    e.tool = "Pick the tool you made the song with.";
    return e;
  }
  const info = toolInfo(v.tool);
  if (v.tool === "suno") {
    const raw = (v.sunoUrl ?? "").trim();
    if (!raw) e.sunoUrl = "Paste the link to your song on Suno.";
    else if (!canonicalSunoUrl(raw))
      e.sunoUrl = findSunoLink(raw)?.kind === "short" ? SUNO_LINK_WORDS.unreachable : SUNO_SONG_LINK_ERROR;
  } else {
    const src = (v.sourceUrl ?? "").trim();
    if (!src && info.linkOnly) e.sourceUrl = `Paste the link to your song on ${info.label}. ${info.label} songs are links on ONUS.`;
    else if (src && !toolLinkOk(v.tool, src))
      e.sourceUrl = info.linkExample ? `Use a link like ${info.linkExample}` : "Use a full link that starts with https://";
  }
  const plan = v.madePlan ?? null;
  if (plan && !info.plans.some((p) => p.id === plan)) e.madePlan = "Pick one of the plans in the list.";
  const model = (v.modelVersion ?? "").trim();
  if (model && !MODEL_VERSION.test(model)) e.modelVersion = "Use up to 40 letters, numbers, spaces, dots or dashes, like v5.5.";
  if (v.aiLevel && !AI_LEVELS.some((l) => l.id === v.aiLevel)) e.aiLevel = "Pick one of the four labels.";
  else if (opts.requireAiLevel && !v.aiLevel) e.aiLevel = "Pick the AI label that fits your song. You decide which one.";
  const credits = cleanCredits(v.credits);
  if (credits && credits.length > CREDITS_MAX) e.credits = `Keep the credits to ${CREDITS_MAX} characters or fewer.`;
  return e;
}

/** The song columns for these fields, as the database expects them (call validateSongTool first). */
export function songToolColumns(v: SongToolFields): {
  made_with: ToolId;
  suno_url: string | null;
  source_url: string | null;
  made_plan: string | null;
  model_version: string | null;
  ai_level: AiLevel | null;
  credits?: string | null;
  eleven_enterprise_license: boolean;
} {
  const suno = v.tool === "suno";
  const src = (v.sourceUrl ?? "").trim();
  return {
    made_with: v.tool,
    suno_url: suno ? canonicalSunoUrl(v.sunoUrl) : null,
    source_url: suno || !src ? null : src,
    made_plan: v.madePlan || null,
    model_version: normalizeModel(v.tool, v.modelVersion) ?? ((v.modelVersion ?? "").trim() || null),
    ai_level: v.aiLevel ?? null,
    ...(v.credits !== undefined ? { credits: cleanCredits(v.credits) } : {}),
    eleven_enterprise_license: v.tool === "eleven_music" ? Boolean(v.elevenEnterpriseLicense) : false,
  };
}

/** Plain words for whether this song's file could play on ONUS Radio, for the form's preview line. */
export function radioPreview(v: SongToolFields): { ok: boolean; text: string } {
  const info = toolInfo(v.tool);
  if (info.linkOnly) return { ok: false, text: info.rightsNote };
  if (v.tool === "eleven_music" && !(v.elevenEnterpriseLicense || v.madePlan === "enterprise")) return { ok: false, text: info.rightsNote };
  const plan = info.plans.find((p) => p.id === v.madePlan);
  if (plan && !plan.streamOk) return { ok: false, text: `Songs made on ${info.label}'s ${plan.label} plan can't be shared on a streaming site. ${info.rightsNote}` };
  return { ok: true, text: info.rightsNote };
}

/* ------------------------------------------------------------------ song files, per tool */

/** Plans a song file may be confirmed on (mirrors song_file_confirm): plans whose songs may be streamed. Empty: no plan asked. */
export function filePlanOptions(tool: string | null | undefined): { value: string; label: string }[] {
  const info = toolInfo(tool);
  if (info.linkOnly) return [];
  return info.plans.filter((p) => p.streamOk).map((p) => ({ value: p.id, label: p.label }));
}

/** The plan picker's question for a song file. */
export function filePlanLegend(tool: string | null | undefined, plural = false): string {
  const info = toolInfo(tool);
  const it = plural ? "them" : "it";
  if (info.id === "suno") return `Which paid Suno plan did you download ${it} on?`;
  if (info.id === "eleven_music") return `Which ElevenLabs plan did you make ${it} on? (Creator or higher)`;
  return `Which ${info.label} plan did you make ${it} on?`;
}

/** The error when a song file's plan is missing. */
export function filePlanMissing(tool: string | null | undefined): string {
  const info = toolInfo(tool);
  if (info.id === "suno") return "Pick the paid Suno plan you downloaded this file on.";
  if (info.id === "eleven_music") return "Pick your ElevenLabs plan. Songs need the Creator plan or higher to be shared on a streaming site.";
  return `Pick the ${info.label} plan you made this song on.`;
}

/** The rights box wording for a song file. Suno keeps its paid plan sentence. */
export function fileRightsText(tool: string | null | undefined, plural = false): { label: string; hint: string } {
  const info = toolInfo(tool);
  if (info.id === "suno")
    return plural
      ? {
          label:
            "I made these songs, and I downloaded these files from Suno with a paid plan download (Pro, Premier or Platinum). They aren't trial downloads, recordings, or remixes or extensions of someone else's songs.",
          hint: "Songs made or downloaded on Suno's free plan are for personal use only, so they can't play on ONUS Radio.",
        }
      : {
          label:
            "I made this song, and I downloaded this file from Suno with a paid plan download (Pro, Premier or Platinum). It isn't a trial download, a recording, or a remix or extension of someone else's song.",
          hint: "Songs made or downloaded on Suno's free plan are for personal use only, so they can't play on ONUS Radio.",
        };
  const made = info.id === "other" ? "I made this song" : `I made this song with ${info.label}`;
  return plural
    ? {
        label: `${made.replace("this song", "these songs")}, and these are the files I made or downloaded. They aren't recordings, or remixes or extensions of someone else's songs.`,
        hint: info.rightsNote,
      }
    : {
        label: `${made}, and this is the file I made or downloaded. It isn't a recording, or a remix or extension of someone else's song.`,
        hint: info.rightsNote,
      };
}

/** Where to get the file, for the file box's hint. */
export function fileDownloadHelp(tool: string | null | undefined): string {
  const base = "An mp3 or m4a, up to 20 MB, 30 seconds to 10 minutes long.";
  switch (toolInfo(tool).id) {
    case "suno":
      return `${base} On Suno, open your song's menu, choose Download, then MP3 Audio.`;
    case "treblo":
      return `${base} Use the file you downloaded from Treblo.`;
    case "flow_music":
      return `${base} Use the file you downloaded from Flow Music.`;
    case "eleven_music":
      return `${base} Use the file you downloaded from ElevenLabs.`;
    default:
      return base;
  }
}
