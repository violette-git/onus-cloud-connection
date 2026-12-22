/**
 * AI model versions: one canonical spelling per tool, so every tag on the site reads the same.
 * songs.model_version stores the bare version ("v5.5"); the tool comes from songs.made_with.
 * The database check is songs_model_version_check: 1 to 40 of A-Z a-z 0-9 space . _ + -.
 */
import { AI_LEVELS, toolInfo, type AiLevel, type ToolId } from "./tools";

/** Versions the picker offers per tool, newest first. Other spellings are still allowed (free text). */
export const MODEL_CHOICES: Partial<Record<ToolId, string[]>> = {
  suno: ["v6.1", "v6", "v6 mini", "v5.5", "v5", "v4.5+", "v4.5", "v4", "v3.5", "v3", "v2"],
  udio: ["v1.5", "v1"],
};

/**
 * Suno's older content credentials name the model by its inside codename. Newer ones give the public
 * name (v4.5+, v5, v5.5, v6, v6-mini). Codenames from public API docs, not from Suno itself:
 * chirp-crow is v5 in several sources; chirp-bluejay v4.5+, chirp-auk v4.5.
 */
const SUNO_CODENAMES: Record<string, string> = {
  "chirp-v2": "v2",
  "chirp-v3": "v3",
  "chirp-v3-0": "v3",
  "chirp-v3-5": "v3.5",
  "chirp-v4": "v4",
  "chirp-auk": "v4.5",
  "chirp-bluejay": "v4.5+",
  "chirp-crow": "v5",
};

const SAFE = /^[A-Za-z0-9 ._+-]{1,40}$/;

/**
 * One spelling for a model version: "V5" and "suno v5" become "v5", "v6-mini" becomes "v6 mini",
 * "chirp-crow" becomes "v5". Returns null for empty or unusable text.
 */
export function normalizeModel(tool: string | null | undefined, raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  let v = raw.trim().replace(/\s+/g, " ");
  if (!v) return null;
  const t = toolInfo(tool);
  const lower = v.toLowerCase();
  if (t.id === "suno" || lower.startsWith("chirp")) {
    const code = lower.replace(/-t\d+$/, "").replace(/-(turbo|lite)$/, "");
    if (SUNO_CODENAMES[code]) return SUNO_CODENAMES[code];
    if (lower.startsWith("chirp-")) return null;
  }
  // drop the tool's own name in front ("Suno v5", "udio-v1.5")
  const prefix = t.label.toLowerCase();
  if (lower.startsWith(prefix + " ") || lower.startsWith(prefix + "-")) v = v.slice(prefix.length + 1).trim();
  // v-numbers: lower-case v, "v6-mini" and "v6 Mini" read "v6 mini"
  const m = v.match(/^[vV]?\s?(\d+(?:\.\d+)?\+?)(?:[\s_-]+(.+))?$/);
  if (m) v = `v${m[1]}${m[2] ? " " + m[2].toLowerCase() : ""}`;
  if (!SAFE.test(v)) return null;
  const known = MODEL_CHOICES[t.id]?.find((c) => c.toLowerCase() === v.toLowerCase());
  return known ?? v;
}

/** The model tag's words, like "Suno v5", or null when the song has no model saved. */
export function modelTag(tool: string | null | undefined, model: string | null | undefined): string | null {
  const v = normalizeModel(tool, model);
  if (!v) return null;
  const t = toolInfo(tool);
  return t.id === "other" ? v : `${t.id === "flow_music" ? "Flow" : t.label} ${v}`;
}

/** The tool's short name, like "Suno", for a song whose model version is not known. Null for "another tool". */
export function toolTag(tool: string | null | undefined): string | null {
  if (!tool) return null;
  const t = toolInfo(tool);
  if (t.id === "other" || t.id !== tool) return null;
  return t.id === "flow_music" ? "Flow" : t.label;
}

/** What the first tag on a card says: the model ("Suno v5") when known, otherwise the tool ("Suno"). */
export function madeTag(tool: string | null | undefined, model: string | null | undefined): { text: string; exact: boolean } | null {
  const m = modelTag(tool, model);
  if (m) return { text: m, exact: true };
  const t = toolTag(tool);
  return t ? { text: t, exact: false } : null;
}

/** Short words for the AI tag on covers and cards, in the words people use. */
export const AI_TAG: Record<AiLevel, string> = {
  ai_generated: "AI",
  ai_core: "AI+Human",
  ai_production: "Human+AI",
  no_ai: "Human",
};

export function aiTag(level: string | null | undefined): { short: string; label: string; help: string } | null {
  const l = AI_LEVELS.find((x) => x.id === level);
  return l ? { short: AI_TAG[l.id], label: l.label, help: l.help } : null;
}

/**
 * Reads the model version from a song file's own content credential, if it carries one
 * (Suno puts it in com.suno.provenance as systemVersion, CBOR text). Reads only the first part
 * of the file in this browser; nothing is sent anywhere. Returns the normalized version or null.
 */
export function modelFromBytes(bytes: Uint8Array, tool: string | null | undefined = "suno"): string | null {
  const label = new TextEncoder().encode("systemVersion");
  for (let i = bytes.indexOf(label[0]!); i >= 0 && i < bytes.length - label.length - 2; i = bytes.indexOf(label[0]!, i + 1)) {
    let hit = true;
    for (let j = 1; j < label.length; j++) if (bytes[i + j] !== label[j]) { hit = false; break; }
    if (!hit) continue;
    let p = i + label.length;
    const h = bytes[p++]!;
    let n = -1;
    if (h >= 0x60 && h <= 0x77) n = h - 0x60;
    else if (h === 0x78) n = bytes[p++]!;
    if (n < 1 || n > 60 || p + n > bytes.length) continue;
    return normalizeModel(tool, new TextDecoder().decode(bytes.subarray(p, p + n)));
  }
  return null;
}

/** modelFromBytes on the start of a picked file (the credential sits near the front of an mp3). */
export async function modelFromFile(file: Blob, tool: string | null | undefined = "suno"): Promise<string | null> {
  try {
    const head = new Uint8Array(await file.slice(0, 2_000_000).arrayBuffer());
    return modelFromBytes(head, tool);
  } catch {
    return null;
  }
}

/** Explore link that lists new songs made with one tool and model, like /explore?tab=new&made_with=suno&model=v5.5 */
export function modelFilterHref(tool: string, model: string): string {
  return `/explore?${new URLSearchParams({ tab: "new", made_with: tool, model }).toString()}`;
}

/** Sort key for model chips: newest model first within a tool, following MODEL_CHOICES, unknown ones last by name. */
export function modelRank(tool: string, model: string): number {
  const list = (MODEL_CHOICES as Record<string, string[] | undefined>)[tool] ?? [];
  const i = list.indexOf(model);
  return i === -1 ? 1000 : i;
}
