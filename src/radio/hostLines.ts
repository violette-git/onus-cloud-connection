/**
 * What the hosts say, as text. Shared by the worker (which looks a line up) and the recorder (which
 * records every line ahead), so both must turn the same line into the same sentences and file names.
 *
 * The channel's host says the schedule's own line for each break: a line from radio_host_lines, often
 * with a remark about the song after it (radio_song_remarks), put together by the database. The second
 * host adds one short line over the first seconds of some songs.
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

/* ------------------------------------------------------------------ the second host */

export const TIMES = ["late night", "morning", "afternoon", "evening"] as const;
export function timeOfDay(h: number): (typeof TIMES)[number] {
  return h < 5 || h >= 22 ? "late night" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

const ANY = [
  "This one earns its spot.",
  "No notes.",
  "Okay, {host}. I see you.",
  "I was hoping you'd play this.",
  "Nobody talk for a few minutes.",
  "I'm staying right here for this one.",
  "Good pick, {host}. Don't let it go to your head.",
  "Somebody made this. Think about that.",
];
const forGenre = (g: string, tod: string) => [`A little ${g} for the ${tod}. I approve.`, `Oh, ${g}. Now you've got my attention.`, `You know I can't sit still for ${g}.`];

const genreWord = (g: string | null | undefined): string | null => {
  const t = spokenText(String(g ?? "")).toLowerCase().replace(/\br and b\b/g, "R and B");
  return t && t.length <= 24 ? t : null;
};

export function hashStr(s: string): number {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export interface SongFacts {
  songId: string;
  genres: string[];
  /** Remarks about this song for the second host, as the database allows them (radio_remarks()). */
  tags: string[];
}

/** The second host speaks on about 2 songs in 5, so a listener is not talked at all night. */
export function secondSpeaks(trackId: string, startsMs: number): boolean {
  return hashStr(`${trackId}|${startsMs}`) % 5 < 2;
}

/** Every line the second host could say about a song, next to a host with this name. */
export function secondLines(f: SongFacts, tod: string, hostName: string): { any: string[]; own: string[] } {
  const g = f.genres.map(genreWord).find((x) => x !== null) ?? null;
  return { any: ANY.map((l) => l.replaceAll("{host}", hostName)), own: f.tags.length ? f.tags : g ? forGenre(g, tod) : [] };
}

/** The one said this time: three times out of four something about the song, when there is anything. */
export function secondLine(f: SongFacts, startsMs: number, hour: number, hostName: string): string {
  const { any, own } = secondLines(f, timeOfDay(hour), hostName);
  const seed = hashStr(`${f.songId}|${startsMs}|second`);
  const pool = own.length && seed % 4 < 3 ? own : any;
  return pool[(seed >> 3) % pool.length] as string;
}

/* ------------------------------------------------------------------ everything to record */

export interface LineSource {
  /** The host's own name, for {host}. */
  host: string;
  templates: string[];
  stations: string[];
  blocks: string[];
  /** Songs this host introduces, with their remarks. */
  songs: Array<{ title: string; handle: string | null; remarks: string[] }>;
  /** Songs that can play just before one of those. */
  before: Array<{ title: string; handle: string | null }>;
}

/** The same fill-in as radio_render() in the database. */
export function renderLine(line: string, f: { title?: string | null; handle?: string | null; prevTitle?: string | null; prevHandle?: string | null; station?: string; block?: string; host?: string }): string {
  return line
    .replaceAll("{host}", f.host ?? "your host")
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

/** Every sentence a host can say with these songs, stations and shows. */
export function hostSentences(src: LineSource): Set<string> {
  const out = new Set<string>();
  const add = (line: string) => {
    for (const s of sentences(line)) if (!s.toLowerCase().includes(HOLE.toLowerCase())) out.add(s);
  };
  const handles = [...new Set(src.songs.map((s) => s.handle))];
  const handlesBefore = [...new Set(src.before.map((s) => s.handle))];
  // {rank} is a place in the countdown, as a word and in a sentence without a song.
  const ranks = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  // {guest} is the artist whose hour it is: any artist with a song here, and always in a sentence of their own.
  for (const t of src.templates.flatMap((x) => (has(x, "rank") ? ranks.map((r) => x.replaceAll("{rank}", r)) : [x])).map((x) => x.replaceAll("{guest}", "{handle}"))) {
    const stations = has(t, "station") ? src.stations : [""];
    const blocks = has(t, "block") ? [...src.blocks, ...src.stations] : [""];
    const next = has(t, "title") || has(t, "handle");
    const prev = has(t, "prev_title") || has(t, "prev_handle");
    const hole = { host: src.host, title: HOLE, handle: HOLE, prevTitle: HOLE, prevHandle: HOLE };
    for (const s of next ? src.songs : [null]) {
      for (const station of s ? [HOLE] : stations) for (const block of s ? [HOLE] : blocks) add(renderLine(t, { ...hole, ...(s ? { title: s.title, handle: s.handle } : {}), station, block }));
    }
    // Sentences with a station or show but no song.
    if (next) for (const station of stations) for (const block of blocks) add(renderLine(t, { ...hole, station, block }));
    if (prev) for (const s of src.before) add(renderLine(t, { ...hole, prevTitle: s.title, prevHandle: s.handle }));
    // "From one maker to another."
    if (prev && has(t, "handle")) for (const a of handlesBefore) for (const b of handles) add(renderLine(t, { ...hole, prevHandle: a, handle: b }));
  }
  for (const s of src.songs) for (const r of s.remarks) add(r);
  return out;
}

/** Every sentence the second host can say about these songs, next to hosts with these names. */
export function secondSentences(songs: SongFacts[], hostNames: string[]): Set<string> {
  const out = new Set<string>();
  const add = (l: string) => {
    for (const x of sentences(l)) out.add(x);
  };
  for (const name of hostNames) for (const l of secondLines({ songId: "", genres: [], tags: [] }, TIMES[0], name).any) add(l);
  for (const s of songs) for (const tod of TIMES) secondLines(s, tod, "").own.forEach(add);
  return out;
}
