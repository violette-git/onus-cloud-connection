/**
 * Mood radio: songs picked by how they sound, not by their genre. The numbers come from the sound itself
 * (src/lib/levels/feel.mjs); the artist's own genres and style words help. No imports, so mood.test.mjs loads this
 * file directly.
 */
export type Feel = [bpm100: number, sure: number, strength: number, brightness: number, startMs: number, firstBeatMs: number, endMs: number, lastBeatMs: number];

export interface Mood {
  key: string;
  label: string;
  note: string;
  /** Where in the whole collection it sits, 0 to 1: how strong and how bright. */
  strength: [number, number];
  bright?: [number, number];
  bpm?: [number, number];
  genres: string[];
  words: string[];
  /** What never fits. */
  not?: string[];
}
export const MOODS: Mood[] = [
  { key: "wake", label: "Wake me up", note: "Bright, and stronger by the minute", strength: [0.4, 0.8], bright: [0.45, 1], genres: ["Pop", "Indie", "House", "Gospel"], words: ["bright", "uplifting", "sunny", "happy", "upbeat"], not: ["Metal", "Ambient"] },
  { key: "focus", label: "Focus", note: "Steady, nothing that shouts", strength: [0.08, 0.5], genres: ["Lo-fi", "Ambient", "Electronic", "Classical", "Jazz"], words: ["instrumental", "minimal", "lo-fi", "chill", "soft"], not: ["Metal", "Punk", "Comedy", "Hardstyle", "Opera", "Musical theatre"] },
  { key: "drive", label: "Drive", note: "For an open road", strength: [0.45, 0.88], bpm: [85, 140], genres: ["Rock", "Electronic", "Hip hop", "Indie", "House"], words: ["driving", "synthwave", "groove", "anthem"], not: ["Ambient"] },
  { key: "workout", label: "Work out", note: "Fast and heavy", strength: [0.7, 1], genres: ["Hardstyle", "Drum and bass", "Metal", "House", "Punk", "Jungle", "Hip hop"], words: ["hard", "heavy", "aggressive", "fast", "energetic"], not: ["Ambient", "Folk"] },
  { key: "party", label: "Party", note: "Something to move to", strength: [0.55, 0.95], bpm: [95, 175], genres: ["House", "Hip hop", "Pop", "K-pop", "Drum and bass", "R&B"], words: ["dance", "club", "party", "funk", "bounce"], not: ["Ambient", "Folk", "Classical"] },
  { key: "winddown", label: "Wind down", note: "Slower, softer", strength: [0, 0.38], genres: ["Ambient", "Lo-fi", "Soul", "R&B", "Folk", "Jazz", "Classical"], words: ["calm", "soft", "slow", "warm", "dreamy", "mellow"], not: ["Metal", "Hardstyle", "Punk"] },
  { key: "latenight", label: "Late night", note: "Dark and close", strength: [0.1, 0.55], bright: [0, 0.5], genres: ["R&B", "Lo-fi", "Soul", "Electronic", "Hip hop"], words: ["dark", "night", "moody", "smoky", "slowed", "deep"], not: ["Comedy", "Children's"] },
  { key: "heartache", label: "Heartache", note: "For when it hurts", strength: [0.05, 0.55], genres: ["Soul", "R&B", "Folk", "Indie", "Gospel"], words: ["sad", "melancholic", "emotional", "ballad", "heartbreak", "longing", "aching"], not: ["Comedy", "Hardstyle", "Children's"] },
  { key: "strange", label: "Surprise me", note: "Songs that go their own way", strength: [0, 1], genres: ["Experimental", "Cinematic", "Opera", "Musical theatre", "Comedy"], words: ["experimental", "glitch", "weird", "avant", "collage", "odd"] },
];

export interface MoodSong {
  id: string;
  owner_id: string;
  genres?: string[] | null;
  style?: string | null;
}
/** Each song's place among all of them, 0 to 1. */
function places(rows: Array<[string, number]>): Map<string, number> {
  const s = [...rows].sort((a, b) => a[1] - b[1]);
  return new Map(s.map(([id], i) => [id, s.length > 1 ? i / (s.length - 1) : 0.5]));
}
const inside = (x: number, [a, b]: [number, number]): number => (x < a ? Math.max(0, 1 - (a - x) * 5) : x > b ? Math.max(0, 1 - (x - b) * 5) : 1);

/** How well every song fits, best first. Songs that don't fit at all are left out. */
export function fitting<T extends MoodSong>(mood: Mood, songs: T[], feels: Record<string, Feel | null>): Array<{ song: T; fit: number }> {
  const known = songs.filter((s) => feels[s.id]);
  const strong = places(known.map((s) => [s.id, feels[s.id]![2]]));
  const light = places(known.map((s) => [s.id, feels[s.id]![3]]));
  const out: Array<{ song: T; fit: number }> = [];
  for (const song of known) {
    const f = feels[song.id]!;
    const genres = song.genres ?? [];
    if (mood.not?.some((g) => genres.includes(g))) continue;
    let fit = inside(strong.get(song.id)!, mood.strength);
    if (mood.bright) fit *= 0.4 + 0.6 * inside(light.get(song.id)!, mood.bright);
    if (mood.bpm && f[1] >= 25) {
      const bpm = f[0] / 100;
      fit *= [bpm, bpm * 2, bpm / 2].some((b) => b >= mood.bpm![0] && b <= mood.bpm![1]) ? 1 : 0.5;
    }
    const style = (song.style ?? "").toLowerCase();
    const help = Math.min(1, genres.filter((g) => mood.genres.includes(g)).length * 0.5 + mood.words.filter((w) => style.includes(w)).length * 0.35);
    fit = fit * 0.6 + help * 0.4;
    // Sound first: a fitting genre alone is not enough, unless the mood is about the genre.
    if (fit >= 0.45 || (mood.key === "strange" && help > 0)) out.push({ song, fit });
  }
  return out.sort((a, b) => b.fit - a.fit);
}

/** A run of songs: the ones that fit best come more often, the order is new every time, and artists take turns. */
export function moodQueue<T extends MoodSong>(mood: Mood, songs: T[], feels: Record<string, Feel | null>, n = 40, random: () => number = Math.random): T[] {
  const drawn = fitting(mood, songs, feels)
    .map(({ song, fit }) => ({ song, key: Math.pow(random(), 1 / (fit * fit + 0.05)) }))
    .sort((a, b) => b.key - a.key)
    .map((x) => x.song);
  const out: T[] = [];
  while (drawn.length && out.length < n) {
    const last = out.slice(-2).map((s) => s.owner_id);
    const i = drawn.findIndex((s) => !last.includes(s.owner_id));
    out.push(...drawn.splice(i < 0 ? 0 : i, 1));
  }
  return out;
}
