// "How did you find ONUS?": the optional sign-up question.
// The keys must match the check on public.signup_sources.found_via and the list in
// public.handle_new_user() (migration 20261222051000_onus_signup_source_security.sql).

export const FOUND_VIA_OPTIONS = [
  { key: "tiktok", label: "TikTok" },
  { key: "instagram", label: "Instagram" },
  { key: "x", label: "X" },
  { key: "reddit", label: "Reddit" },
  { key: "discord", label: "Discord" },
  { key: "youtube", label: "YouTube" },
  { key: "facebook", label: "Facebook" },
  { key: "suno", label: "Suno" },
  { key: "friend", label: "A friend" },
  { key: "other", label: "Somewhere else" },
] as const;

export type FoundVia = (typeof FOUND_VIA_OPTIONS)[number]["key"];

export const FOUND_VIA_OTHER_MAX = 60;

const KEYS: ReadonlySet<string> = new Set(FOUND_VIA_OPTIONS.map((o) => o.key));

export function isFoundVia(v: unknown): v is FoundVia {
  return typeof v === "string" && KEYS.has(v);
}

/** The label for a stored key ("Unknown" for anything else). */
export function foundViaLabel(key: string | null | undefined): string {
  return FOUND_VIA_OPTIONS.find((o) => o.key === key)?.label ?? "Unknown";
}

/**
 * The sign-up metadata for the answer, or {} when there is none. Extra text is kept only for
 * "Somewhere else", with spaces tidied and cut to 60 characters (the server does the same).
 */
export function foundViaMetadata(choice: string, other: string): { found_via?: FoundVia; found_via_other?: string } {
  if (!isFoundVia(choice)) return {};
  if (choice !== "other") return { found_via: choice };
  const text = other.replace(/\s+/g, " ").trim().slice(0, FOUND_VIA_OTHER_MAX).trim();
  return text ? { found_via: "other", found_via_other: text } : { found_via: "other" };
}
