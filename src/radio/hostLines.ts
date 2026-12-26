/**
 * What the hosts say, as text. Shared by the worker (which looks a line up) and the recorder (which
 * records every line ahead), so both must turn the same line into the same sentences and file names.
 *
 * Vesper (host A) says the station's own line for each break: radio_host_lines, rendered into the
 * schedule by the database. Rook (host B) adds one short line over the first seconds of some songs.
 *
 * Lines are voiced one sentence at a time. An outro names two songs, and every pair of songs would be
 * far too many lines to record; sentence by sentence, each song's lines are recorded once.
 *
 * No imports, so node can load this file directly.
 */

/** Names the voices would trip over, spelled the way they are said. */
const SAY: Array<[RegExp, string]> = [
  [/\bfunkfuture\b/gi, "funk future"],
  [/\bxperimentalist\b/gi, "experimentalist"],
];

/** A line as it is spoken: handles as names, no emoji, links or markup, plain letters. */
export function spokenText(line: string): string {
  let t = String(line ?? "")
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/@([A-Za-z0-9_]+)/g, (_, h: string) => h.replace(/_+/g, " ").trim())
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d"]/g, "")
    .replace(/\u2026/g, "...")
    .replace(/\s*[\u2013\u2014]\s*|\s+-\s+|\s*[([]+\s*/g, ", ")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/&/g, " and ")
    .replace(/[[\]{}()*_`#|\\/~^<>=+]/g, " ")
    // Anything left that is not a letter, a digit or plain punctuation cannot be said.
    .replace(/[^\p{L}\p{N}\s.,!?;:'%$-]/gu, " ")
    .replace(/\b\p{Lu}{4,}\b/gu, (w) => w.charAt(0) + w.slice(1).toLowerCase());
  for (const [re, say] of SAY) t = t.replace(re, say);
  return t
    .replace(/\s+([.,!?;:])/g, "$1")
    // A title can end in its own full stop ("coffin."): it must not cut "coffin., from" or "coffin. by" in two.
    .replace(/[.,!?;:]+([,;:])/g, "$1")
    .replace(/([.,!?;:])\1+/g, "$1")
    .replace(/[.!?]+(?=\s+(?:by|is|and|with|stuck|starts|opens|sent|made|ever|just|brought|from|to|for)\b)/g, "")
    .replace(/^[\s,.;:]+|(?<=[.!?]\s)[,;:]+\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The sentences of a line, each one a recording. Pieces with nothing to say are left out. */
export function sentences(line: string): string[] {
  return spokenText(line)
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim().slice(0, 300))
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
}

/** The file name of a sentence: the first 32 hex characters of its SHA-256. The same in node and in the worker. */
export async function clipHash(sentence: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sentence));
  return [...new Uint8Array(d)]
    .slice(0, 16)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** What a voice says when the owner presses play in the admin panel (and on the audition page). */
export const SAMPLE_LINE = "You're listening to Onus Radio, with the late crowd. No ads, no countdowns, just the next song. Turn it up.";

/* ------------------------------------------------------------------ Rook */

export const TIMES = ["late night", "morning", "afternoon", "evening"] as const;
export function timeOfDay(h: number): (typeof TIMES)[number] {
  return h < 5 || h >= 22 ? "late night" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

const ROOK_ANY = [
  "This one earns its spot.",
  "No notes.",
  "Okay, Vesper. I see you.",
  "I was hoping you'd play this.",
  "Nobody talk for a few minutes.",
  "I'm staying right here for this one.",
  "Good pick. Don't let it go to your head.",
  "Somebody made this. Think about that.",
];
const rookGenre = (g: string, tod: string) => [`A little ${g} for the ${tod}. I approve.`, `Oh, ${g}. Now you've got my attention.`, `You know I can't sit still for ${g}.`];
const rookLyric = (w: string) => [`I heard the word ${w} in this one and I was sold.`, `Anything with ${w} in it gets my vote.`];

const genreWord = (g: string | null | undefined): string | null => {
  const t = spokenText(String(g ?? "")).toLowerCase().replace(/\br and b\b/g, "R and B");
  return t && t.length <= 24 ? t : null;
};

export function hashStr(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

const STOP = new Set(["the", "and", "you", "your", "that", "this", "with", "from", "what", "when", "have", "just", "like", "into", "know", "they", "them", "were", "there", "their", "about", "gonna", "wanna", "yeah", "baby", "never", "every", "cause", "been", "only", "down", "back", "over", "still", "said", "want", "feel", "make", "take", "come", "where", "while", "would", "could", "should", "love", "night", "time"]);
const BAD = /^(fuck|shit|bitch|cunt|nigg|fag|retard|dick|pussy|whore|slut)/;

/** One short concrete word from the lyrics (4 to 9 letters, not filler, not crude), always the same for a song. */
export function lyricImageWord(lyrics: string | null | undefined, seed: number): string | null {
  const text = String(lyrics ?? "").replace(/\[[^\]\n]{0,60}\]/g, " ").toLowerCase().slice(0, 4000);
  const words = text.match(/[a-z]{4,9}/g) ?? [];
  const pool = [...new Set(words.filter((w) => !STOP.has(w) && !BAD.test(w) && !/(ing|ly)$/.test(w)))];
  return pool.length ? (pool[seed % pool.length] ?? null) : null;
}

export interface SongFacts {
  songId: string;
  genres: string[];
  /** Only when the artist said the hosts may use the lyrics (share_lyrics and hosts_may_use_lyrics). */
  lyrics: string | null;
}

/** Rook speaks on about 2 songs in 5, so a listener is not talked at all night. */
export function rookSpeaks(trackId: string, startsMs: number): boolean {
  return hashStr(`${trackId}|${startsMs}`) % 5 < 2;
}

/** Every line Rook could say about a song at a time of day. */
export function rookLines(f: SongFacts, tod: string): string[] {
  const g = f.genres.map(genreWord).find((x) => x !== null) ?? null;
  const w = lyricImageWord(f.lyrics, hashStr(f.songId));
  return [...ROOK_ANY, ...(g ? rookGenre(g, tod) : []), ...(w ? rookLyric(w) : [])];
}

/** The one he says this time. Lines about the song come up more often than the general ones. */
export function rookLine(f: SongFacts, startsMs: number, hour: number): string {
  const all = rookLines(f, timeOfDay(hour));
  const own = all.slice(ROOK_ANY.length);
  const seed = hashStr(`${f.songId}|${startsMs}|rook`);
  const pool = own.length && seed % 3 < 2 ? own : ROOK_ANY;
  return pool[(seed >> 3) % pool.length] as string;
}

/* ------------------------------------------------------------------ everything to record */

export interface LineSource {
  templates: string[];
  stations: string[];
  blocks: string[];
  songs: Array<SongFacts & { title: string; handle: string | null }>;
}

/** The same fill-in as radio_render() in the database. */
export function renderLine(line: string, f: { title?: string | null; handle?: string | null; prevTitle?: string | null; prevHandle?: string | null; station?: string; block?: string }): string {
  return line
    .replaceAll("{station}", f.station ?? "")
    .replaceAll("{block}", f.block ?? "")
    .replaceAll("{prev_title}", f.prevTitle ?? "that last one")
    .replaceAll("{prev_handle}", f.prevHandle ? `@${f.prevHandle}` : "its maker")
    .replaceAll("{title}", f.title ?? "the next song")
    .replaceAll("{handle}", f.handle ? `@${f.handle}` : "its maker");
}

/** Marks a slot whose value this pass does not know: a sentence that still holds it is left for another pass. */
const HOLE = "Zqxhole";
const has = (t: string, k: string) => t.includes(`{${k}}`);

/** Every sentence host A can say with these songs, stations and shows. */
export function vesperSentences(src: LineSource): Set<string> {
  const out = new Set<string>();
  const add = (line: string) => {
    for (const s of sentences(line)) if (!s.toLowerCase().includes(HOLE.toLowerCase())) out.add(s);
  };
  const handles = [...new Set(src.songs.map((s) => s.handle))];
  for (const t of src.templates) {
    const stations = has(t, "station") ? src.stations : [""];
    const blocks = has(t, "block") ? [...src.blocks, ...src.stations] : [""];
    const next = has(t, "title") || has(t, "handle");
    const prev = has(t, "prev_title") || has(t, "prev_handle");
    const hole = { title: HOLE, handle: HOLE, prevTitle: HOLE, prevHandle: HOLE };
    for (const s of next ? src.songs : [null]) {
      for (const station of s ? [HOLE] : stations) for (const block of s ? [HOLE] : blocks) add(renderLine(t, { ...hole, ...(s ? { title: s.title, handle: s.handle } : {}), station, block }));
    }
    // Sentences with a station or show but no song.
    if (next) for (const station of stations) for (const block of blocks) add(renderLine(t, { ...hole, station, block }));
    if (prev) for (const s of src.songs) add(renderLine(t, { ...hole, prevTitle: s.title, prevHandle: s.handle }));
    // "From one maker to another."
    if (prev && has(t, "handle")) for (const a of handles) for (const b of handles) add(renderLine(t, { ...hole, prevHandle: a, handle: b }));
  }
  return out;
}

/** Every sentence host B can say about these songs. */
export function rookSentences(src: LineSource): Set<string> {
  const out = new Set<string>();
  for (const s of src.songs) for (const tod of TIMES) for (const l of rookLines(s, tod)) for (const x of sentences(l)) out.add(x);
  return out;
}
