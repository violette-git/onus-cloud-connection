/**
 * The "Add songs" box: what happens to each row in the list, worked out from what is known about it and what the
 * person chose. Nothing here is saved or sent, and nothing touches the page, so every case can be tested
 * (addSongs.test.mjs). The page (src/pages/AddSongs.tsx) shows these answers and does the sending.
 */
import type { MatchResult } from "../../fileMatch";
import { findSunoLink } from "../../suno";

/** reading: still being opened. idle: waiting for the person. The rest are steps of the sending. */
export type RowState = "reading" | "idle" | "queued" | "working" | "done" | "failed" | "limit";

export interface RowFacts {
  key: string;
  /** A song file, or a pasted link with no file. */
  kind: "file" | "link";
  state: RowState;
  title: string;
  /** The Suno link as it stands in the box (from the file, pasted or typed). */
  link: string;
  /** Why a short link led nowhere, in words. */
  linkError: string | null;
  /** A short link that is being looked up. */
  finding: boolean;
  /** Why ONUS can't take the file (too big, too short), in words. */
  problem: string | null;
  match: MatchResult;
  /** Chosen by hand: one of the person's songs, or "new". Null leaves it to the match. */
  pick: string | null;
  /** Add the song without its file. */
  noFile: boolean;
  /** The Suno name inside the file. Only next to a Suno song: in any other file it is no name on Suno. */
  artist: string | null;
  /** Add it although the file names somebody else. */
  anyway: boolean;
  /** The song this row already made, when a try got that far. */
  madeSongId: string | null;
  /** What went wrong last time, in words. */
  message: string | null;
}

export interface KnownSong {
  id: string;
  title: string;
  suno_song_id: string | null;
  hasFile: boolean;
  otherTool: boolean;
}

export interface BoxRules {
  songs: Map<string, KnownSong>;
  /** False when files stay behind (uploads paused, or a free Suno plan): songs go up as links. */
  sendFiles: boolean;
  /** The person's Suno names, or null when ONUS can't say yet. */
  names: string[] | null;
  /** Names the person said aren't theirs, or that ONUS couldn't take. */
  notMine: string[];
}

/** Where a row sits in the list. */
export type RowGroup = "needs" | "ready" | "reading" | "moving" | "waits" | "done" | "settled";
export type RowNeed = "title" | "link" | "which" | "file" | "name" | "elsewhere" | "again";

export interface RowPlan {
  group: RowGroup;
  need: RowNeed | null;
  /** The song on ONUS this row belongs to, or null when it makes a new one. */
  songId: string | null;
  /** The file goes up with it. */
  withFile: boolean;
  /** One plain line for the row. */
  text: string;
}

/** For telling whether two Suno names are the same one, the way the database does (suno_name_key and suno_name_loose). */
export const sameName = (s: string): string => {
  const key = s.normalize("NFKC").toLowerCase().replace(/\s+/g, "").replace(/^@+/, "");
  return key.replace(/[._-]+/g, "") || key;
};

const songId = (link: string): string | null => {
  const l = findSunoLink(link);
  return l?.kind === "song" ? l.id : null;
};
const quoted = (t: string | undefined) => `"${t?.trim() || "Untitled song"}"`;

/** Is this file from an account that isn't the person's own? */
function someoneElse(r: RowFacts, rules: BoxRules): boolean {
  if (!r.artist) return false;
  const who = sameName(r.artist);
  if (rules.notMine.some((n) => sameName(n) === who)) return true;
  return Boolean(rules.names?.length) && !rules.names!.some((n) => sameName(n) === who);
}

/** The name to ask about, when the person has none on ONUS yet: the one most of the files carry. */
export function nameToAsk(rows: RowFacts[], rules: Pick<BoxRules, "names" | "notMine">): string | null {
  if (!rules.names || rules.names.length) return null;
  const no = new Set(rules.notMine.map(sameName));
  const count = new Map<string, { name: string; n: number }>();
  for (const r of rows) {
    if (r.kind !== "file" || !r.artist || r.state === "done") continue;
    const k = sameName(r.artist);
    if (!k || no.has(k)) continue;
    const c = count.get(k) ?? { name: r.artist, n: 0 };
    c.n++;
    count.set(k, c);
  }
  let best: { name: string; n: number } | null = null;
  for (const c of count.values()) if (!best || c.n > best.n) best = c;
  return best?.name ?? null;
}

/** What each row does, and what it still needs. Files are looked at before links, so a file beats a pasted link to the same song. */
export function planRows(rows: RowFacts[], rules: BoxRules): Map<string, RowPlan> {
  const out = new Map<string, RowPlan>();
  const bySuno = new Map<string, KnownSong>();
  for (const s of rules.songs.values()) if (s.suno_song_id) bySuno.set(s.suno_song_id.toLowerCase(), s);
  /** Which row has each song: by its id on ONUS, or on Suno when it isn't here yet. */
  const claimed = new Map<string, RowFacts>();

  const plan = (r: RowFacts): RowPlan => {
    const say = (group: RowGroup, text: string, more: Partial<RowPlan> = {}): RowPlan => ({ group, text, need: null, songId: null, withFile: false, ...more });
    const needs = (need: RowNeed, text: string, more: Partial<RowPlan> = {}) => say("needs", text, { need, ...more });
    const sends = rules.sendFiles && r.kind === "file" && !r.noFile;

    if (r.state === "reading") return say("reading", "Reading the file");
    // The title can be typed while the link is still being looked up.
    if (r.finding) return r.title.trim() ? say("reading", "Finding the song on Suno") : needs("title", "A link doesn't hold the title. Type it here.");

    // Which song is it?
    let id = r.madeSongId ?? (r.pick && r.pick !== "new" ? r.pick : null);
    const linked = songId(r.link);
    if (!id && r.pick !== "new") {
      if (r.match.kind === "matched" || r.match.kind === "has-file" || r.match.kind === "other-tool") id = r.match.songId;
    }
    // A link typed in by hand can also be a song that is already here.
    if (!id && linked) id = bySuno.get(linked)?.id ?? null;
    const song = id ? rules.songs.get(id) : undefined;
    const claim = id ?? linked;
    const twin = claim ? claimed.get(claim) : undefined;
    if (claim && !twin) claimed.set(claim, r);
    if (id && linked && !claimed.has(linked)) claimed.set(linked, r);

    if (r.state === "done") return say("done", "", { songId: id });
    if (r.state === "queued" || r.state === "working") return say("moving", r.state === "queued" ? "Waiting its turn" : "", { songId: id, withFile: sends });
    if (twin) return say("settled", twin.kind === "file" && r.kind === "file" ? `The same song as ${quoted(twin.title)} above. ONUS keeps one file.` : `The same song as ${quoted(twin.title)} above.`);
    if (r.state === "limit") return say("waits", "Its file waits for tomorrow.", { songId: id, withFile: sends });

    if (song?.otherTool) return needs("elsewhere", "You made this one with another tool. Add its file on its song page.", { songId: song.id });
    if (song?.hasFile && !r.madeSongId) return say("settled", r.kind === "file" ? "Already on ONUS, with its file." : "Already on your page.", { songId: song.id });
    if (song && !sends && !r.madeSongId) return say("settled", "Already on your page.", { songId: song.id });

    if (someoneElse(r, rules) && !r.anyway) return needs("name", `The file says ${r.artist} made it on Suno. That isn't the Suno name on your account.`);
    if (!id && r.pick !== "new" && r.match.kind === "ambiguous") return needs("which", "Two or more of your songs have this name. Which one is it?");
    if (r.problem && sends) return needs("file", r.problem, { songId: id });
    if (!id) {
      const l = findSunoLink(r.link);
      if (r.linkError) return needs("link", r.linkError);
      if (!r.link.trim()) return needs("link", "Paste its Suno link. This file doesn't hold one.");
      if (!l || l.kind === "other") return needs("link", "That isn't a link to a song on Suno. Open the song there, choose Share, then Copy link.");
      if (!r.title.trim()) return needs("title", r.kind === "link" ? "A link doesn't hold the title. Type it here." : "Type a title.");
    }
    if (r.state === "failed") return needs("again", r.message ?? "This one didn't go through.", { songId: id, withFile: sends });

    if (id) {
      const guess = !r.pick && r.match.kind === "matched" && r.match.how === "title-suffix";
      return say("ready", guess ? `Goes with ${quoted(song?.title)} on your page. Check that's right.` : `Goes with ${quoted(song?.title ?? r.title)} on your page.`, { songId: id, withFile: sends });
    }
    return say("ready", sends ? "Ready" : r.kind === "link" ? "Ready, as a link" : "Ready, without its file", { withFile: sends });
  };

  for (const kind of ["file", "link"] as const) for (const r of rows) if (r.kind === kind) out.set(r.key, plan(r));
  return out;
}

const ORDER: Record<RowGroup, number> = { needs: 0, reading: 1, ready: 1, moving: 1, waits: 2, done: 3, settled: 4 };

/**
 * The list's order: what needs the person first, then the rest as they were added. `held` are rows that needed
 * something a moment ago: they stay up there once they are sorted, so nothing jumps while someone types.
 */
export function orderRows<T extends { key: string }>(rows: T[], plans: Map<string, RowPlan>, held: ReadonlySet<string>): T[] {
  const place = (r: T) => (held.has(r.key) ? 0 : ORDER[plans.get(r.key)?.group ?? "ready"]);
  return rows.map((r, n) => ({ r, n, at: place(r) })).sort((a, b) => a.at - b.at || a.n - b.n).map((x) => x.r);
}

/** The rows that go when the button is pressed. */
export function goingNow(plans: Map<string, RowPlan>): string[] {
  return [...plans].filter(([, p]) => p.group === "ready" || p.group === "waits" || p.need === "again").map(([k]) => k);
}
