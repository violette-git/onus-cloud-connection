/**
 * "Add song files": the signed-in creator adds audio files to many of their ONUS songs at once.
 *
 * Each picked or dropped file is matched to a song (src/lib/fileMatch.ts: Suno id in the name, then
 * the title), and any match can be changed with the dropdown. Songs that already have a file are
 * never offered, and the server refuses a second file anyway. Uploads use the same steps as the song
 * page (smaller car copy on this device, then POST /radio/song-file), two at a time with one copy
 * being made at a time, and stop cleanly at the daily allowance (20 in any 24 hours).
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, AudioLines, Check, Clock, FileAudio, FolderOpen, RotateCcw, Upload, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { checkRadioFile, clockText, fetchRadioStatus, measureDuration, radioKeys } from "../lib/features/radio";
import {
  SONG_FILE_DAILY,
  bulkFileKeys,
  fetchSongFileAllowance,
  isAlreadyHasFileError,
  isDailyLimitError,
  listMySongsForFiles,
  songFileKeys,
  type MySongForFiles,
} from "../lib/features/songFile";
import { matchFiles, type MatchResult } from "../lib/fileMatch";
import { friendlyError } from "../lib/errors";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { Toggle } from "../components/Field";
import { ErrorState, SkeletonCards } from "../components/States";
import { PRO_MISSING, PlanPicker, RightsCheck, StreamPermission, sendSongFileNow, type SendPhase } from "../components/SongFile";
import type { ProGroup, SunoPlan } from "../lib/features/songFile";
import { useToast } from "../components/Toast";
import { Badge, Button, cx } from "../components/ui";

const ACCEPT = ".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/wave";
const AT_ONCE = 2;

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
  if (chosen && chosen !== auto) return { text: "You chose this song.", tone: "ok" };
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
      return { text: "No song matched this file name. Choose the song, or leave it out.", tone: "warn" };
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

export default function SongFilesPage() {
  const { user, profile } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const toast = useToast();
  const songsQ = useQuery({ queryKey: bulkFileKeys.songs(uid), queryFn: () => listMySongsForFiles(uid), enabled: Boolean(uid) });
  const allowQ = useQuery({ queryKey: bulkFileKeys.allowance(uid), queryFn: fetchSongFileAllowance, enabled: Boolean(uid), staleTime: 15_000 });
  const statusQ = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000 });

  const [items, setItems] = useState<Item[]>([]);
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;
  const [rights, setRights] = useState(false);
  const [rightsError, setRightsError] = useState<string | undefined>();
  const [plan, setPlan] = useState<SunoPlan | null>(null);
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

  const patch = useCallback((key: string, change: Partial<Item>) => {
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
      const fresh: Item[] = files.map((file, n) => {
        const match = results[n]!;
        return {
          key: `f${++keySeq}`,
          file,
          seconds: null,
          problem: null,
          match,
          songId: match.kind === "matched" ? match.songId : "",
          explicit: false,
          onRadio: false,
          state: "checking",
          phase: { kind: "idle" },
          message: null,
        };
      });
      setItems((list) => {
        const next = [...list, ...fresh];
        itemsRef.current = next;
        return next;
      });
      // measure one at a time: each needs an audio element
      for (const it of fresh) {
        const seconds = await measureDuration(it.file);
        const problem = checkRadioFile(it.file, seconds);
        patch(it.key, { seconds, problem, state: "ready" });
      }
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

  const removeItem = (key: string) => {
    setItems((list) => {
      const next = list.filter((i) => i.key !== key);
      itemsRef.current = next;
      return next;
    });
  };

  const chooseSong = (key: string, songId: string) => {
    patch(key, { songId, state: "ready", message: null });
  };

  /** Ready to send: checked, a song chosen, no problem, not added yet. */
  const sendable = (i: Item) => (i.state === "ready" || i.state === "failed" || i.state === "limit") && Boolean(i.songId) && !i.problem;
  const toSend = items.filter(sendable);
  const unmatched = items.filter((i) => i.state !== "done" && !i.songId);
  const checking = items.some((i) => i.state === "checking");
  const leftNow = left ?? allowQ.data ?? null;

  const start = async () => {
    if (!rights) {
      setRightsError("Tick the box to confirm these songs are yours to share.");
      requestAnimationFrame(() => rightsRef.current?.querySelector("input")?.focus());
      return;
    }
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
    // a song chosen twice would only fail on the server, so catch it here
    const seen = new Set<string>();
    for (const i of itemsRef.current.filter(sendable)) {
      if (seen.has(i.songId)) {
        patch(i.key, { state: "failed", message: `Two files in this list are set to "${songName(songById.get(i.songId))}". Choose another song for one of them.` });
        return;
      }
      seen.add(i.songId);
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
    const queue = itemsRef.current.filter(sendable).map((i) => i.key);
    for (const k of queue) patch(k, { state: "queued", message: null });
    let added = 0;
    let failed = 0;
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
        try {
          const { note } = await sendSongFileNow({
            songId: it.songId,
            file: it.file,
            seconds: it.seconds,
            explicit: it.explicit,
            onRadio: it.onRadio,
            plan,
            pro,
            onPhase: (phase) => patch(key, { phase }),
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
    if (added) toast.success(`${added} ${added === 1 ? "file" : "files"} added. ${added === 1 ? "The song" : "Those songs"} can play in the ONUS app now.`);
    if (waiting) toast.show(`You reached today's ${SONG_FILE_DAILY} files. ${waiting} ${waiting === 1 ? "file waits" : "files wait"} here for tomorrow.`, "info");
    if (failed) toast.error(`${failed} ${failed === 1 ? "file was" : "files were"} not added. See the list for why.`);
    await Promise.all([
      // every "song-file" query: each song page's file, this page's song list and today's allowance
      qc.invalidateQueries({ queryKey: songFileKeys.all }),
      qc.invalidateQueries({ queryKey: radioKeys.all }),
    ]);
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
              <ul className="mt-5 flex flex-col gap-3" aria-label="Files to add">
                {items.map((it) => (
                  <FileRow
                    key={it.key}
                    item={it}
                    songs={songById}
                    targets={targets}
                    takenBy={itemForSong}
                    locked={running}
                    onSong={(id) => chooseSong(it.key, id)}
                    onExplicit={(v) => patch(it.key, { explicit: v })}
                    onRadio={(v) => patch(it.key, { onRadio: v })}
                    onRemove={() => removeItem(it.key)}
                  />
                ))}
              </ul>
            )}

            {items.length > 0 && (
              <div className="mt-6 flex flex-col gap-4 border-t border-ink-700 pt-5">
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
                <BatchNote toSend={toSend.length} left={leftNow} unmatched={unmatched.length} />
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
                  <li key={s.id} className="card flex items-center gap-3 p-3">
                    <SongCoverPlate song={s} title={s.title} className="h-12 w-12 shrink-0" cut="sm" />
                    <div className="min-w-0 flex-1">
                      <Link to={`/songs/${s.id}`} className="block truncate font-semibold text-fg hover:underline">
                        {songName(s)}
                      </Link>
                      <p className="truncate text-xs text-fg-muted">{itemForSong.get(s.id)?.file.name ?? "Pick or drop its file above"}</p>
                    </div>
                    <StateBadge item={itemForSong.get(s.id)} />
                  </li>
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

function AllowanceLine({ left, loading }: { left: number | null; loading: boolean }) {
  if (loading || left === null) return <p className="text-sm text-fg-muted">Checking today's files...</p>;
  return (
    <p className={cx("text-sm font-semibold", left === 0 ? "text-warn" : "text-fg-soft")} aria-live="polite">
      {left} of {SONG_FILE_DAILY} left today
    </p>
  );
}

function BatchNote({ toSend, left, unmatched }: { toSend: number; left: number | null; unmatched: number }) {
  const lines: ReactNode[] = [];
  if (left !== null && left === 0) lines.push(`You have added ${SONG_FILE_DAILY} files in the last 24 hours. The list stays here: press Add again tomorrow, or pick the files again then.`);
  else if (left !== null && toSend > left)
    lines.push(
      `Only ${left} can go today. The other ${toSend - left === 1 ? "file stays" : `${toSend - left} stay`} in the list marked "Waits for tomorrow". Press Add again after 24 hours, or pick them again then.`,
    );
  if (unmatched > 0) lines.push(`${unmatched} ${unmatched === 1 ? "file has" : "files have"} no song yet and will be left out unless you choose one.`);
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

function FileRow({
  item,
  songs,
  targets,
  takenBy,
  locked,
  onSong,
  onExplicit,
  onRadio,
  onRemove,
}: {
  item: Item;
  songs: Map<string, MySongForFiles>;
  targets: MySongForFiles[];
  takenBy: Map<string, Item>;
  locked: boolean;
  onSong: (id: string) => void;
  onExplicit: (v: boolean) => void;
  onRadio: (v: boolean) => void;
  onRemove: () => void;
}) {
  const selId = useId();
  const expId = useId();
  const busy = item.state === "working" || item.state === "queued";
  const fixed = item.state === "done" || busy || locked;
  const hint = matchHint(item, songs);
  const doneSong = item.state === "done" ? songs.get(item.songId) : undefined;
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
          Added to <Link to={`/songs/${item.songId}`} className="link font-semibold">{songName(doneSong)}</Link>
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
              {targets.map((s) => {
                const other = takenBy.get(s.id);
                const takenElsewhere = Boolean(other && other.key !== item.key);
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
}
