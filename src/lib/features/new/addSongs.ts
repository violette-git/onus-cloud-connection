/**
 * The "Add songs" box: what happens to each row in the list, worked out from what is known about it and what the
 * person chose. Nothing here is saved or sent, and nothing touches the page, so every case can be tested
 * (addSongs.test.mjs). The page (src/pages/AddSongs.tsx) shows these answers and does the sending.
 *
 * A row is a Suno song when its file or link says so, or when it matches one of the person's Suno songs. Every other
 * row was made with whatever the person says: one answer for them all, or the row's own.
 */
import { matchTitle, type MatchResult } from "../../fileMatch";
import { findSunoLink } from "../../suno";
import { TOOLS, toolInfo, toolLinkOk, type ToolId } from "../../tools";
import { pageTool } from "./songLinks";

/** What a song was made with, as it is asked. "human" is saved as tool "other" with the label Human. */
export type ToolChoice = ToolId | "human";
export const toolIdOf = (c: ToolChoice): ToolId => (c === "human" ? "other" : c);
export const choiceLabel = (c: ToolChoice): string => (c === "human" ? "Made by people" : toolInfo(c).label);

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
  /** Nothing inside the file says Suno, or it is a link to another site: the person can say what it was made with. */
  bare: boolean;
  /** The names the file goes by (fileTitles), for finding it among another tool's songs. */
  titles: string[];
  /** This row's own answer to what it was made with. Null: the same as the rest. */
  tool: ToolChoice | null;
  /** The song's page anywhere but Suno, or "". */
  page: string;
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
  tool: ToolId;
  source_url: string | null;
}

export interface BoxRules {
  songs: Map<string, KnownSong>;
  /** False when every file stays behind (uploads paused): songs go up as links. */
  sendFiles: boolean;
  /** Tools whose files stay behind, because of the plan they were made on. */
  behind: ReadonlySet<ToolId>;
  /** What the rows that don't say it themselves were made with. Null: not answered yet. */
  tool: ToolChoice | null;
  /** The person's Suno names, or null when ONUS can't say yet. */
  names: string[] | null;
  /** Names the person said aren't theirs, or that ONUS couldn't take. */
  notMine: string[];
}

/** Where a row sits in the list. */
export type RowGroup = "needs" | "ready" | "reading" | "moving" | "waits" | "done" | "settled";
export type RowNeed = "tool" | "page" | "title" | "link" | "which" | "file" | "name" | "elsewhere" | "again";

export interface RowPlan {
  group: RowGroup;
  need: RowNeed | null;
  /** The song on ONUS this row belongs to, or null when it makes a new one. */
  songId: string | null;
  /** The file goes up with it. */
  withFile: boolean;
  /** The songs to choose from, when need is "which". */
  among: string[];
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
/** One of the person's Suno songs has this file's id or name. */
const sunoMatch = (r: RowFacts) => r.pick !== "new" && (r.match.kind === "matched" || r.match.kind === "has-file" || r.match.kind === "ambiguous");

/** Can the person say what this row was made with? Suno's own files and links say it themselves. */
export function canChoose(r: RowFacts): boolean {
  if (r.madeSongId || (r.pick && r.pick !== "new")) return false;
  return r.bare && !sunoMatch(r);
}

/** What a row was made with, or null when nobody has said yet. */
export function choiceOf(r: RowFacts, rules: Pick<BoxRules, "songs" | "tool">): ToolChoice | null {
  const picked = r.pick && r.pick !== "new" ? rules.songs.get(r.pick) : undefined;
  if (picked) return picked.tool;
  if (!r.bare) return "suno";
  if (r.kind === "link") {
    if (r.tool) return r.tool;
    const own = pageTool(r.page);
    if (own && own !== "other") return own;
    // A tool that can't hold this link isn't meant for this row.
    return rules.tool && rules.tool !== "suno" && toolLinkOk(toolIdOf(rules.tool), r.page) ? rules.tool : "other";
  }
  if (sunoMatch(r) && !r.madeSongId) return "suno";
  if (r.tool) return r.tool;
  return findSunoLink(r.link) ? "suno" : rules.tool;
}

/** The answers to offer: tools that take files, or for links alone the ones that can hold every link. Never picks one. */
export function toolChoices(rows: Pick<RowFacts, "kind" | "page">[]): { value: ToolChoice; label: string }[] {
  const links = rows.length > 0 && rows.every((r) => r.kind === "link");
  const tools = TOOLS.filter((t) => (links ? t.id === "other" || rows.every((r) => toolLinkOk(t.id, r.page)) : !t.linkOnly));
  return [...tools.map((t) => t.id), "human" as const].map((value) => ({ value, label: choiceLabel(value) }));
}

/** The rows the one question is about: not the ones that already have a link that says the tool. */
export const askedRows = <T extends RowFacts>(rows: T[]): T[] =>
  rows.filter((r) => r.state !== "reading" && canChoose(r) && (r.kind === "file" ? Boolean(r.tool) || !findSunoLink(r.link) : (pageTool(r.page) ?? "other") === "other"));

/** The one answer for the rows in the list: what the person picked, or else what they used last, or nothing. */
export function toolFor(asked: Pick<RowFacts, "kind" | "page">[], picked: ToolChoice | null, last: ToolChoice | null): ToolChoice | null {
  const can = new Set(toolChoices(asked).map((c) => c.value));
  if (picked && can.has(picked)) return picked;
  if (last && can.has(last)) return last;
  return asked.length > 0 && asked.every((r) => r.kind === "link") ? "other" : null;
}

/* ------------------------------------------------------------------ what the last song said */

export interface SongDetails {
  genres: string[];
  style: string;
  credits: string;
}
export interface PastSong {
  made_with: string | null;
  ai_level: string | null;
  genres: string[] | null;
  style?: string | null;
  credits?: string | null;
}

const madeBy = (s: PastSong): ToolChoice => {
  const tool = toolInfo(s.made_with).id;
  return tool === "other" && s.ai_level === "no_ai" ? "human" : tool;
};

/**
 * The tool of the newest song (`songs` is newest first) that isn't from Suno, or Suno for someone who has only that.
 * Made by people is never picked for anyone.
 */
export function lastTool(songs: PastSong[]): ToolChoice | null {
  if (songs.length && songs.every((s) => madeBy(s) === "suno")) return "suno";
  const by = songs.map(madeBy).find((c) => c !== "suno" && !toolInfo(toolIdOf(c)).linkOnly);
  return by && by !== "human" ? by : null;
}

/** Genres, style and credits for a tool's songs: what the person typed, or else what their newest song made the same way has. */
export function detailsFor(songs: PastSong[], choice: ToolChoice, typed: Partial<SongDetails>): { details: SongDetails; filled: boolean } {
  const last = choice === "suno" ? undefined : songs.find((s) => madeBy(s) === choice);
  const old: SongDetails = { genres: last?.genres ?? [], style: last?.style ?? "", credits: last?.credits ?? "" };
  const details = { genres: typed.genres ?? old.genres, style: typed.style ?? old.style, credits: typed.credits ?? old.credits };
  const filled = (!typed.genres && old.genres.length > 0) || (typed.style === undefined && old.style !== "") || (typed.credits === undefined && old.credits !== "");
  return { details, filled };
}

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
  const byPage = new Map<string, KnownSong>();
  const byTool = new Map<ToolId, KnownSong[]>();
  for (const s of rules.songs.values()) {
    if (s.suno_song_id) bySuno.set(s.suno_song_id.toLowerCase(), s);
    if (s.source_url) byPage.set(s.source_url, s);
    const same = byTool.get(s.tool);
    if (same) same.push(s);
    else byTool.set(s.tool, [s]);
  }
  /** Which row has each song: by its id on ONUS, or on Suno when it isn't here yet. */
  const claimed = new Map<string, RowFacts>();

  const plan = (r: RowFacts): RowPlan => {
    const say = (group: RowGroup, text: string, more: Partial<RowPlan> = {}): RowPlan => ({ group, text, need: null, songId: null, withFile: false, among: [], ...more });
    const needs = (need: RowNeed, text: string, more: Partial<RowPlan> = {}) => say("needs", text, { need, ...more });
    const choice = choiceOf(r, rules);
    const tool = choice && toolIdOf(choice);
    const suno = tool === "suno";
    const page = suno ? "" : r.page.trim();
    const sends = rules.sendFiles && r.kind === "file" && !r.noFile && !(tool && rules.behind.has(tool));

    if (r.state === "reading") return say("reading", "Reading the file");
    // The title can be typed while the link is still being looked up.
    if (r.finding) return r.title.trim() ? say("reading", "Finding the song on Suno") : needs("title", "A link doesn't hold the title. Type it here.");

    // Which song is it?
    let id = r.madeSongId ?? (r.pick && r.pick !== "new" ? r.pick : null);
    const linked = suno ? songId(r.link) : null;
    // A file that doesn't name Suno itself is looked for among the songs made with its own tool.
    const other = !suno || (r.bare && r.match.kind === "other-tool" && r.match.songId !== linked);
    const match: MatchResult = !other ? r.match : tool && !suno && r.kind === "file" ? matchTitle(r.titles, byTool.get(tool) ?? []) : { kind: "none" };
    if (!id && r.pick !== "new") {
      if (match.kind === "matched" || match.kind === "has-file" || match.kind === "other-tool") id = match.songId;
    }
    // A link typed in by hand can also be a song that is already here.
    if (!id && linked) id = bySuno.get(linked)?.id ?? null;
    if (!id && page && byPage.get(page)?.tool === tool) id = byPage.get(page)!.id;
    const song = id ? rules.songs.get(id) : undefined;
    const claim = id ?? linked ?? (page || null);
    const twin = claim ? claimed.get(claim) : undefined;
    if (claim && !twin) claimed.set(claim, r);
    if (id && linked && !claimed.has(linked)) claimed.set(linked, r);

    if (r.state === "done") return say("done", "", { songId: id });
    if (r.state === "queued" || r.state === "working") return say("moving", r.state === "queued" ? "Waiting its turn" : "", { songId: id, withFile: sends });
    if (twin) return say("settled", twin.kind === "file" && r.kind === "file" ? `The same song as ${quoted(twin.title)} above. ONUS keeps one file.` : `The same song as ${quoted(twin.title)} above.`);
    if (r.state === "limit") return say("waits", "Its file waits for tomorrow.", { songId: id, withFile: sends });

    if (!choice) return needs("tool", "What did you make it with?");
    if (suno && song && song.tool !== "suno") return needs("elsewhere", "You made this one with another tool. Add its file on its song page.", { songId: song.id });
    if (song?.hasFile && !r.madeSongId) return say("settled", r.kind === "file" ? "Already on ONUS, with its file." : "Already on your page.", { songId: song.id });
    if (song && !sends && !r.madeSongId) return say("settled", "Already on your page.", { songId: song.id });

    if (suno && someoneElse(r, rules) && !r.anyway) return needs("name", `The file says ${r.artist} made it on Suno. That isn't the Suno name on your account.`);
    if (!id && r.pick !== "new" && match.kind === "ambiguous") return needs("which", "Two or more of your songs have this name. Which one is it?", { among: match.songIds });
    if (r.problem && sends) return needs("file", r.problem, { songId: id });
    if (!id) {
      const l = findSunoLink(r.link);
      if (suno && r.linkError) return needs("link", r.linkError);
      if (suno && !r.link.trim()) return needs("link", "Paste its Suno link. This file doesn't hold one.");
      if (suno && (!l || l.kind === "other")) return needs("link", "That isn't a link to a song on Suno. Open the song there, choose Share, then Copy link.");
      if (!suno && r.kind === "link" && !page) return needs("page", "Paste the link to this song.");
      if (!suno && !toolLinkOk(toolIdOf(choice), page)) return needs("page", pageWrong(choice));
      if (!r.title.trim()) return needs("title", r.kind === "link" ? "A link doesn't hold the title. Type it here." : "Type a title.");
    }
    if (r.state === "failed") return needs("again", r.message ?? "This one didn't go through.", { songId: id, withFile: sends });

    if (id) {
      const guess = !r.pick && match.kind === "matched" && match.how === "title-suffix";
      return say("ready", guess ? `Goes with ${quoted(song?.title)} on your page. Check that's right.` : `Goes with ${quoted(song?.title ?? r.title)} on your page.`, { songId: id, withFile: sends });
    }
    return say("ready", sends ? "Ready" : r.kind === "link" ? "Ready, as a link" : "Ready, without its file", { withFile: sends });
  };

  for (const kind of ["file", "link"] as const) for (const r of rows) if (r.kind === kind) out.set(r.key, plan(r));
  return out;
}

/** Why a link can't go with a song made with this tool. */
export function pageWrong(choice: ToolChoice): string {
  const t = toolInfo(toolIdOf(choice));
  return t.id === "other" ? "Use a full link that starts with https://" : `A song made with ${t.label} takes a link like ${t.linkExample}, or none at all.`;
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
