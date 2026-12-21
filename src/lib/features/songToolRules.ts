/**
 * The pure rules for a song's tool fields (no network): what the add-song and edit forms check before
 * they write, mirroring the database rules in 20261221060000_onus_multitool_core.sql
 * (songs_link_by_tool, songs_made_plan_check, songs_model_version_check, songs_ai_level_check).
 * Tested by scripts/song-tools-test.mjs. The database calls live in songTools.ts.
 */
import { AI_LEVELS, TOOL_BY_ID, toolInfo, toolLinkOk, type AiLevel, type ToolId } from "../tools";
import { parseSunoUrl } from "../suno";

export interface SongToolFields {
  tool: ToolId;
  /** Suno only: the song link as pasted. */
  sunoUrl?: string;
  /** Every other tool: the song's page on the tool's own site. Optional, except Udio. */
  sourceUrl?: string | null;
  madePlan?: string | null;
  modelVersion?: string | null;
  aiLevel?: AiLevel | null;
  /** Eleven Music only. */
  elevenEnterpriseLicense?: boolean;
}

export type SongToolErrors = Partial<Record<"tool" | "sunoUrl" | "sourceUrl" | "madePlan" | "modelVersion" | "aiLevel", string>>;

/** Same pattern as songs_model_version_check. */
export const MODEL_VERSION = /^[A-Za-z0-9 ._+-]{1,40}$/;

/** The canonical Suno link the database reads the song id from, or null for anything else. */
export function canonicalSunoUrl(value: string | undefined | null): string | null {
  const p = parseSunoUrl(value ?? "");
  return p?.kind === "song" ? `https://suno.com/song/${p.id}` : null;
}

export function validateSongTool(v: SongToolFields): SongToolErrors {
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
      e.sunoUrl =
        parseSunoUrl(raw)?.kind === "short"
          ? "Short links do not include the song id. Open the link, then copy the full song link from the address bar."
          : "Use a song link like https://suno.com/song/... from Share > Copy link.";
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
  eleven_enterprise_license: boolean;
} {
  const suno = v.tool === "suno";
  const src = (v.sourceUrl ?? "").trim();
  return {
    made_with: v.tool,
    suno_url: suno ? canonicalSunoUrl(v.sunoUrl) : null,
    source_url: suno || !src ? null : src,
    made_plan: v.madePlan || null,
    model_version: (v.modelVersion ?? "").trim() || null,
    ai_level: v.aiLevel ?? null,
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
