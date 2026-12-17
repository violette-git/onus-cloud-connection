/** Plain words for Family Tree, Prompt Recipes and Prompt Relay (ideas 1, 2 and 8). */
import type { RelayPieceKind, RelayStatus, SongLinkKind } from "../types";

export const SONG_LINK_KINDS: SongLinkKind[] = ["remix", "cover", "prompt_fork", "inspired_by", "answered_request", "from_collab"];

/** Short label: what the newer song is, compared with its parent. */
export const LINK_KIND_LABEL: Record<SongLinkKind, string> = {
  remix: "Remix of",
  cover: "Cover of",
  prompt_fork: "Prompt reused from",
  inspired_by: "Inspired by",
  answered_request: "Made for a request, from",
  from_collab: "Made in a collab, from",
};

/** Middle of a sentence: "<newer> {verb} <older>." */
export const LINK_KIND_VERB: Record<SongLinkKind, string> = {
  remix: "is a remix of",
  cover: "is a cover of",
  prompt_fork: "reuses the prompt of",
  inspired_by: "was inspired by",
  answered_request: "was made for a request and builds on",
  from_collab: "came out of a collab and builds on",
};

/** For the form: what each choice means. */
export const LINK_KIND_HINT: Record<SongLinkKind, string> = {
  remix: "You took the song and changed it, for example with Suno's Remix or Extend.",
  cover: "Same words and tune, sung or played your way.",
  prompt_fork: "You started from the same style prompt and changed it.",
  inspired_by: "It gave you the idea, but you made something new.",
  answered_request: "You made your song for a song request, starting from this song.",
  from_collab: "Your song came out of a collab that this song was part of.",
};

/** "Parents", "Grandparents", "3 steps up" and the same going down. */
export function generationName(generation: number): string {
  const n = Math.abs(generation);
  if (generation < 0) {
    if (n === 1) return "Parents";
    if (n === 2) return "Grandparents";
    return `${n} steps up`;
  }
  if (n === 1) return "Children";
  if (n === 2) return "Grandchildren";
  return `${n} steps down`;
}

export const RELAY_KINDS: RelayPieceKind[] = ["style_tag", "lyric_line", "section_tag"];

export const RELAY_KIND_LABEL: Record<RelayPieceKind, string> = {
  style_tag: "Style tag",
  lyric_line: "Lyric line",
  section_tag: "Section tag",
};

export const RELAY_KIND_HINT: Record<RelayPieceKind, string> = {
  style_tag: "A few words for the sound, like dusty soul or bright brass.",
  lyric_line: "One line of words to sing.",
  section_tag: "A part of the song in square brackets, like [Chorus] or [Quiet bridge].",
};

export const RELAY_KIND_PLACEHOLDER: Record<RelayPieceKind, string> = {
  style_tag: "warm tape soul, hand claps",
  lyric_line: "The porch light stayed on for you",
  section_tag: "[Bridge: whispered]",
};

export const RELAY_STATUS_LABEL: Record<RelayStatus, string> = {
  gathering: "Adding pieces",
  finished: "Making the song",
  revealed: "Revealed",
};

/** "6 pieces: 2 style tags, 3 lyric lines, 1 section tag". */
export function describePieceKinds(kinds: RelayPieceKind[]): string {
  const parts = RELAY_KINDS.map((k) => {
    const n = kinds.filter((x) => x === k).length;
    if (!n) return null;
    const word = RELAY_KIND_LABEL[k].toLowerCase();
    return `${n} ${n === 1 ? word : `${word}s`}`;
  }).filter(Boolean);
  return `${kinds.length} pieces: ${parts.join(", ")}`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
