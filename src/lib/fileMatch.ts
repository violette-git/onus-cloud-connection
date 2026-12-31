/**
 * Matches audio files to a creator's ONUS songs for the "Add songs" box (/songs/new).
 *
 * Order of checks for each file:
 *  1. The Suno song id (a UUID) written inside the file, or else one in the file name, that equals one
 *     of the songs' Suno ids (or ONUS ids).
 *  2. The title inside the file, then the file name minus its extension, equal to one song's title after
 *     normalizing (case, accents, punctuation, emoji and spaces are ignored). A browser copy counter such
 *     as " (1)" at the end is also tried. When the file names its own Suno id, a song with another Suno
 *     id is never taken for it: Suno makes two takes with one name.
 *  3. The same, with one trailing bracket group such as "(Remastered)" left off the title and the
 *     file name, but only when exactly one song fits.
 *
 * A file that fits two or more songs, or none, is never guessed. A file whose song already has a
 * file is reported as such, so nothing is overwritten. When two files fit the same song, only the
 * first keeps it. A song made with another tool is never a target of matchOne. Once the person has said
 * which tool a file was made with, matchTitle looks for it among the songs made with that tool.
 *
 * No imports on purpose: scripts/file-match-test.mjs runs this file directly.
 */

export interface MatchSong {
  id: string;
  title: string;
  suno_song_id?: string | null;
  /** True when the song already has an audio file (it is never offered as a target). */
  hasFile?: boolean;
  /** True when the song was made with a tool other than Suno. */
  otherTool?: boolean;
}

/** What the file says about itself (songTags.ts). */
export interface FileSays {
  title?: string | null;
  sunoId?: string | null;
}

export type MatchHow = "suno-id" | "title" | "title-suffix";

export type MatchResult =
  | { kind: "matched"; songId: string; how: MatchHow }
  | { kind: "has-file"; songId: string }
  | { kind: "ambiguous"; songIds: string[] }
  | { kind: "taken"; songId: string }
  | { kind: "other-tool"; songId: string }
  | { kind: "none" };

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const AUDIO_EXT = /\.(mp3|m4a|wav|wave|mp4|aac)$/i;
const COUNTER = /\s*[([]\s*\d{1,3}\s*[)\]]\s*$/;
const TRAILING_GROUP = /\s*[([][^()[\]]*[)\]]\s*$/;

/** The file name without folders or its audio extension. */
export function baseName(fileName: string): string {
  const name = fileName.split(/[\\/]/).pop() ?? fileName;
  return name.replace(AUDIO_EXT, "");
}

/** Keys already worked out: a big drop compares every file with every song. */
const keys = new Map<string, string>();

/**
 * The comparison key: lower case, accents off, apostrophes dropped, every other mark, emoji and
 * space removed. "Don't Fake It!" and "dont_fake_it" both give "dontfakeit".
 */
export function normalizeTitle(s: string): string {
  const known = keys.get(s);
  if (known !== undefined) return known;
  if (keys.size > 4000) keys.clear();
  const key = s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bc`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
  keys.set(s, key);
  return key;
}

/** The title with one trailing bracket group left off, or null when there is none. */
export function withoutSuffix(s: string): string | null {
  const t = s.trim();
  if (!TRAILING_GROUP.test(t)) return null;
  const rest = t.replace(TRAILING_GROUP, "");
  return rest.trim() ? rest : null;
}

function uuidsIn(s: string): string[] {
  return (s.match(UUID_RE) ?? []).map((u) => u.toLowerCase());
}

/** The names a file goes by: the title inside it, its own name, and that without a browser copy counter. */
export function fileTitles(fileName: string, inside?: string | null): string[] {
  const base = baseName(fileName);
  // the name with any id taken out, for files named like "soon. 1a2b...-....mp3"
  const named = uuidsIn(base).length ? base.replace(UUID_RE, " ").replace(/[\s_-]+$/, "").replace(/^[\s_-]+/, "") : base;
  const tries = inside ? [inside, named] : [named];
  if (COUNTER.test(named)) tries.push(named.replace(COUNTER, ""));
  return tries;
}

/** Songs whose key equals the wanted key (empty keys never match: an emoji-only title has none). */
function byKey(songs: MatchSong[], key: string, keyOf: (song: MatchSong) => string | null): MatchSong[] {
  if (!key) return [];
  return songs.filter((song) => keyOf(song) === key);
}

/** One song fits, several do, or only songs from other tools do. */
function verdict(hits: MatchSong[], how: MatchHow): MatchResult | null {
  if (!hits.length) return null;
  const here = hits.filter((s) => !s.otherTool);
  if (here.length > 1) return { kind: "ambiguous", songIds: here.map((s) => s.id) };
  const s = here[0];
  if (!s) return { kind: "other-tool", songId: hits[0]!.id };
  return s.hasFile ? { kind: "has-file", songId: s.id } : { kind: "matched", songId: s.id, how };
}

/** Matches one file, by its name and what it says about itself, ignoring other files. */
export function matchOne(fileName: string, songs: MatchSong[], says: FileSays = {}): MatchResult {
  const base = baseName(fileName);

  // 1. Suno id (or ONUS id), from inside the file or in its name
  const nameIds = uuidsIn(base);
  const own = says.sunoId?.toLowerCase();
  const ids = own ? [own] : nameIds;
  if (ids.length) {
    const r = verdict(
      songs.filter((s) => ids.includes((s.suno_song_id ?? "").toLowerCase()) || ids.includes(s.id.toLowerCase())),
      "suno-id",
    );
    if (r) return r;
  }
  if (own) songs = songs.filter((s) => !s.suno_song_id && !s.otherTool);

  const tries = fileTitles(fileName, says.title);

  // 2. exact title
  for (const t of tries) {
    const r = verdict(byKey(songs, normalizeTitle(t), (s) => normalizeTitle(s.title)), "title");
    if (r) return r;
  }

  // 3. title with a trailing "(Remastered)" style group left off, on either side, only when one song fits
  for (const t of tries) {
    const fileKeys = new Set([normalizeTitle(t), normalizeTitle(withoutSuffix(t) ?? "")].filter(Boolean));
    const hits = songs.filter((s) => {
      const full = normalizeTitle(s.title);
      const short = normalizeTitle(withoutSuffix(s.title) ?? "");
      // the file without its group equals the full title, or the file equals the title without its group
      return (short && fileKeys.has(short)) || (full && withoutSuffix(t) !== null && normalizeTitle(withoutSuffix(t)!) === full);
    });
    const r = verdict(hits, "title-suffix");
    if (r) return r;
  }

  return { kind: "none" };
}

/**
 * Matches a file by its names (fileTitles) among the songs made with the tool the person picked for it. Whole titles
 * only: the one song without a file gets it, two or more are asked about, and one that has its file already says so.
 */
export function matchTitle(titles: string[], songs: MatchSong[]): MatchResult {
  for (const t of titles) {
    const hits = byKey(songs, normalizeTitle(t), (s) => normalizeTitle(s.title));
    if (!hits.length) continue;
    const open = hits.filter((s) => !s.hasFile);
    if (open.length > 1) return { kind: "ambiguous", songIds: open.map((s) => s.id) };
    return open[0] ? { kind: "matched", songId: open[0].id, how: "title" } : { kind: "has-file", songId: hits[0]!.id };
  }
  return { kind: "none" };
}

/** Matches many files at once: when two files fit the same song, the first keeps it and the rest are "taken". */
export function matchFiles(fileNames: string[], songs: MatchSong[], alreadyClaimed: Iterable<string> = []): MatchResult[] {
  const claimed = new Set(alreadyClaimed);
  return fileNames.map((name) => {
    const r = matchOne(name, songs);
    if (r.kind !== "matched") return r;
    if (claimed.has(r.songId)) return { kind: "taken", songId: r.songId };
    claimed.add(r.songId);
    return r;
  });
}

/* ------------------------------------------------------------------ files that become new songs */

/** Most characters a song title may have (songs_title_check). */
export const TITLE_MAX = 120;

/**
 * A title for a new song made from a file that matched none of the person's songs: the file name
 * without its extension, any Suno id, a browser copy counter such as " (1)", and underscores. May be
 * empty (a file named only by its id); the person types the title then.
 */
export function newSongTitle(fileName: string): string {
  let t = baseName(fileName).replace(UUID_RE, " ");
  t = t.replace(/_+/g, " ").replace(/\s+/g, " ").trim();
  t = t.replace(/^[\s.-]+|[\s-]+$/g, "");
  if (COUNTER.test(t)) t = t.replace(COUNTER, "").trim();
  return t.slice(0, TITLE_MAX).trim();
}

/** The first Suno song id (a UUID) in the file name, lower case, or null. */
export function sunoIdInName(fileName: string): string | null {
  const ids = uuidsIn(baseName(fileName));
  return ids[0] ?? null;
}
