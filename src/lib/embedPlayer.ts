/** The bar that plays songs in another site's player (components/EmbedPlayer.tsx), as the rest of the site sees it. */
import { createContext, useContext } from "react";
import type { EmbedPlay } from "./embedPlay";

export interface EmbedPlayer {
  /** What is in the bar now. */
  embed: EmbedPlay | null;
  play: (embed: EmbedPlay) => void;
  stop: () => void;
}

export const EmbedPlayerContext = createContext<EmbedPlayer | null>(null);

/** Null where there is no bar (a page drawn on its own): players then open in place, as they always did. */
export const useEmbedPlayer = (): EmbedPlayer | null => useContext(EmbedPlayerContext);

/** One song's play button: is it the one in the bar, and what a press does. Null when it can't play there. */
export function useEmbedButton(embed: EmbedPlay | null): { on: boolean; press: () => void } | null {
  const player = useEmbedPlayer();
  if (!player || !embed) return null;
  const on = player.embed?.key === embed.key;
  return { on, press: () => (on ? player.stop() : player.play(embed)) };
}
