/**
 * The status words on the home page's live radio card (HeroPlayer.tsx). Pure, with no runtime imports,
 * so the node test (heroStatus.test.mjs) can load it directly.
 */
export interface HeroStatusInput {
  /** The live stream is playing (the Tape Deck). */
  useStream: boolean;
  /** The shared clock has answered at least once. */
  clockAnswered: boolean;
  /** The shared clock says the channel is on the air with something on now. */
  clockOnAir: boolean;
  /** A host break is on, before the next song. */
  hostBreak: boolean;
}

export type HeroStatus = "On air 24/7" | "On air now" | "Coming up" | "Off air";

/** Before any answer the card says "On air 24/7", so it never shows a spinner or a wrong Off air. */
export function heroStatus(s: HeroStatusInput): HeroStatus {
  if (s.useStream) return "On air now";
  if (!s.clockAnswered) return "On air 24/7";
  if (!s.clockOnAir) return "Off air";
  return s.hostBreak ? "Coming up" : "On air now";
}

/** Off air only once the shared clock has said so, and never while the stream plays. */
export function heroOffAir(s: HeroStatusInput): boolean {
  return heroStatus(s) === "Off air";
}
