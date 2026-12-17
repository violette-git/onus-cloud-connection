import type { CSSProperties } from "react";
import type { Accent } from "./types";
import { checkAccent, hslChannels, hslToHex, normalizeHex } from "./contrast";

/**
 * Profile accent colors as HSL channel strings. `base` tints banners and soft fills,
 * `text` is a lighter tone that keeps 4.5:1 or better on the dark card background.
 */
export const ACCENT_TONES: Record<Accent, { label: string; base: string; text: string }> = {
  violet: { label: "Violet", base: "262 83% 62%", text: "262 90% 78%" },
  blue: { label: "Blue", base: "217 91% 60%", text: "213 94% 76%" },
  teal: { label: "Teal", base: "173 80% 40%", text: "170 70% 66%" },
  green: { label: "Green", base: "142 71% 45%", text: "142 65% 70%" },
  amber: { label: "Amber", base: "38 92% 50%", text: "40 95% 70%" },
  rose: { label: "Rose", base: "347 77% 60%", text: "350 90% 80%" },
  mono: { label: "Mono", base: "240 5% 60%", text: "240 6% 82%" },
};

export function accentOf(value: string | null | undefined): Accent {
  return value && value in ACCENT_TONES ? (value as Accent) : "violet";
}

/**
 * CSS variables that `bg-[hsl(var(--acc)/x)]` and `text-[hsl(var(--acc-text))]` classes read.
 * A custom color (profiles.accent_custom) wins over the preset. Its text tone is worked out here
 * every time, so even a very dark custom color never makes text on the profile hard to read.
 */
export function accentStyle(value: string | null | undefined, custom?: string | null): CSSProperties {
  const hex = normalizeHex(custom);
  if (hex) {
    const c = checkAccent(hex);
    return { "--acc": hslChannels(c.base), "--acc-text": hslChannels(c.text) } as CSSProperties;
  }
  const tone = ACCENT_TONES[accentOf(value)];
  return { "--acc": tone.base, "--acc-text": tone.text } as CSSProperties;
}

/** A preset's base color as #rrggbb, to start the custom color picker from the current preset. */
export function presetHex(value: string | null | undefined): string {
  const [h = 0, s = 0, l = 0] = ACCENT_TONES[accentOf(value)].base.replace(/%/g, "").split(/\s+/).map(Number);
  return hslToHex({ h, s, l });
}
