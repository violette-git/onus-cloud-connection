/**
 * Song files on the song page: the owner adds the song's audio file (with a smaller copy for phones and
 * cars made on their device), marks explicit lyrics and chooses whether it also plays on ONUS
 * Radio. Every file needs the owner's paid plan confirmation (RightsCheck and PlanPicker) before it
 * plays on the radio or in the car app. Everyone else sees an E badge for explicit songs and a short note that the song can play in
 * the ONUS app.
 */
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertCircle, AudioLines, Smartphone, Trash2, Upload } from "lucide-react";
import { checkRadioFile, clockText, fetchRadioStatus, isWavFile, measureDuration, radioKeys, removeRadioTrack } from "../lib/features/radio";
import {
  SONG_FILE_DAILY,
  SUNO_PLANS,
  confirmSongFile,
  fetchSongFile,
  songFileKeys,
  updateSongFile,
  uploadSongFile,
  type SongFile,
  type SunoPlan,
} from "../lib/features/songFile";
import { formatDate } from "../lib/format";
import { canReuse, makeCarCopy } from "../lib/carCopy";
import { friendlyError } from "../lib/errors";
import { ConfirmDialog } from "./Dialog";
import { FormError, Toggle, focusFirstInvalid } from "./Field";
import { useToast } from "./Toast";
import { Button, cx } from "./ui";

/* ------------------------------------------------------------------ small parts */

/** The "E" mark for explicit lyrics. */
export function ExplicitBadge({ className }: { className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex h-5 min-w-[1.25rem] shrink-0 select-none items-center justify-center rounded-sm bg-fg-soft px-1 align-middle font-mono text-xs font-bold leading-none text-ink-950",
        className,
      )}
      title="Explicit lyrics"
    >
      <span aria-hidden>E</span>
      <span className="sr-only">Explicit lyrics</span>
    </span>
  );
}

export function useSongFile(songId: string | null | undefined) {
  return useQuery({
    queryKey: songFileKeys.forSong(songId ?? ""),
    queryFn: () => fetchSongFile(songId!),
    enabled: Boolean(songId),
    staleTime: 30_000,
  });
}

/** For visitors: a quiet line under the song's title when the song has a file. */
export function SongFileNote({ file }: { file: SongFile | null | undefined }) {
  if (!file || file.status !== "active") return null;
  return (
    <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-fg-muted">
      <Smartphone className="h-4 w-4 shrink-0" aria-hidden />
      This song can play in the ONUS app.
    </p>
  );
}

export function CheckRow({
  checked,
  onChange,
  label,
  hint,
  error,
  required,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={cx("flex min-h-[28px] items-start gap-3 text-sm text-fg-soft", disabled ? "cursor-default opacity-70" : "cursor-pointer")}>
        <input
          id={id}
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]"
        />
        <span>
          <span className="font-medium text-fg">{label}</span>
          {hint ? (
            <span id={`${id}-hint`} className="mt-0.5 block text-xs text-fg-muted">
              {hint}
            </span>
          ) : null}
        </span>
      </label>
      {error ? (
        <p className="field-error mt-1 flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

/** The rights box, worded the same everywhere a song file is added or confirmed. */
export function RightsCheck({ plural, ...props }: { checked: boolean; onChange: (v: boolean) => void; error?: string; plural?: boolean }) {
  return (
    <CheckRow
      {...props}
      required
      label={
        plural
          ? "I made these songs, and I downloaded these files from Suno with a paid plan download (Pro, Premier or Platinum). They aren't trial downloads, recordings, or remixes or extensions of someone else's songs."
          : "I made this song, and I downloaded this file from Suno with a paid plan download (Pro, Premier or Platinum). It isn't a trial download, a recording, or a remix or extension of someone else's song."
      }
      hint="Songs made or downloaded on Suno's free plan are for personal use only, so they can't play on ONUS Radio."
    />
  );
}

/** The paid Suno plan the file was downloaded on. Required wherever RightsCheck is. */
export function PlanPicker({
  value,
  onChange,
  error,
  plural,
}: {
  value: SunoPlan | null;
  onChange: (v: SunoPlan) => void;
  error?: string;
  plural?: boolean;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="field-label">{plural ? "Which paid Suno plan did you download them on?" : "Which paid Suno plan did you download it on?"}</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {SUNO_PLANS.map((p) => (
          <label
            key={p.value}
            className={cx(
              "inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm",
              value === p.value ? "border-accent-text text-fg" : "border-ink-600 text-fg-soft hover:border-fg-muted",
            )}
          >
            <input
              type="radio"
              name={id}
              value={p.value}
              checked={value === p.value}
              onChange={() => onChange(p.value)}
              aria-required
              aria-invalid={error ? true : undefined}
              className="h-4 w-4 accent-[#D7FF3F]"
            />
            {p.label}
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${id}-error`} className="field-error mt-1 flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </fieldset>
  );
}

export const PLAN_MISSING = "Pick the paid Suno plan you downloaded this file on.";
export const RIGHTS_MISSING = "Tick the box to confirm this is your own song and a paid plan download.";

/* ------------------------------------------------------------------ sending a file */

type Phase = { kind: "idle" } | { kind: "reading" } | { kind: "copying"; fraction: number } | { kind: "sending"; fraction: number };

export type SendPhase = Phase;

/**
 * Makes the car copy and sends the file with it. Used by the song page, the Radio page and the
 * "Add song files" screen. Returns a note when no copy could be made (the original was still sent).
 * `copyLock` lets a caller run one copy at a time while uploads overlap (decoding is memory heavy).
 */
export async function sendSongFileNow(args: {
  songId: string;
  file: File;
  seconds: number | null;
  explicit: boolean;
  onRadio: boolean;
  onPhase: (p: Phase) => void;
  /** The paid Suno plan the owner confirmed for this file (recorded right after the upload). */
  plan: SunoPlan;
  copyLock?: <T>(work: () => Promise<T>) => Promise<T>;
}): Promise<{ note: string | null }> {
  const { songId, file, seconds, explicit, onRadio, onPhase } = args;
  onPhase({ kind: "reading" });
  const copy = () => makeCarCopy(file, seconds, (stage, fraction) => onPhase(stage === "reading" ? { kind: "reading" } : { kind: "copying", fraction }));
  const car = args.copyLock ? await args.copyLock(copy) : await copy();
  // a WAV is too big to stream to phones and cars, so it only goes with its smaller copy
  if (car.kind !== "copy" && isWavFile(file)) {
    throw new Error("This device could not make the smaller copy that a wav file needs. Try another browser, or choose the mp3 download.");
  }
  onPhase({ kind: "sending", fraction: 0 });
  await uploadSongFile({
    songId,
    file,
    car: car.kind === "copy" ? car.blob : null,
    durationMs: seconds ? seconds * 1000 : null,
    explicit,
    onRadio,
    onProgress: (fraction) => onPhase({ kind: "sending", fraction }),
  });
  const notes: string[] = car.kind === "failed" ? ["This device could not make the smaller copy, so phones and cars will play the full file."] : [];
  try {
    const trackId = (await fetchSongFile(songId))?.id ?? null;
    if (!trackId) throw new Error("no track");
    await confirmSongFile(trackId, args.plan);
  } catch {
    notes.push("The file was added, but ONUS could not save your paid plan confirmation. Confirm it on the song's page so it can play on the radio.");
  }
  return { note: notes.length ? notes.join(" ") : null };
}

/** Picks a file, measures it, makes the car copy and sends both. Shared by the song page and the Radio page. */
export function useSongFileSender() {
  const [file, setFile] = useState<File | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [fileError, setFileError] = useState<string | undefined>();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  const pick = async (f: File | null) => {
    setFile(f);
    setSeconds(null);
    setFileError(undefined);
    if (!f) return;
    setMeasuring(true);
    const s = await measureDuration(f);
    setMeasuring(false);
    setSeconds(s);
    setFileError(checkRadioFile(f, s) ?? undefined);
  };

  const reset = () => {
    setFile(null);
    setSeconds(null);
    setFileError(undefined);
    setPhase({ kind: "idle" });
  };

  /**
   * Sends the file, then records the owner's paid plan confirmation for it.
   * Returns a note for the person when no copy could be made (the original was still sent), or when the
   * confirmation could not be saved (the file was still added, and can be confirmed on its song page).
   */
  const send = async (songId: string, explicit: boolean, onRadio: boolean, plan: SunoPlan): Promise<{ note: string | null }> => {
    if (!file) throw new Error("Choose the audio file first.");
    try {
      return await sendSongFileNow({ songId, file, seconds, explicit, onRadio, plan, onPhase: setPhase });
    } finally {
      setPhase({ kind: "idle" });
    }
  };

  return { file, seconds, measuring, fileError, setFileError, phase, busy: phase.kind !== "idle", pick, reset, send };
}

export function SendProgress({ phase, id }: { phase: Phase; id: string }) {
  if (phase.kind === "idle") return null;
  const label =
    phase.kind === "reading"
      ? "Reading the song..."
      : phase.kind === "copying"
        ? `Making a smaller copy for phones and cars: ${Math.round(phase.fraction * 100)}%`
        : `Sending: ${Math.round(phase.fraction * 100)}%`;
  const value = phase.kind === "reading" ? undefined : Math.round(phase.fraction * 100);
  return (
    <div role="status" aria-live="polite">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <progress id={id} value={value} max={100} className="radio-progress h-2 w-full" />
    </div>
  );
}

export function FileField({
  sender,
  label = "The song's audio file",
}: {
  sender: ReturnType<typeof useSongFileSender>;
  label?: string;
}) {
  const id = useId();
  const { file, seconds, measuring, fileError } = sender;
  const small = file && canReuse(file, seconds);
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        type="file"
        accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/wave"
        onChange={(e) => void sender.pick(e.target.files?.[0] ?? null)}
        aria-describedby={`${id}-hint${fileError ? ` ${id}-error` : ""}`}
        aria-invalid={fileError ? true : undefined}
        aria-required
        disabled={sender.busy}
        className="input h-auto py-2.5 file:mr-3 file:rounded-sm file:border-0 file:bg-paper file:px-3 file:py-1.5 file:font-mono file:text-xs file:font-semibold file:uppercase file:text-accent-fg"
      />
      <p id={`${id}-hint`} className="field-hint">
        An mp3 or m4a up to 20 MB, or a wav up to 64 MB, 30 seconds to 10 minutes long. On Suno, open your song's menu, choose Download, then MP3 Audio or WAV Audio.
        {measuring ? " Checking the length..." : file && seconds ? ` This file plays for ${clockText(seconds)}.` : ""}
        {file && seconds && !fileError ? (small ? " It is already small enough for phones and cars." : " ONUS will make a smaller copy for phones and cars on this device.") : ""}
      </p>
      {fileError ? (
        <p id={`${id}-error`} className="field-error flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{fileError}</span>
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ the owner's panel */

export function SongFilePanel({ songId, songTitle }: { songId: string; songTitle: string }) {
  const q = useSongFile(songId);
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000 });
  const file = q.data;
  return (
    <section aria-labelledby="song-file-h" className="card p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <AudioLines className="h-5 w-5 text-accent-text" aria-hidden />
        <h2 id="song-file-h" className="label">
          Audio file
        </h2>
      </div>
      {q.isLoading ? (
        <div className="mt-4 space-y-2" aria-busy="true">
          <div className="skeleton h-5 w-2/3" />
          <div className="skeleton h-10 w-full" />
        </div>
      ) : q.isError ? (
        <p className="mt-3 text-sm text-fg-muted">ONUS could not check this song's file just now. Reload the page to try again.</p>
      ) : file ? (
        <AttachedFile file={file} songTitle={songTitle} />
      ) : status.data?.uploads ? (
        <AddFileForm songId={songId} />
      ) : (
        <p className="mt-3 text-sm text-fg-muted">
          {status.isLoading ? "Checking the file storage..." : "Adding audio files opens when ONUS file storage is switched on."}
        </p>
      )}
    </section>
  );
}

function AddFileForm({ songId }: { songId: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const sender = useSongFileSender();
  const formRef = useRef<HTMLFormElement>(null);
  const progressId = useId();
  const [rights, setRights] = useState(false);
  const [plan, setPlan] = useState<SunoPlan | null>(null);
  const [explicit, setExplicit] = useState(false);
  const [onRadio, setOnRadio] = useState(true);
  const [rightsError, setRightsError] = useState<string | undefined>();
  const [planError, setPlanError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    let bad = false;
    if (!sender.file) {
      sender.setFileError("Choose the audio file you downloaded from Suno.");
      bad = true;
    } else {
      const problem = checkRadioFile(sender.file, sender.seconds);
      if (problem) {
        sender.setFileError(problem);
        bad = true;
      }
    }
    if (!rights) {
      setRightsError(RIGHTS_MISSING);
      bad = true;
    }
    if (!plan) {
      setPlanError(PLAN_MISSING);
      bad = true;
    }
    if (bad || !plan) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    try {
      const { note } = await sender.send(songId, explicit, onRadio, plan);
      toast.success(onRadio ? "Added. The song can play in the ONUS app and it joins ONUS Radio." : "Added. The song can play in the ONUS app.");
      if (note) toast.show(note, "info");
      sender.reset();
      setRights(false);
      setPlan(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: songFileKeys.forSong(songId) }),
        qc.invalidateQueries({ queryKey: radioKeys.all }),
        qc.invalidateQueries({ queryKey: songFileKeys.unconfirmed }),
      ]);
    } catch (err) {
      setServerError(friendlyError(err, "ONUS could not add the file just now. Try again in a minute."));
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="mt-3 flex flex-col gap-5">
      <p className="text-sm text-fg-soft">Add the song's audio file so it can play in the ONUS app on phones and in cars.</p>
      <FileField sender={sender} />
      <RightsCheck
        checked={rights}
        onChange={(v) => {
          setRights(v);
          if (v) setRightsError(undefined);
        }}
        error={rightsError}
      />
      <PlanPicker
        value={plan}
        onChange={(v) => {
          setPlan(v);
          setPlanError(undefined);
        }}
        error={planError}
      />
      <CheckRow checked={explicit} onChange={setExplicit} label="Explicit lyrics" hint="Shows an E next to the song, so listeners know before they press play." />
      <CheckRow checked={onRadio} onChange={setOnRadio} label="Also play it on ONUS Radio" hint="The station plays it for everyone who tunes in. You can turn this off later." />
      <FormError message={serverError} />
      <SendProgress phase={sender.phase} id={progressId} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={sender.busy} disabled={sender.measuring}>
          <Upload className="h-4 w-4" aria-hidden /> Add the audio file
        </Button>
        <p className="text-sm text-fg-muted">Up to {SONG_FILE_DAILY} files a day.</p>
      </div>
      <p className="text-sm text-fg-muted">
        Adding files to many songs?{" "}
        <Link to="/me/song-files" className="link font-semibold">
          Add them all at once
        </Link>
      </p>
    </form>
  );
}

function AttachedFile({ file, songTitle }: { file: SongFile; songTitle: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [saving, setSaving] = useState<null | "explicit" | "radio">(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const key = songFileKeys.forSong(file.song_id);

  const change = async (what: "explicit" | "radio", value: boolean) => {
    setSaving(what);
    setError(null);
    const before = qc.getQueryData<SongFile | null>(key);
    qc.setQueryData<SongFile | null>(key, (f) => (f ? { ...f, ...(what === "explicit" ? { explicit: value } : { on_radio: value }) } : f));
    try {
      const next = await updateSongFile(file.id, what === "explicit" ? { explicit: value } : { onRadio: value });
      qc.setQueryData(key, next);
      if (what === "radio") {
        toast.success(value ? "It joins ONUS Radio now." : "Taken off ONUS Radio. The file stays here for the app.");
        await qc.invalidateQueries({ queryKey: radioKeys.all });
      }
    } catch (err) {
      qc.setQueryData(key, before);
      setError(friendlyError(err, "ONUS could not save that just now. Try again."));
    } finally {
      setSaving(null);
    }
  };

  const remove = async () => {
    setRemoving(true);
    setRemoveError(null);
    try {
      await removeRadioTrack(file.id);
      toast.success("The audio file is removed and deleted.");
      setConfirm(false);
      await Promise.all([qc.invalidateQueries({ queryKey: key }), qc.invalidateQueries({ queryKey: radioKeys.all })]);
    } catch (err) {
      setRemoveError(friendlyError(err));
    } finally {
      setRemoving(false);
    }
  };

  const hidden = file.status === "hidden";
  return (
    <div className="mt-3">
      <p className="text-base font-semibold text-fg">{hidden ? "The file is off for review" : "Audio file attached"}</p>
      <p className={cx("mt-1 text-sm", hidden ? "text-warn" : "text-fg-muted")}>
        {hidden
          ? "Listeners reported this song, so its file does not play anywhere until someone reviews it."
          : `Plays for ${clockText(file.duration_ms / 1000)}. ${file.car_r2_key ? "A smaller copy for phones and cars is ready." : "Phones and cars play this file as it is."}`}
      </p>
      {!file.paid_download_confirmed_at && file.status !== "removed" ? <ConfirmFileNotice file={file} /> : null}
      <div className="mt-5 flex max-w-md flex-col gap-4">
        <Toggle
          checked={file.explicit}
          onChange={(v) => void change("explicit", v)}
          label="Explicit lyrics"
          description="Shows an E next to the song."
          disabled={saving !== null}
        />
        <Toggle
          checked={file.on_radio}
          onChange={(v) => void change("radio", v)}
          label="Play it on ONUS Radio"
          description={file.on_radio ? "On the station for everyone who tunes in." : "Only in the ONUS app for now."}
          disabled={saving !== null || hidden}
        />
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-5">
        <Button variant="secondary" size="sm" onClick={() => setConfirm(true)} aria-label={`Remove the audio file for ${songTitle}`}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove the file
        </Button>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => {
          setConfirm(false);
          setRemoveError(null);
        }}
        onConfirm={() => void remove()}
        danger
        loading={removing}
        error={removeError}
        title="Remove this song's audio file?"
        description="It stops playing in the ONUS app and on ONUS Radio at once, and the file is deleted. The song itself stays on ONUS and on Suno. You can add a file again later."
        confirmLabel="Remove the file"
      />
    </div>
  );
}

/** For the owner: a file added before the paid plan rule waits for their confirmation. */
function ConfirmFileNotice({ file }: { file: SongFile }) {
  const qc = useQueryClient();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [rights, setRights] = useState(false);
  const [plan, setPlan] = useState<SunoPlan | null>(null);
  const [rightsError, setRightsError] = useState<string | undefined>();
  const [planError, setPlanError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = songFileKeys.forSong(file.song_id);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!rights) setRightsError(RIGHTS_MISSING);
    if (!plan) setPlanError(PLAN_MISSING);
    if (!rights || !plan) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setBusy(true);
    try {
      const next = await confirmSongFile(file.id, plan);
      qc.setQueryData(key, next);
      toast.success("Confirmed. This file stays on the radio.");
      await Promise.all([qc.invalidateQueries({ queryKey: radioKeys.all }), qc.invalidateQueries({ queryKey: songFileKeys.unconfirmed })]);
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="mt-4 flex max-w-xl flex-col gap-4 rounded-lg border border-warn/40 bg-ink-900 p-4">
      <div>
        <p className="text-sm font-semibold text-fg">Confirm this file to keep it on the radio</p>
        <p className="mt-1 text-sm text-fg-muted">
          {file.radio_grace_until
            ? `Until ${formatDate(file.radio_grace_until)} it keeps playing while it waits. After that it only plays on ONUS Radio and in the car app once you confirm it.`
            : "It only plays on ONUS Radio and in the car app once you confirm it."}
        </p>
      </div>
      <RightsCheck
        checked={rights}
        onChange={(v) => {
          setRights(v);
          if (v) setRightsError(undefined);
        }}
        error={rightsError}
      />
      <PlanPicker
        value={plan}
        onChange={(v) => {
          setPlan(v);
          setPlanError(undefined);
        }}
        error={planError}
      />
      <FormError message={error} />
      <div>
        <Button type="submit" size="sm" loading={busy}>
          Confirm
        </Button>
      </div>
    </form>
  );
}
