/**
 * "Add song files": the signed-in creator adds audio files to many of their ONUS songs at once.
 *
 * Each picked or dropped file is matched to a song (src/lib/fileMatch.ts: Suno id in the name, then
 * the title), and any match can be changed with the dropdown. Songs that already have a file are
 * never offered, and the server refuses a second file anyway. Uploads use the same steps as the song
 * page (smaller car copy on this device, then POST /radio/song-file), two at a time with one copy
 * being made at a time, and stop cleanly at the daily allowance (20 in any 24 hours; none for ONUS admins).
 *
 * A file that matches none of the person's songs can become a new Suno song (title from the file
 * name, Suno link typed or read from a Suno id in the name); the song is made the way /songs/new makes
 * it (insertSongForTool) and the file is attached with radio on.
 *
 * With the person's standing rights declaration on (Settings, "Rights for all songs I add"), the
 * per-batch boxes are hidden and each file is confirmed from that declaration by the database
 * (song_file_confirm_standing), which checks it is on; the client's word is not enough.
 *
 * Built for big drops (150+ files): rows are memoized and shown a page at a time, progress updates are
 * throttled, files are measured a few at a time, and the car copies are still made one at a time.
 */
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, AudioLines, Check, Clock, FileAudio, FolderOpen, Plus, RotateCcw, Upload, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { checkRadioFile, clockText, fetchRadioStatus, measureDuration, radioKeys } from "../lib/features/radio";
import {
  SONG_FILE_DAILY,
  bulkFileKeys,
  isNoDailyLimit,
  planLabel,
  proLabel,
  fetchSongFileAllowance,
  isAlreadyHasFileError,
  isDailyLimitError,
  listMySongsForFiles,
  songFileKeys,
  type MySongForFiles,
} from "../lib/features/songFile";
import { TITLE_MAX, matchFiles, newSongTitle, sunoIdInName, type MatchResult } from "../lib/fileMatch";
import { SongToolError, canonicalSunoUrl, insertSongForTool } from "../lib/features/songTools";
import { SUNO_SONG_LINK_ERROR } from "../lib/features/shared";
import { hasShortLink } from "../lib/features/new/sunoLink";
import { settleSunoLink } from "../lib/features/sunoLink";
import { useSunoLink } from "../hooks/useSunoLink";
import { SunoLinkLine } from "../components/SunoLinkField";
import { formatDate } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useFlag } from "../lib/flags";
import { fetchIsRadioAdmin } from "../lib/features/radioStream";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { Toggle } from "../components/Field";
import { STANDING_RIGHTS_ANCHOR, useStandingRights } from "../components/StandingRights";
import { ErrorState, PageLoading, SkeletonCards } from "../components/States";
import { PRO_MISSING, PlanPicker, RightsCheck, StreamPermission, sendSongFileNow, type SendPhase } from "../components/SongFile";
import type { ProGroup, SunoPlan } from "../lib/features/songFile";
import { useToast } from "../components/Toast";
import { Badge, Button, cx } from "../components/ui";
import { MadeTags } from "../components/MadeTags";
import { AiLevelPicker } from "../components/SongToolFields";
import type { AiLevel } from "../lib/tools";

const ACCEPT = ".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/wave";
const AT_ONCE = 2;
/** Files measured at once when a big batch is dropped (each needs an audio element). */
const MEASURE_AT_ONCE = 4;
/** Rows shown before "Show more". */
const PAGE = 40;

type ItemState = "checking" | "ready" | "queued" | "working" | "done" | "failed" | "limit" | "skipped";

interface Item {
  key: string;
  file: File;
  seconds: number | null;
  problem: string | null;
  match: MatchResult;
  songId: string;
  explicit: boolean;
  onRadio: boolean;
  state: ItemState;
  phase: SendPhase;
  message: string | null;
  /** Make a new song for this file (it matched none of the person's songs). */
  newSong: boolean;
  /** The new song's title (from the file name, editable). */
  newTitle: string;
  /** The new song's Suno link (a Suno song needs one). */
  sunoUrl: string;
  /** Set once the new song exists, so a retry attaches the file to it instead of making another. */
  createdSongId: string | null;
}

type Patch = (key: string, change: Partial<Item>) => void;

/** Can this new-song row be sent? Null when yes, or what is missing. */
function newSongProblem(i: Pick<Item, "newTitle" | "sunoUrl">): string | null {
  if (!i.newTitle.trim()) return "Type a title for the new song.";
  if (!i.sunoUrl.trim()) return "Paste the song's Suno link to add it as a new song.";
  // A short link is looked up in its box, and once more before anything is sent.
  if (!canonicalSunoUrl(i.sunoUrl) && !hasShortLink(i.sunoUrl)) return SUNO_SONG_LINK_ERROR;
  return null;
}

/** True for a row that will make a new song when sent (it has no song yet). */
function makesNewSong(i: Item): boolean {
  return i.newSong && !i.songId;
}

let keySeq = 0;

/** One car copy at a time: decoding a long wav takes a lot of memory on a phone. */
function makeLock() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T,>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work, work);
    tail = run.catch(() => undefined);
    return run;
  };
}

function songName(s: { title: string } | undefined): string {
  const t = s?.title.trim();
  return t ? t : "Untitled song";
}

function matchHint(item: Item, songs: Map<string, MySongForFiles>): { text: string; tone: "ok" | "check" | "warn" } {
  const m = item.match;
  const chosen = item.songId;
  const auto = m.kind === "matched" ? m.songId : "";
  if (chosen && chosen === item.createdSongId) return { text: "New song made from this file.", tone: "ok" };
  if (chosen && chosen !== auto) return { text: "You chose this song.", tone: "ok" };
  if (!chosen && item.newSong && m.kind === "none") return { text: "No song matched, so this file becomes a new song.", tone: "ok" };
  switch (m.kind) {
    case "matched":
      if (m.how === "suno-id") return { text: "Matched by the Suno song id in the file name.", tone: "ok" };
      if (m.how === "title") return { text: "Matched by the song title.", tone: "ok" };
      return { text: "Matched by title, leaving off the part in brackets. Check it is the right song.", tone: "check" };
    case "ambiguous":
      return { text: "More than one of your songs has this name. Choose the right one.", tone: "warn" };
    case "taken":
      return { text: `Another file in this list already matches "${songName(songs.get(m.songId))}". Choose a song for this one, or leave it out.`, tone: "warn" };
    case "has-file":
      return { text: `"${songName(songs.get(m.songId))}" already has a file, so this one is not added there. Choose another song, or leave it out.`, tone: "warn" };
    default:
      return { text: "No song matched this file name. Choose the song, add it as a new song, or leave it out.", tone: "warn" };
  }
}

function phaseText(p: SendPhase): string {
  if (p.kind === "reading") return "Reading the song";
  if (p.kind === "copying") return `Making the car copy: ${Math.round(p.fraction * 100)}%`;
  if (p.kind === "sending") return `Sending: ${Math.round(p.fraction * 100)}%`;
  return "Starting";
}

function phaseValue(p: SendPhase): number | undefined {
  if (p.kind === "copying") return Math.round(p.fraction * 50);
  if (p.kind === "sending") return 50 + Math.round(p.fraction * 50);
  return undefined;
}

function StateBadge({ item }: { item: Item | undefined }) {
  if (!item) return <Badge>No file yet</Badge>;
  switch (item.state) {
    case "checking":
      return <Badge>Checking the file</Badge>;
    case "ready":
      return <Badge tone="accent">File ready</Badge>;
    case "queued":
      return (
        <Badge>
          <Clock className="h-3 w-3" aria-hidden /> Waiting its turn
        </Badge>
      );
    case "working":
      return <Badge tone="accent">{phaseText(item.phase)}</Badge>;
    case "done":
      return (
        <Badge tone="success">
          <Check className="h-3 w-3" aria-hidden /> Added
        </Badge>
      );
    case "failed":
      return <Badge tone="danger">Not added</Badge>;
    case "limit":
      return <Badge tone="warn">Waits for tomorrow</Badge>;
    default:
      return <Badge>Left out</Badge>;
  }
}

/* ------------------------------------------------------------------ the page */

/**
 * The owner's "Song file uploads" switch (feature_flags.song_files, /admin/flags): off pauses this page
 * for everyone except owners (radio_is_admin).
 */
export default function SongFilesPage() {
  const { user, profile } = useAuth();
  const filesOn = useFlag("song_files");
  const ownerQ = useQuery({ queryKey: ["radio-admin", user?.id], enabled: Boolean(user) && !filesOn, queryFn: fetchIsRadioAdmin });
  if (filesOn || ownerQ.data === true) return <SongFilesBody />;
  if (ownerQ.isLoading) return <PageLoading />;
  const trail = profile?.handle ? [{ to: `/u/${profile.handle}?tab=songs`, label: "Your songs" }] : [];
  return (
    <div className="flex flex-col gap-8">
      <Breadcrumbs trail={trail} current="Add song files" />
      <PageHeader eyebrow="ONUS app" title="Add song files" description="Adding song files is paused for now." />
      <p className="text-sm text-fg-muted">Your songs and the files you already added are fine. Check back soon.</p>
    </div>
  );
}

function SongFilesBody() {
  const { user, profile } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const toast = useToast();
  const songsQ = useQuery({ queryKey: bulkFileKeys.songs(uid), queryFn: () => listMySongsForFiles(uid), enabled: Boolean(uid) });
  const allowQ = useQuery({ queryKey: bulkFileKeys.allowance(uid), queryFn: fetchSongFileAllowance, enabled: Boolean(uid), staleTime: 15_000 });
  const statusQ = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000 });
  const standingQ = useStandingRights(uid);
  const standing = standingQ.data ?? null;
  const standingRef = useRef(standing);
  standingRef.current = standing;

  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;
  const [rights, setRights] = useState(false);
  const [rightsError, setRightsError] = useState<string | undefined>();
  const [plan, setPlan] = useState<SunoPlan | null>(null);
  // AI label for the new songs this batch makes: required, the artist picks it (ONUS never guesses).
  const [newLevel, setNewLevel] = useState<AiLevel | null>(null);
  const [newLevelError, setNewLevelError] = useState<string | undefined>(undefined);
  const [planError, setPlanError] = useState<string | undefined>();
  const [license, setLicense] = useState(false);
  const [licenseError, setLicenseError] = useState<string | undefined>();
  const [pro, setPro] = useState<ProGroup | null>(null);
  const [proError, setProError] = useState<string | undefined>();
  const [running, setRunning] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const lock = useRef(makeLock());
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const rightsRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(PAGE);
  const [onlyNeeds, setOnlyNeeds] = useState(false);

  // seeded from the server, and set again only when the server is asked again (after each run)
  useEffect(() => {
    if (typeof allowQ.data === "number") setLeft(allowQ.data);
  }, [allowQ.data, allowQ.dataUpdatedAt]);

  // leaving mid-upload loses the rest of the batch, so ask first
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const allSongs = songsQ.data ?? [];
  const songById = useMemo(() => new Map(allSongs.map((s) => [s.id, s])), [allSongs]);
  const doneIds = useMemo(() => new Set(items.filter((i) => i.state === "done").map((i) => i.songId)), [items]);
  /** Songs with no file (and the ones added on this visit, so their row stays to show "Added"). */
  const openSongs = useMemo(() => allSongs.filter((s) => !s.file_status || doneIds.has(s.id)), [allSongs, doneIds]);
  const targets = useMemo(() => allSongs.filter((s) => !s.file_status).sort((a, b) => songName(a).localeCompare(songName(b))), [allSongs]);
  const itemForSong = useMemo(() => {
    const m = new Map<string, Item>();
    for (const i of items) if (i.songId && i.state !== "skipped") m.set(i.songId, i);
    return m;
  }, [items]);
  // which row holds each song: rebuilt only when a choice changes, not on every progress tick
  const claimSig = items.map((i) => (i.songId && i.state !== "skipped" ? `${i.songId}:${i.key}` : "")).join("|");
  const takenBy = useMemo(() => {
    const m = new Map<string, string>();
    for (const part of claimSig.split("|")) {
      if (!part) continue;
      const [songId, key] = part.split(":");
      if (songId && key) m.set(songId, key);
    }
    return m;
  }, [claimSig]);

  const patch = useCallback<Patch>((key, change) => {
    setItems((list) => {
      const next = list.map((i) => (i.key === key ? { ...i, ...change } : i));
      itemsRef.current = next;
      return next;
    });
  }, []);

  const addFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      const matchSongs = allSongs.map((s) => ({ id: s.id, title: s.title, suno_song_id: s.suno_song_id, hasFile: Boolean(s.file_status) }));
      const claimed = itemsRef.current.filter((i) => i.songId && i.state !== "skipped" && i.state !== "failed").map((i) => i.songId);
      const results = matchFiles(
        files.map((f) => f.name),
        matchSongs,
        claimed,
      );
      const covered = Boolean(standingRef.current);
      const fresh: Item[] = files.map((file, n) => {
        const match = results[n]!;
        const asNew = match.kind === "none" && covered;
        const sunoId = sunoIdInName(file.name);
        return {
          key: `f${++keySeq}`,
          file,
          seconds: null,
          problem: null,
          match,
          songId: match.kind === "matched" ? match.songId : "",
          explicit: false,
          onRadio: asNew,
          state: "checking",
          phase: { kind: "idle" },
          message: null,
          newSong: asNew,
          newTitle: newSongTitle(file.name),
          sunoUrl: sunoId ? `https://suno.com/song/${sunoId}` : "",
          createdSongId: null,
        };
      });
      setItems((list) => {
        const next = [...list, ...fresh];
        itemsRef.current = next;
        return next;
      });
      // measure a few at a time: each needs an audio element, and a big drop should not wait in line
      const left = [...fresh];
      const measure = async () => {
        for (let it = left.shift(); it; it = left.shift()) {
          const seconds = await measureDuration(it.file);
          const problem = checkRadioFile(it.file, seconds);
          patch(it.key, { seconds, problem, state: "ready" });
        }
      };
      await Promise.all(Array.from({ length: Math.min(MEASURE_AT_ONCE, fresh.length) }, measure));
    },
    [allSongs, patch],
  );

  const onPick = (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (inputRef.current) inputRef.current.value = "";
    void addFiles(files);
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (running) return;
    void addFiles(Array.from(e.dataTransfer.files ?? []));
  };

  const removeItem = useCallback((key: string) => {
    setItems((list) => {
      const next = list.filter((i) => i.key !== key);
      itemsRef.current = next;
      return next;
    });
  }, []);

  /** Ready to send: checked, no problem, not added yet, and a song chosen or a complete new song. */
  const sendable = (i: Item) =>
    (i.state === "ready" || i.state === "failed" || i.state === "limit") && !i.problem && (Boolean(i.songId) || (i.newSong && !newSongProblem(i)));
  const toSend = items.filter(sendable);
  const newSongs = toSend.filter((i) => !i.songId).length;
  const unmatched = items.filter((i) => i.state !== "done" && !i.songId && !i.newSong);
  const newIncomplete = items.filter((i) => i.state !== "done" && makesNewSong(i) && newSongProblem(i));
  const canBeNew = items.filter((i) => i.state !== "done" && !i.songId && !i.newSong && i.match.kind === "none");
  const checking = items.some((i) => i.state === "checking");
  const leftNow = left ?? allowQ.data ?? null;
  const needsYou = (i: Item) => i.state === "failed" || Boolean(i.problem) || (!i.songId && !i.newSong && i.state !== "done") || (makesNewSong(i) && Boolean(newSongProblem(i)));
  const listed = onlyNeeds ? items.filter(needsYou) : items;

  const start = async () => {
    const dec = standingRef.current;
    if (dec) {
      setRightsError(undefined);
      setPlanError(undefined);
      setLicenseError(undefined);
      setProError(undefined);
    } else if (!rights) {
      setRightsError("Tick the box to confirm these songs are yours to share.");
      requestAnimationFrame(() => rightsRef.current?.querySelector("input")?.focus());
      return;
    }
    if (!dec) {
      setRightsError(undefined);
      if (!plan) {
        setPlanError("Pick the paid Suno plan you downloaded these files on.");
        return;
      }
      setPlanError(undefined);
      if (!license) {
        setLicenseError("Tick the box to give ONUS permission to stream these songs.");
        return;
      }
      setLicenseError(undefined);
      if (!pro) {
        setProError(PRO_MISSING);
        return;
      }
      setProError(undefined);
    }
    if (itemsRef.current.filter(sendable).some((i) => !i.songId) && !newLevel) {
      setNewLevelError("Pick the AI label for the new songs in this list. You decide which fits.");
      return;
    }
    setNewLevelError(undefined);
    // Short links still in the list become full ones first; a row whose link leads nowhere stays behind with the reason.
    const bad = new Set<string>();
    const short = itemsRef.current.filter((i) => sendable(i) && !i.songId && hasShortLink(i.sunoUrl));
    if (short.length) {
      setRunning(true);
      const links = new Map(await Promise.all(short.map(async (i) => [i.key, await settleSunoLink(i.sunoUrl)] as const)));
      itemsRef.current = itemsRef.current.map((i): Item => {
        const link = links.get(i.key);
        if (!link) return i;
        if (link.error) bad.add(i.key);
        return link.error ? { ...i, state: "failed", message: link.error } : { ...i, sunoUrl: link.url };
      });
      setItems(itemsRef.current);
      setRunning(false);
    }
    const ready = (i: Item) => sendable(i) && !bad.has(i.key);
    const usePlan: SunoPlan | null = dec ? dec.plan : plan;
    const usePro: ProGroup | null = dec ? dec.pro_group : pro;
    if (!usePlan || !usePro) return;
    // a song chosen twice, or one Suno link on two new songs, would only fail on the server, so catch it here
    const seen = new Set<string>();
    const links = new Set<string>();
    for (const i of itemsRef.current.filter(ready)) {
      if (i.songId) {
        if (seen.has(i.songId)) {
          patch(i.key, { state: "failed", message: `Two files in this list are set to "${songName(songById.get(i.songId))}". Choose another song for one of them.` });
          return;
        }
        seen.add(i.songId);
      } else {
        const link = canonicalSunoUrl(i.sunoUrl) ?? "";
        if (links.has(link)) {
          patch(i.key, { state: "failed", message: "Two new songs in this list have the same Suno link. Fix one of them." });
          return;
        }
        links.add(link);
      }
    }
    setRunning(true);
    let remaining: number;
    try {
      remaining = await fetchSongFileAllowance();
    } catch (err) {
      setRunning(false);
      toast.error(friendlyError(err, "ONUS could not check how many files you can add today. Try again in a minute."));
      return;
    }
    setLeft(remaining);
    const queue = itemsRef.current.filter(ready).map((i) => i.key);
    for (const k of queue) patch(k, { state: "queued", message: null });
    let added = 0;
    let made = 0;
    let failed = bad.size;
    let stopped = false;

    const worker = async () => {
      for (;;) {
        const key = queue.shift();
        if (!key) return;
        if (stopped || remaining <= 0) {
          stopped = true;
          patch(key, { state: "limit", message: null });
          continue;
        }
        const it = itemsRef.current.find((i) => i.key === key);
        if (!it) continue;
        remaining -= 1;
        patch(key, { state: "working", phase: { kind: "reading" } });
        let songId = it.songId;
        if (!songId) {
          // a new song, made the way /songs/new makes one (Suno, the AI label left for the artist)
          try {
            songId = await insertSongForTool({ ownerId: uid, title: it.newTitle.trim(), genres: [], tool: "suno", sunoUrl: it.sunoUrl.trim(), aiLevel: newLevel });
            made += 1;
            patch(key, { songId, createdSongId: songId });
          } catch (err) {
            remaining += 1;
            failed += 1;
            const message =
              err instanceof SongToolError
                ? err.message
                : (err as { code?: string })?.code === "23505"
                  ? "That Suno link is already one of your ONUS songs. Choose that song instead."
                  : friendlyError(err, "ONUS could not make the new song just now. Try it again.");
            patch(key, { state: "failed", phase: { kind: "idle" }, message });
            continue;
          }
        }
        // progress: one update per whole percent, so a big list stays smooth
        let lastTick = "";
        const onPhase = (phase: SendPhase) => {
          const tick = `${phase.kind}:${"fraction" in phase ? Math.floor(phase.fraction * 100) : ""}`;
          if (tick === lastTick) return;
          lastTick = tick;
          patch(key, { phase });
        };
        try {
          const { note } = await sendSongFileNow({
            songId,
            file: it.file,
            seconds: it.seconds,
            explicit: it.explicit,
            onRadio: it.onRadio,
            plan: usePlan,
            pro: usePro,
            standing: Boolean(dec),
            onPhase,
            copyLock: lock.current,
          });
          added += 1;
          setLeft(Math.max(0, remaining));
          patch(key, { state: "done", phase: { kind: "idle" }, message: note });
        } catch (err) {
          if (isDailyLimitError(err)) {
            remaining = 0;
            stopped = true;
            setLeft(0);
            patch(key, { state: "limit", phase: { kind: "idle" }, message: null });
          } else if (isAlreadyHasFileError(err)) {
            remaining += 1;
            patch(key, { state: "skipped", phase: { kind: "idle" }, message: friendlyError(err) });
          } else {
            // nothing was stored, so the try does not count against today
            remaining += 1;
            failed += 1;
            patch(key, { state: "failed", phase: { kind: "idle" }, message: friendlyError(err, "ONUS could not add this file just now. Try it again.") });
          }
        }
      }
    };

    await Promise.all(Array.from({ length: Math.min(AT_ONCE, queue.length) }, worker));
    setRunning(false);
    const waiting = itemsRef.current.filter((i) => i.state === "limit").length;
    if (added) toast.success(`${added} ${added === 1 ? "file" : "files"} added${made ? `, ${made} as new ${made === 1 ? "song" : "songs"}` : ""}. ${added === 1 ? "The song" : "Those songs"} can play in the ONUS app now.`);
    if (waiting) toast.show(`You reached today's ${SONG_FILE_DAILY} files. ${waiting} ${waiting === 1 ? "file waits" : "files wait"} here for tomorrow.`, "info");
    if (failed) toast.error(`${failed} ${failed === 1 ? "file was" : "files were"} not added. See the list for why.`);
    await Promise.all([
      // every "song-file" query: each song page's file, this page's song list and today's allowance
      qc.invalidateQueries({ queryKey: songFileKeys.all }),
      qc.invalidateQueries({ queryKey: radioKeys.all }),
      ...(made ? [qc.invalidateQueries({ queryKey: ["my-songs"] }), qc.invalidateQueries({ queryKey: ["profile-songs"] }), qc.invalidateQueries({ queryKey: ["explore"] })] : []),
    ]);
  };

  const allNew = () => {
    for (const i of canBeNew) patch(i.key, { newSong: true, onRadio: true });
  };

  const trail = profile?.handle ? [{ to: `/u/${profile.handle}?tab=songs`, label: "Your songs" }] : [];

  return (
    <div className="flex flex-col gap-8">
      <Breadcrumbs trail={trail} current="Add song files" />
      <PageHeader
        eyebrow="ONUS app"
        title="Add song files"
        description="Add the audio files for many songs at once. A song plays in the ONUS app on phones and in the car once it has its file. Radio stays off unless you switch it on for a song."
      />

      {songsQ.isLoading ? (
        <SkeletonCards count={2} />
      ) : songsQ.isError ? (
        <ErrorState error={songsQ.error} onRetry={() => void songsQ.refetch()} />
      ) : statusQ.data && !statusQ.data.uploads ? (
        <p className="card p-5 text-sm text-fg-muted">Adding audio files opens when ONUS file storage is switched on.</p>
      ) : (
        <>
          <section aria-labelledby="pick-h" className="card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="pick-h" className="label flex items-center gap-2">
                <AudioLines className="h-5 w-5 text-accent-text" aria-hidden /> Your files
              </h2>
              <AllowanceLine left={leftNow} loading={allowQ.isLoading} />
            </div>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!running) setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cx(
                "mt-4 flex flex-col items-center gap-3 rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors",
                dragging ? "border-accent bg-ink-800" : "border-ink-600",
              )}
            >
              <FileAudio className="h-8 w-8 text-fg-muted" aria-hidden />
              <p className="max-w-md text-sm text-fg-soft">
                Drop your mp3 or wav files here, or choose them. ONUS matches each file to your song by its name.
              </p>
              <input ref={inputRef} type="file" multiple accept={ACCEPT} className="hidden" tabIndex={-1} aria-hidden onChange={(e) => onPick(e.target.files)} />
              <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()} disabled={running}>
                <FolderOpen className="h-4 w-4" aria-hidden /> Choose files
              </Button>
              <p className="text-xs text-fg-muted">
                On Suno, open a song's menu, choose Download, then MP3 Audio or WAV Audio. Each file: mp3 or m4a up to 20 MB, wav up to 64 MB, 30 seconds to 10 minutes.
              </p>
            </div>

            {items.length > 0 && (
              <div className="mt-5 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-fg-muted">
                  <p aria-live="polite">
                    {items.length} {items.length === 1 ? "file" : "files"}: {items.filter((i) => i.state === "done").length} added, {toSend.length} ready
                    {unmatched.length ? `, ${unmatched.length} without a song` : ""}
                    {checking ? `, ${items.filter((i) => i.state === "checking").length} being checked` : ""}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {canBeNew.length > 0 && !running && (
                      <Button type="button" variant="secondary" size="sm" onClick={allNew}>
                        <Plus className="h-4 w-4" aria-hidden /> Add {canBeNew.length} unmatched as new songs
                      </Button>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={onlyNeeds} onChange={(e) => setOnlyNeeds(e.target.checked)} className="h-4 w-4 accent-[#D7FF3F]" />
                      Only files that need you
                    </label>
                  </div>
                </div>
                <ul className="flex flex-col gap-3" aria-label="Files to add">
                  {listed.slice(0, shown).map((it) => (
                    <FileRow key={it.key} item={it} songs={songById} targets={targets} takenBy={takenBy} locked={running} onPatch={patch} onRemove={removeItem} />
                  ))}
                </ul>
                {listed.length > shown && (
                  <div>
                    <Button type="button" variant="secondary" size="sm" onClick={() => setShown((n) => n + PAGE * 2)}>
                      Show {Math.min(PAGE * 2, listed.length - shown)} more of {listed.length - shown}
                    </Button>
                  </div>
                )}
                {onlyNeeds && listed.length === 0 && <p className="text-sm text-fg-muted">No file needs you right now.</p>}
              </div>
            )}

            {items.length > 0 && (
              <div className="mt-6 flex flex-col gap-4 border-t border-ink-700 pt-5">
                {standing ? (
                  <p className="flex items-start gap-2 text-sm text-fg-soft">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                    <span>
                      These files are covered by your rights setting from {formatDate(standing.declared_at)} ({planLabel(standing.plan)}, rights group {proLabel(standing.pro_group)}).{" "}
                      <Link to={`/settings#${STANDING_RIGHTS_ANCHOR}`} className="link font-semibold">
                        Change it
                      </Link>
                    </span>
                  </p>
                ) : (
                  <>
                  <div ref={rightsRef}>
                    <RightsCheck
                      checked={rights}
                      onChange={(v) => {
                        setRights(v);
                        if (v) setRightsError(undefined);
                      }}
                      error={rightsError}
                      plural
                    />
                  </div>
                  <PlanPicker
                    plural
                    value={plan}
                    onChange={(v) => {
                      setPlan(v as SunoPlan);
                      setPlanError(undefined);
                    }}
                    error={planError}
                  />
                  <StreamPermission
                    plural
                    checked={license}
                    onChecked={(v) => {
                      setLicense(v);
                      if (v) setLicenseError(undefined);
                    }}
                    checkError={licenseError}
                    pro={pro}
                    onPro={(v) => {
                      setPro(v);
                      setProError(undefined);
                    }}
                    proError={proError}
                  />
                  <p className="text-sm text-fg-muted">
                    Tired of ticking these for every batch?{" "}
                    <Link to={`/settings#${STANDING_RIGHTS_ANCHOR}`} className="link font-semibold">
                      Set your rights for all songs you add
                    </Link>
                  </p>
                  </>
                )}
                {newSongs > 0 ? (
                  <AiLevelPicker
                    required
                    legend={`AI label for the ${newSongs === 1 ? "new song" : `${newSongs} new songs`}`}
                    value={newLevel}
                    onChange={(v) => {
                      setNewLevel(v);
                      if (v) setNewLevelError(undefined);
                    }}
                    error={newLevelError}
                  />
                ) : null}
                <BatchNote toSend={toSend.length} left={leftNow} unmatched={unmatched.length} newIncomplete={newIncomplete.length} />
                <div className="flex flex-wrap items-center gap-3">
                  <Button onClick={() => void start()} loading={running} disabled={running || checking || toSend.length === 0}>
                    <Upload className="h-4 w-4" aria-hidden /> {toSend.length ? `Add ${toSend.length} ${toSend.length === 1 ? "file" : "files"}` : "Add files"}
                  </Button>
                  {running && <p className="text-sm text-fg-muted">Keep this page open until the list is done.</p>}
                </div>
              </div>
            )}
          </section>

          <section aria-labelledby="songs-h">
            <h2 id="songs-h" className="label">
              Your songs without a file ({targets.length})
            </h2>
            {openSongs.length === 0 ? (
              <p className="mt-3 text-sm text-fg-muted">Every one of your songs has its file. Nice.</p>
            ) : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {openSongs.map((s) => (
                  <SongCard key={s.id} song={s} item={itemForSong.get(s.id)} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ parts */

const SongCard = memo(function SongCard({ song: s, item }: { song: MySongForFiles; item: Item | undefined }) {
  return (
    <li className="card flex items-center gap-3 p-3">
      <SongCoverPlate song={s} title={s.title} className="h-12 w-12 shrink-0" cut="sm" />
      <div className="min-w-0 flex-1">
        <Link to={`/songs/${s.id}`} className="block truncate font-semibold text-fg hover:underline">
          {songName(s)}
        </Link>
        <MadeTags id={s.id} song={s} className="mt-0.5" />
        <p className="truncate text-xs text-fg-muted">{item?.file.name ?? "Pick or drop its file above"}</p>
      </div>
      <StateBadge item={item} />
    </li>
  );
});

function AllowanceLine({ left, loading }: { left: number | null; loading: boolean }) {
  if (loading || left === null) return <p className="text-sm text-fg-muted">Checking today's files...</p>;
  if (isNoDailyLimit(left)) return <p className="text-sm font-semibold text-fg-soft">No daily limit on your account</p>;
  return (
    <p className={cx("text-sm font-semibold", left === 0 ? "text-warn" : "text-fg-soft")} aria-live="polite">
      {left} of {SONG_FILE_DAILY} left today
    </p>
  );
}

function BatchNote({ toSend, left, unmatched, newIncomplete }: { toSend: number; left: number | null; unmatched: number; newIncomplete: number }) {
  const lines: ReactNode[] = [];
  if (isNoDailyLimit(left)) left = null;
  if (left !== null && left === 0) lines.push(`You have added ${SONG_FILE_DAILY} files in the last 24 hours. The list stays here: press Add again tomorrow, or pick the files again then.`);
  else if (left !== null && toSend > left)
    lines.push(
      `Only ${left} can go today. The other ${toSend - left === 1 ? "file stays" : `${toSend - left} stay`} in the list marked "Waits for tomorrow". Press Add again after 24 hours, or pick them again then.`,
    );
  if (unmatched > 0) lines.push(`${unmatched} ${unmatched === 1 ? "file has" : "files have"} no song yet and will be left out unless you choose one or add it as a new song.`);
  if (newIncomplete > 0) lines.push(`${newIncomplete} new ${newIncomplete === 1 ? "song needs" : "songs need"} a title or a Suno link before ${newIncomplete === 1 ? "it goes" : "they go"}.`);
  if (!lines.length) return null;
  return (
    <div className="flex flex-col gap-1.5 text-sm text-fg-muted">
      {lines.map((l, n) => (
        <p key={n} className="flex items-start gap-1.5">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{l}</span>
        </p>
      ))}
    </div>
  );
}

const FileRow = memo(function FileRow({
  item,
  songs,
  targets,
  takenBy,
  locked,
  onPatch,
  onRemove: removeKey,
}: {
  item: Item;
  songs: Map<string, MySongForFiles>;
  targets: MySongForFiles[];
  /** Which row (by key) holds each song. */
  takenBy: Map<string, string>;
  locked: boolean;
  onPatch: Patch;
  onRemove: (key: string) => void;
}) {
  const selId = useId();
  const expId = useId();
  const titleId = useId();
  const linkId = useId();
  const link = useSunoLink(item.sunoUrl, (sunoUrl) => onPatch(item.key, item.state === "failed" && !item.createdSongId ? { sunoUrl, state: "ready", message: null } : { sunoUrl }));
  const onSong = (songId: string) => onPatch(item.key, { songId, state: "ready", message: null });
  const onExplicit = (explicit: boolean) => onPatch(item.key, { explicit });
  const onRadio = (onRadio: boolean) => onPatch(item.key, { onRadio });
  const onRemove = () => removeKey(item.key);
  const offerNew = item.match.kind === "none" && !item.songId;
  const newProblem = offerNew && item.newSong ? newSongProblem(item) : null;
  const busy = item.state === "working" || item.state === "queued";
  const fixed = item.state === "done" || busy || locked;
  const hint = matchHint(item, songs);
  const doneSong = item.state === "done" ? (songs.get(item.songId) ?? (item.createdSongId ? { title: item.newTitle } : undefined)) : undefined;
  return (
    <li className={cx("rounded-md border p-4", item.state === "done" ? "border-success/40" : item.state === "failed" ? "border-danger/50" : "border-ink-600")}>
      <div className="flex items-start gap-3">
        <FileAudio className="mt-0.5 h-5 w-5 shrink-0 text-fg-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="break-all font-mono text-sm text-fg">{item.file.name}</p>
          <p className="text-xs text-fg-muted">
            {(item.file.size / 1024 / 1024).toFixed(1)} MB
            {item.seconds ? `, plays for ${clockText(item.seconds)}` : item.state === "checking" ? ", checking the length" : ""}
          </p>
        </div>
        <StateBadge item={item} />
        {!fixed && (
          <button type="button" onClick={onRemove} className="rounded-sm p-1 text-fg-muted hover:text-fg" aria-label={`Leave out ${item.file.name}`}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>

      {item.problem ? (
        <p className="field-error mt-3 flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{item.problem}</span>
        </p>
      ) : item.state === "done" ? (
        <p className="mt-3 text-sm text-fg-soft">
          Added to {item.createdSongId === item.songId ? "the new song " : ""}
          <Link to={`/songs/${item.songId}`} className="link font-semibold">{songName(doneSong)}</Link>
          {item.onRadio ? ", and it joins Late Night Radio." : ". It plays in the ONUS app, not on the radio."}
          {item.message ? ` ${item.message}` : ""}
        </p>
      ) : (
        <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <div>
            <label htmlFor={selId} className="field-label">
              Song
            </label>
            <select id={selId} className="input" value={item.songId} disabled={fixed} onChange={(e) => onSong(e.target.value)} aria-describedby={`${selId}-hint`}>
              <option value="">Choose a song (or leave this file out)</option>
              {item.createdSongId && <option value={item.createdSongId}>{item.newTitle.trim() || "New song"} (new)</option>}
              {targets.map((s) => {
                const other = takenBy.get(s.id);
                const takenElsewhere = Boolean(other && other !== item.key);
                return (
                  <option key={s.id} value={s.id} disabled={takenElsewhere}>
                    {songName(s)}
                    {takenElsewhere ? " (another file)" : ""}
                  </option>
                );
              })}
            </select>
            <p id={`${selId}-hint`} className={cx("field-hint", hint.tone === "warn" && "text-warn")}>
              {hint.text}
            </p>
          </div>
          {offerNew && (
            <div className="flex flex-col gap-3 sm:col-span-2">
              <Toggle
                checked={item.newSong}
                onChange={(v) => onPatch(item.key, { newSong: v, onRadio: v ? true : item.onRadio })}
                disabled={fixed}
                label="Add as a new song"
                description={item.newSong ? "ONUS makes a new Suno song with this title and adds the file to it." : "Off: this file is left out unless you choose a song."}
              />
              {item.newSong && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor={titleId} className="field-label">
                      New song title
                    </label>
                    <input
                      id={titleId}
                      className="input"
                      value={item.newTitle}
                      maxLength={TITLE_MAX}
                      disabled={fixed}
                      onChange={(e) => onPatch(item.key, { newTitle: e.target.value })}
                      aria-invalid={!item.newTitle.trim() ? true : undefined}
                    />
                  </div>
                  <div>
                    <label htmlFor={linkId} className="field-label">
                      Suno link
                    </label>
                    <input
                      id={linkId}
                      className="input"
                      type="url"
                      inputMode="url"
                      placeholder="https://suno.com/song/..."
                      value={item.sunoUrl}
                      disabled={fixed}
                      onChange={(e) => link.change(e.target.value)}
                      onBlur={link.blur}
                      onKeyDown={link.keyDown}
                      aria-describedby={`${linkId}-hint`}
                      aria-invalid={link.note?.kind === "failed" || (item.sunoUrl.trim() && !canonicalSunoUrl(item.sunoUrl) && !hasShortLink(item.sunoUrl)) ? true : undefined}
                    />
                    <p id={`${linkId}-hint`} className={cx("field-hint", link.note?.kind === "failed" && "text-danger")}>
                      <SunoLinkLine note={link.note} failures hint={canonicalSunoUrl(item.sunoUrl) ? "Suno link ready." : "On Suno: Share, then Copy link."} />
                    </p>
                  </div>
                  {newProblem && <p className="text-sm text-warn sm:col-span-2">{newProblem}</p>}
                </div>
              )}
            </div>
          )}
          <label htmlFor={expId} className="flex min-h-[28px] cursor-pointer items-center gap-2 text-sm text-fg-soft sm:pb-6">
            <input id={expId} type="checkbox" checked={item.explicit} disabled={fixed} onChange={(e) => onExplicit(e.target.checked)} className="h-5 w-5 accent-[#D7FF3F]" />
            Explicit lyrics
          </label>
          <div className="sm:col-span-2">
            <Toggle
              checked={item.onRadio}
              onChange={onRadio}
              disabled={fixed}
              label="Plays on the radio"
              description={item.onRadio ? "It also joins Late Night Radio for everyone who tunes in." : "Off: it shows in the ONUS app and the car, not on the radio."}
            />
          </div>
        </div>
      )}

      {item.state === "working" && (
        <div className="mt-3" role="status" aria-live="polite">
          <p className="sr-only">{phaseText(item.phase)}</p>
          <progress value={phaseValue(item.phase)} max={100} className="radio-progress h-2 w-full" aria-label={`Progress for ${item.file.name}`} />
        </div>
      )}
      {item.state === "failed" && item.message && (
        <p className="mt-3 flex items-start gap-1.5 text-sm text-danger" role="alert">
          <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{item.message} It is tried again the next time you press Add.</span>
        </p>
      )}
      {item.state === "skipped" && item.message && <p className="mt-3 text-sm text-fg-muted">{item.message}</p>}
      {item.state === "limit" && <p className="mt-3 text-sm text-warn">Today's {SONG_FILE_DAILY} files are used up. This one goes when you press Add after 24 hours.</p>}
    </li>
  );
});
