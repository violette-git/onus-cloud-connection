/**
 * Where a song on the radio's shared clock is, for comments that point at a second of it. RadioPlayerProvider answers;
 * the function stays the same one, so asking never redraws anything twice a second.
 */
import { createContext, useContext } from "react";

export interface RadioPlace {
  /** Seconds into the song: what this device really plays, or the station's clock while it plays nothing. */
  at: number;
  /** Seconds. */
  length: number;
  /** The song sounds on this device right now. */
  heard: boolean;
}
/** Null when that song is not on, while a host talks, and on the live stream, where nobody can tell the second. */
export type AskRadioPlace = (songId: string | null | undefined) => RadioPlace | null;

export const RadioPlaceContext = createContext<AskRadioPlace>(() => null);
export const useRadioPlace = (): AskRadioPlace => useContext(RadioPlaceContext);
