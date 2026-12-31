/**
 * The list behind the "Add songs" box (/songs/new): opens files and ZIPs, looks pasted links up, and sends it all.
 * What each row needs is worked out in lib/features/new/addSongs.ts.
 *
 * Sending: each row's song is made first (or the one it matched is used), then its label, lyrics and cover, then its
 * file with the smaller copy for phones and cars. Two rows at a time, one copy at a time, and it stops sending files at
 * the daily allowance. A song that has no room for its file today still goes up; its file waits in the list.
 * Songs from other tools go through the same line, with the tool, link and details the person gave them.
 * Nothing small (a cover, the lyrics) ever fails a song.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { sendSongFileNow, type SendPhase } from "../components/SongFile";
import { fileTitles, matchOne, newSongTitle, sunoIdInName, TITLE_MAX, type MatchSong } from "../lib/fileMatch";
import { friendlyError } from "../lib/errors";
import {
  askedRows,
  choiceOf,
  detailsFor,
  goingNow,
  lastTool,
  nameToAsk,
  planRows,
  toolFor,
  toolIdOf,
  type BoxRules,
  type KnownSong,
  type RowFacts,
  type SongDetails,
  type ToolChoice,
} from "../lib/features/new/addSongs";
import { makeLine, readPaste, readSongPages, type PastedLink, type SongPage } from "../lib/features/new/songLinks";
import { readSongTags } from "../lib/features/new/songTags";
import { isZip, openZip } from "../lib/features/new/songZip";
import { SUNO_LINK_WORDS, hasShortLink } from "../lib/features/new/sunoLink";
import { settleSunoLink, sunoLookup } from "../lib/features/sunoLink";
import { checkRadioFile, measureDuration, radioKeys } from "../lib/features/radio";
import {
  bulkFileKeys,
  fetchSongFileAllowance,
  isAlreadyHasFileError,
  isDailyLimitError,
  isNoDailyLimit,
  songFileKeys,
  type FileHeld,
  type MySongForFiles,
  type ProGroup,
} from "../lib/features/songFile";
import { sendSongCover } from "../lib/features/songCover";
import { SongToolError, canonicalSunoUrl, fillModelFromFile, insertSongForTool, radioPreview, setSongAiLevel } from "../lib/features/songTools";
import { supabase } from "../lib/supabase";
import { toolInfo, type AiLevel, type ToolId } from "../lib/tools";

export interface AddRow extends RowFacts {
  file: File | null;
  /** The file's own name, or the link as it was pasted. */
  name: string;
  seconds: number | null;
  cover: Blob | null;
  coverUrl: string | null;
  lyrics: string | null;
  /** This song's own AI label; null uses the one picked for them all. */
  level: AiLevel | null;
  /** This song's own genres, style and credits, where they differ from the rest (songs from other tools). */
  own: Partial<SongDetails>;
  explicit: boolean;
  onRadio: boolean;
  phase: SendPhase;
  /** How it went, once it is up. */
  result: { withFile: boolean; confirmed: boolean; held: FileHeld | null; note: string | null } | null;
}

export type RowPatch = (key: string, change: Partial<AddRow>) => void;

export interface FileRights {
  standing: boolean;
  plan: string | null;
  pro: ProGroup;
}

export interface SendAnswers {
  level: AiLevel | null;
  /** The lyrics found in the files go up with them. */
  lyrics: boolean;
  /** The rights answers for each tool's files. A tool with none sends no file. */
  rights: Partial<Record<ToolId, FileRights>>;
}

const SONG_FILE = /\.(mp3|m4a|wav|wave)$/i;
const AT_ONCE = 2;
/** Files opened at once when many are dropped (each needs an audio element). */
const OPEN_AT_ONCE = 4;

let count = 0;
const nextKey = () => `r${++count}`;

const lookUp = makeLine(sunoLookup);

/** One car copy at a time: decoding a long wav takes a lot of memory on a phone. */
function makeLock() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T,>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}

/** Keeps the phone's screen on while songs go up. Best effort. */
async function stayAwake(): Promise<() => void> {
  try {
    const lock = await navigator.wakeLock.request("screen");
    return () => void lock.release().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}

async function myLinkedSong(uid: string, sunoId: string | undefined): Promise<string | null> {
  if (!sunoId) return null;
  const { data } = await supabase.from("songs").select("id").eq("owner_id", uid).eq("suno_song_id", sunoId).limit(1);
  return (data?.[0] as { id: string } | undefined)?.id ?? null;
}

const BLANK: Omit<AddRow, "key" | "kind"> = {
  state: "idle", title: "", link: "", bare: false, titles: [], tool: null, page: "", linkError: null, finding: false, problem: null, match: { kind: "none" }, pick: null, noFile: false, artist: null, anyway: false, madeSongId: null, message: null,
  file: null, name: "", seconds: null, cover: null, coverUrl: null, lyrics: null, level: null, own: {}, explicit: false, onRadio: true, phase: { kind: "idle" }, result: null,
};

export function useAddSongs({ uid, songs, sendFiles, behind, names }: { uid: string; songs: MySongForFiles[]; sendFiles: boolean; behind: ReadonlySet<ToolId>; names: string[] | null }) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<AddRow[]>([]);
  /** The list as it is this moment. The page's copy follows on the next draw. */
  const ref = useRef<AddRow[]>([]);
  const [running, setRunning] = useState(false);
  const [opening, setOpening] = useState(false);
  const [slow, setSlow] = useState(false);
  /** Things to say about the last drop or paste. */
  const [notes, setNotes] = useState<string[]>([]);
  const [notMine, setNotMine] = useState<string[]>([]);
  /** What the person says the songs without a Suno link were made with, and what they typed for them all. */
  const [picked, setPicked] = useState<ToolChoice | null>(null);
  const [typed, setTyped] = useState<Partial<SongDetails>>({});
  const lock = useRef(makeLock());
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      for (const r of ref.current) if (r.coverUrl) URL.revokeObjectURL(r.coverUrl);
    };
  }, []);

  const change = useCallback((next: (list: AddRow[]) => AddRow[]) => {
    ref.current = next(ref.current);
    setRows(ref.current);
  }, []);
  const patch = useCallback<RowPatch>((key, c) => change((list) => list.map((r) => (r.key === key ? { ...r, ...c } : r))), [change]);

  const targets = useMemo<MatchSong[]>(
    () => songs.map((s) => ({ id: s.id, title: s.title, suno_song_id: s.suno_song_id, hasFile: Boolean(s.file_status), otherTool: (s.made_with ?? "suno") !== "suno" })),
    [songs],
  );
  const known = useMemo(() => new Map<string, KnownSong>(songs.map((s) => [s.id, { id: s.id, title: s.title, suno_song_id: s.suno_song_id, hasFile: Boolean(s.file_status), tool: toolInfo(s.made_with).id, source_url: s.source_url }])), [songs]);
  const songById = useMemo(() => new Map(songs.map((s) => [s.id, s])), [songs]);
  const targetsRef = useRef(targets);
  targetsRef.current = targets;
  const matchOf = (name: string, title: string | null, sunoId: string | null) => matchOne(name, targetsRef.current, { title, sunoId });
  // The songs on the page changed (a send finished): rows still waiting look for their song again.
  useEffect(() => {
    change((list) => list.map((r) => (r.kind === "file" && r.state === "idle" ? { ...r, match: matchOf(r.name, r.title || null, r.link ? (canonicalSunoUrl(r.link)?.slice(-36) ?? null) : null) } : r)));
  }, [targets, change]);

  // A new list starts with nothing picked.
  const empty = rows.length === 0;
  useEffect(() => {
    if (!empty) return;
    setPicked(null);
    setTyped({});
  }, [empty]);
  const tool = useMemo(() => toolFor(askedRows(rows), picked, lastTool(songs)), [rows, picked, songs]);
  const rules = useMemo<BoxRules>(() => ({ songs: known, sendFiles, behind, tool, names, notMine }), [known, sendFiles, behind, tool, names, notMine]);
  const rulesRef = useRef(rules);
  rulesRef.current = rules;
  const plans = useMemo(() => planRows(rows, rules), [rows, rules]);
  const choices = useMemo(() => new Map(rows.map((r) => [r.key, choiceOf(r, rules)])), [rows, rules]);
  /** Genres, style and credits for all the songs made one way. */
  const detailsOf = useMemo(() => {
    const known = new Map<ToolChoice, ReturnType<typeof detailsFor>>();
    return (c: ToolChoice) => {
      const d = known.get(c) ?? detailsFor(songs, c, typed);
      known.set(c, d);
      return d;
    };
  }, [songs, typed]);
  const asking = useMemo(() => nameToAsk(rows, rules), [rows, rules]);

  /* ---------- putting rows in ---------- */

  /** `said`: the link and name that came along with one file (a share), for a file that holds none itself. */
  const addFiles = useCallback(
    async (picked: File[], said?: { url: string; title: string }) => {
      if (!picked.length) return;
      setNotes([]);
      const say: string[] = [];
      const files: File[] = [];
      let others = 0;
      if (picked.some(isZip)) setOpening(true);
      for (const f of picked) {
        if (isZip(f)) {
          const z = await openZip(f);
          files.push(...z.files);
          if (z.problem) say.push(z.problem + (z.lost.length && z.files.length ? ` ${z.lost.length} ${z.lost.length === 1 ? "song" : "songs"} stayed inside.` : ""));
        } else if (SONG_FILE.test(f.name) || /^audio\/(mpeg|mp3|mp4|x-m4a|m4a|wav|x-wav|wave|vnd\.wave)$/i.test(f.type)) files.push(f);
        else others++;
      }
      setOpening(false);
      if (gone.current) return;
      if (others) say.push(`${others} ${others === 1 ? "file wasn't a song" : "files weren't songs"} and stayed out. ONUS takes mp3, m4a, wav and ZIP files.`);
      // The very same file picked twice is only an accident.
      const have = new Set(ref.current.map((r) => r.file && `${r.file.name}|${r.file.size}`));
      const fresh: AddRow[] = [];
      let again = 0;
      for (const file of files) {
        const id = `${file.name}|${file.size}`;
        if (have.has(id)) {
          again++;
          continue;
        }
        have.add(id);
        fresh.push({ ...BLANK, key: nextKey(), kind: "file", state: "reading", file, name: file.name, title: newSongTitle(file.name) });
      }
      if (again) say.push(`${again} ${again === 1 ? "file was" : "files were"} already in your list.`);
      setNotes(say);
      change((list) => [...list, ...fresh]);
      const left = [...fresh];
      const open = async () => {
        for (let r = left.shift(); r; r = left.shift()) {
          const file = r.file!;
          const [tags, seconds] = await Promise.all([readSongTags(file), measureDuration(file)]);
          if (gone.current) return;
          const sunoId = tags.sunoId ?? sunoIdInName(file.name);
          patch(r.key, {
            state: "idle",
            title: (tags.title ?? (said?.title || newSongTitle(file.name))).slice(0, TITLE_MAX),
            link: sunoId ? `https://suno.com/song/${sunoId}` : (said?.url ?? ""),
            bare: !tags.sunoId && !said?.url,
            titles: fileTitles(file.name, tags.title),
            match: matchOf(file.name, tags.title, tags.sunoId),
            artist: tags.sunoId ? tags.artist : null,
            lyrics: tags.lyrics,
            cover: tags.cover,
            coverUrl: tags.cover ? URL.createObjectURL(tags.cover) : null,
            seconds,
            problem: checkRadioFile(file, seconds),
          });
        }
      };
      await Promise.all(Array.from({ length: Math.min(OPEN_AT_ONCE, fresh.length) }, open));
    },
    [change, patch],
  );

  const addLinks = useCallback(
    (links: PastedLink[], more = 0): number => {
      const have = new Set(ref.current.map((r) => r.link));
      const fresh = links
        .filter((l) => !have.has(l.url))
        .map((l): AddRow => ({ ...BLANK, key: nextKey(), kind: "link", name: l.url.replace("https://", ""), link: l.url, title: l.title, finding: Boolean(l.code), match: l.sunoId ? matchOf("", null, l.sunoId) : { kind: "none" } }));
      const say: string[] = [];
      if (more) say.push(`That was a long list. The first ${links.length} links are in; paste the other ${more} after these.`);
      if (fresh.length < links.length) say.push(`${links.length - fresh.length} ${links.length - fresh.length === 1 ? "link was" : "links were"} already in your list.`);
      setNotes(say);
      change((list) => [...list, ...fresh]);
      const byCode = new Map(fresh.filter((r) => r.finding).map((r) => [r.link.slice(r.link.lastIndexOf("/") + 1), r.key]));
      void lookUp(
        [...byCode.keys()],
        (code, a) => {
          const key = byCode.get(code)!;
          const row = ref.current.find((r) => r.key === key);
          // Typed over in the meantime: the answer is for a link that is gone.
          if (!row?.finding) return;
          patch(key, a.ok ? { finding: false, link: a.url, match: matchOf("", null, a.url.slice(-36)) } : { finding: false, linkError: SUNO_LINK_WORDS[a.problem] });
        },
        { waiting: setSlow, gone: () => gone.current },
      );
      return fresh.length;
    },
    [change, patch],
  );

  /** Links to songs on other sites. One link goes with the one file that has none; the rest are songs without a file. */
  const addPages = useCallback(
    (pages: SongPage[], more = 0) => {
      const have = new Set(ref.current.map((r) => r.page));
      const fresh = pages.filter((p) => !have.has(p.url));
      const say: string[] = [];
      if (more) say.push(`That was a long list. The first ${pages.length} links are in; paste the other ${more} after these.`);
      if (fresh.length < pages.length) say.push(`${pages.length - fresh.length} ${pages.length - fresh.length === 1 ? "link was" : "links were"} already in your list.`);
      const [one] = fresh;
      const alone = ref.current.filter((r) => {
        const p = plansRef.current.get(r.key);
        return r.kind === "file" && r.state === "idle" && r.bare && !r.page && !r.madeSongId && !p?.songId && p?.group !== "settled" && choiceOf(r, rulesRef.current) !== "suno";
      });
      if (pages.length === 1 && one && alone.length === 1 && !toolInfo(one.tool).linkOnly) {
        const row = alone[0]!;
        // The tool's own site says which tool it was, unless the person already did.
        const says = one.tool !== "other" && !row.tool && !pickedRef.current ? one.tool : null;
        const only = askedRows(ref.current).length === 1;
        if (says && only) setPicked(says);
        patch(row.key, { page: one.url, ...(says && !only ? { tool: says } : {}) });
        say.push(`The link went with "${row.title.trim() || row.name}".`);
      } else change((list) => [...list, ...fresh.map((p): AddRow => ({ ...BLANK, key: nextKey(), kind: "link", bare: true, name: p.url.replace("https://", ""), page: p.url, title: p.title }))]);
      setNotes((n) => [...n, ...say]);
    },
    [change, patch],
  );

  /** Takes every song link out of pasted text. Answers how many links were in it. */
  const addText = useCallback(
    (text: string): number => {
      const { links, more } = readPaste(text);
      const other = readSongPages(text);
      if (links.length) addLinks(links, more);
      else if (other.pages.length) setNotes([]);
      if (other.pages.length) addPages(other.pages, other.more);
      return links.length + other.pages.length;
    },
    [addLinks, addPages],
  );

  const remove = useCallback(
    (key: string) =>
      change((list) =>
        list.filter((r) => {
          if (r.key !== key) return true;
          if (r.coverUrl) URL.revokeObjectURL(r.coverUrl);
          return false;
        }),
      ),
    [change],
  );
  /** Clears what is finished, so the box is ready for more. What still waits stays. */
  const clearDone = useCallback(() => {
    setNotes([]);
    change((list) => list.filter((r) => r.state !== "done" && plansRef.current.get(r.key)?.group !== "settled"));
  }, [change]);
  const plansRef = useRef(plans);
  plansRef.current = plans;
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  const detailsRef = useRef(detailsOf);
  detailsRef.current = detailsOf;

  /* ---------- sending ---------- */

  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const send = useCallback(
    async (answers: SendAnswers): Promise<{ sent: string[] }> => {
      setRunning(true);
      setNotes([]);
      const rest = await stayAwake();
      const sent: string[] = [];
      try {
        // Short links typed into a row become full ones first; one that leads nowhere stays behind with the reason.
        let plan = planRows(ref.current, rulesRef.current);
        const short = goingNow(plan).map((k) => ref.current.find((r) => r.key === k)!).filter((r) => hasShortLink(r.link) && choiceOf(r, rulesRef.current) === "suno");
        for (const r of short) {
          const l = await settleSunoLink(r.link);
          patch(r.key, l.error ? { linkError: l.error } : { link: l.url });
        }
        plan = planRows(ref.current, rulesRef.current);
        const queue = goingNow(plan);
        const made = new Map(queue.map((k) => [k, choiceOf(ref.current.find((r) => r.key === k)!, rulesRef.current) ?? "suno"]));
        const files = queue.some((k) => plan.get(k)!.withFile);
        let room = files ? await fetchSongFileAllowance() : 0;
        const noLimit = isNoDailyLimit(room);
        for (const k of queue) patch(k, { state: "queued", message: null, phase: { kind: "idle" } });

        const one = async (key: string) => {
          const row = ref.current.find((r) => r.key === key);
          const p = plan.get(key)!;
          if (!row) return;
          const choice = made.get(key)!;
          const tool = toolIdOf(choice);
          const rights = p.withFile ? answers.rights[tool] : undefined;
          const level = choice === "human" ? "no_ai" : (row.level ?? answers.level);
          const own = { ...detailsRef.current(choice).details, ...row.own };
          // From here on it keeps its own answers, so a file that waits for tomorrow doesn't follow the next batch.
          patch(key, { state: "working", phase: { kind: "reading" }, ...(row.bare ? { tool: choice, own } : {}) });
          let songId = p.songId;
          const old = songId && !row.madeSongId ? songById.get(songId) : undefined;
          try {
            if (!songId) {
              try {
                songId = await insertSongForTool(
                  tool === "suno"
                    ? { ownerId: uid, title: row.title.trim(), genres: [], tool, sunoUrl: row.link, aiLevel: level }
                    : { ownerId: uid, title: row.title.trim(), ...own, tool, sourceUrl: row.page.trim() || null, madePlan: rights?.plan ?? null, aiLevel: level },
                );
              } catch (err) {
                // Added a moment ago in another tab: use that one.
                songId = tool === "suno" && (err as { code?: string })?.code === "23505" ? await myLinkedSong(uid, canonicalSunoUrl(row.link)?.slice(-36)) : null;
                if (!songId) throw err;
              }
              patch(key, { madeSongId: songId });
            }
          } catch (err) {
            patch(key, { state: "failed", tool: row.tool, own: row.own, message: err instanceof SongToolError ? err.message : friendlyError(err, "ONUS could not add this song just now. Try it again.") });
            return;
          }
          const id = songId;
          const said: string[] = [];
          const extras: Promise<unknown>[] = [];
          if (old && !old.ai_level && level) extras.push(setSongAiLevel(id, level).catch(() => said.push("Its AI label didn't save. Pick it on the song page.")));
          if (answers.lyrics && row.lyrics)
            extras.push(
              // Never over lyrics that are already there. Who may read them stays as the song has it.
              Promise.resolve(supabase.from("song_lyrics").upsert({ song_id: id, lyrics: row.lyrics.slice(0, 6000).trim() }, { onConflict: "song_id", ignoreDuplicates: true })).then(({ error }) => {
                if (error) said.push("Its lyrics didn't save. Add them on the song page.");
              }),
            );
          if (row.cover && !old?.cover_url) extras.push(sendSongCover(id, row.cover));
          const finish = async (c: Partial<AddRow>) => {
            await Promise.allSettled(extras);
            sent.push(key);
            patch(key, { ...c, phase: { kind: "idle" } });
          };
          if (!rights || !row.file) {
            if (row.file && tool === "suno") extras.push(fillModelFromFile(id, row.file));
            await finish({ state: "done", result: { withFile: false, confirmed: true, held: null, note: said.join(" ") || null } });
            return;
          }
          if (room <= 0) {
            await finish({ state: "limit", message: said.join(" ") || null });
            return;
          }
          room -= 1;
          // One update for each whole percent, so a big list stays smooth.
          let last = "";
          const onPhase = (phase: SendPhase) => {
            const tick = `${phase.kind}:${"fraction" in phase ? Math.floor(phase.fraction * 100) : ""}`;
            if (tick === last) return;
            last = tick;
            patch(key, { phase });
          };
          // Some tools' songs never play on the radio, whatever the row says.
          const onRadio = row.onRadio && (tool === "suno" || radioPreview({ tool, madePlan: rights.plan }).ok);
          try {
            const r = await sendSongFileNow({ songId: id, file: row.file, seconds: row.seconds, explicit: row.explicit, onRadio, ...rights, onPhase, copyLock: lock.current });
            await finish({ state: "done", onRadio, result: { withFile: true, confirmed: r.confirmed, held: r.held, note: [...said, r.confirmed ? r.note : null].filter(Boolean).join(" ") || null } });
          } catch (err) {
            if (isDailyLimitError(err)) {
              if (!noLimit) room = 0;
              await finish({ state: "limit", message: said.join(" ") || null });
            } else {
              room += 1;
              await Promise.allSettled(extras);
              if (isAlreadyHasFileError(err)) await finish({ state: "done", result: { withFile: false, confirmed: true, held: null, note: friendlyError(err) } });
              else patch(key, { state: "failed", phase: { kind: "idle" }, message: friendlyError(err, "The song is on your page, but its file didn't go up. Try it again.") });
            }
          }
        };
        const line = [...queue];
        const worker = async () => {
          for (let key = line.shift(); key; key = line.shift()) await one(key);
        };
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, line.length) }, worker));
        await Promise.all([
          qc.invalidateQueries({ queryKey: songFileKeys.all }),
          qc.invalidateQueries({ queryKey: bulkFileKeys.songs(uid) }),
          qc.invalidateQueries({ queryKey: radioKeys.all }),
          ...["my-songs", "profile-songs", "explore", "songs-without-ai-label"].map((k) => qc.invalidateQueries({ queryKey: [k] })),
        ]);
        return { sent };
      } finally {
        rest();
        setRunning(false);
      }
    },
    [change, patch, qc, songById, uid],
  );

  return {
    rows, plans, choices, songById, patch, remove, addFiles, addText, addLinks, addPages, clearDone, send, running, opening, slow, notes, asking, notMine, setNotMine,
    tool, setTool: setPicked, detailsOf, setDetails: setTyped,
  };
}
