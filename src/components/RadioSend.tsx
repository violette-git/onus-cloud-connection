/**
 * Late Night Radio: a creator sends one of their ONUS songs to the station as the audio file they
 * downloaded from their own Suno account, and sees (and can take off) the songs they already sent.
 */
import { useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Trash2, Upload } from "lucide-react";
import {
  RADIO_DAILY_UPLOADS,
  checkRadioFile,
  clockText,
  listMyRadioTracks,
  measureDuration,
  radioKeys,
  removeRadioTrack,
  trackSong,
  uploadRadioTrack,
  type MyRadioTrack,
} from "../lib/features/radio";
import { friendlyError } from "../lib/errors";
import { ConfirmDialog } from "./Dialog";
import { FormError, focusFirstInvalid } from "./Field";
import { SongPicker } from "./SongPicker";
import { LyricsField } from "./LyricsField";
import { useMySongs } from "../hooks/useSocial";
import { getSongLyrics, saveSongLyrics, sunoClipId } from "../lib/features/lyrics";
import { useToast } from "./Toast";
import { Button, cx } from "./ui";

export function RadioSendForm({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const fileId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [songId, setSongId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errors, setErrors] = useState<{ song?: string; file?: string; rights?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState("");
  const mySongs = useMySongs();
  const picked = (mySongs.data ?? []).find((s) => s.id === songId) ?? null;
  const clipId = picked ? sunoClipId(picked) : null;

  // When a song is picked, start from lyrics already saved on ONUS; the Suno page fills the rest.
  const pickSong = async (id: string) => {
    setSongId(id);
    setLyrics("");
    if (!id) return;
    try {
      const saved = await getSongLyrics(id);
      if (saved?.lyrics) setLyrics(saved.lyrics);
    } catch {
      /* fall back to the Suno page */
    }
  };

  const pick = async (f: File | null) => {
    setFile(f);
    setSeconds(null);
    setServerError(null);
    if (!f) return;
    setMeasuring(true);
    const s = await measureDuration(f);
    setMeasuring(false);
    setSeconds(s);
    setErrors((e) => ({ ...e, file: checkRadioFile(f, s) ?? undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!songId) next.song = "Pick the ONUS song this file is.";
    if (!file) next.file = "Choose the audio file you downloaded from Suno.";
    else {
      const problem = checkRadioFile(file, seconds);
      if (problem) next.file = problem;
    }
    if (!rights) next.rights = "Tick the box to confirm the song is yours to share.";
    setErrors(next);
    setServerError(null);
    if (Object.keys(next).length) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      // Radio songs always share their lyrics (the hosts may riff on them).
      await saveSongLyrics(songId, lyrics, true);
      await uploadRadioTrack({ songId, file: file!, durationMs: seconds ? seconds * 1000 : null, onProgress: setProgress });
      toast.success("Sent. Your song is on the station now, and it will come round in the shuffle.");
      setSongId("");
      setLyrics("");
      setFile(null);
      setSeconds(null);
      setRights(false);
      if (fileRef.current) fileRef.current.value = "";
      await Promise.all([qc.invalidateQueries({ queryKey: radioKeys.mine(uid) }), qc.invalidateQueries({ queryKey: radioKeys.now })]);
    } catch (err) {
      setServerError(friendlyError(err, "ONUS could not add the song just now. Try again in a minute."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5">
      <SongPicker value={songId} onChange={(v) => void pickSong(v)} label="Which of your ONUS songs is it?" required error={errors.song} />
      {songId ? (
        <div>
          <LyricsField key={songId} clipId={clipId} value={lyrics} onChange={setLyrics} />
          <p className="mt-2 text-sm text-fg-muted">
            Songs on the radio always share their lyrics. The radio hosts may riff on them between songs, and they never read more than a few words on air.
          </p>
        </div>
      ) : null}
      <div>
        <label htmlFor={fileId} className="field-label">
          The song's audio file
        </label>
        <input
          ref={fileRef}
          id={fileId}
          type="file"
          accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a"
          onChange={(e) => void pick(e.target.files?.[0] ?? null)}
          aria-describedby={`${fileId}-hint${errors.file ? ` ${fileId}-error` : ""}`}
          aria-invalid={errors.file ? true : undefined}
          aria-required
          className="input h-auto py-2.5 file:mr-3 file:rounded-sm file:border-0 file:bg-paper file:px-3 file:py-1.5 file:font-mono file:text-xs file:font-semibold file:uppercase file:text-accent-fg"
        />
        <p id={`${fileId}-hint`} className="field-hint">
          An mp3 or m4a, up to 20 MB, 30 seconds to 10 minutes long. On Suno, open your song's menu, choose Download, then MP3 Audio.
          {measuring ? " Checking the length..." : file && seconds ? ` This file plays for ${clockText(seconds)}.` : ""}
        </p>
        {errors.file ? (
          <p id={`${fileId}-error`} className="field-error flex items-start gap-1.5" role="alert">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{errors.file}</span>
          </p>
        ) : null}
      </div>
      <div>
        <label className="flex min-h-[28px] cursor-pointer items-start gap-3 text-sm text-fg-soft">
          <input
            type="checkbox"
            checked={rights}
            onChange={(e) => {
              setRights(e.target.checked);
              if (e.target.checked) setErrors((x) => ({ ...x, rights: undefined }));
            }}
            aria-invalid={errors.rights ? true : undefined}
            aria-required
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]"
          />
          <span>
            This song is mine to share on the radio
            <span className="block text-xs text-fg-muted">
              I made it on Suno on a paid plan, or it is otherwise mine to share, and it is not someone else's work. Anyone listening to ONUS Late Night Radio can hear it.
            </span>
          </span>
        </label>
        {errors.rights ? (
          <p className="field-error mt-1 flex items-start gap-1.5" role="alert">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{errors.rights}</span>
          </p>
        ) : null}
      </div>
      <FormError message={serverError} />
      {busy && (
        <div>
          <label className="field-label" htmlFor={`${fileId}-progress`}>
            Sending {Math.round(progress * 100)}%
          </label>
          <progress id={`${fileId}-progress`} value={Math.round(progress * 100)} max={100} className="radio-progress h-2 w-full" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy} disabled={measuring}>
          <Upload className="h-4 w-4" aria-hidden /> Send to the radio
        </Button>
        <p className="text-sm text-fg-muted">Up to {RADIO_DAILY_UPLOADS} songs a day.</p>
      </div>
    </form>
  );
}

const STATUS_WORDS: Record<MyRadioTrack["status"], string> = {
  active: "On the station",
  hidden: "Off the air for review",
  removed: "Removed",
};

export function MyRadioTracks({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const mine = useQuery({ queryKey: radioKeys.mine(uid), queryFn: () => listMyRadioTracks(uid) });
  const [confirm, setConfirm] = useState<MyRadioTrack | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = mine.data ?? [];
  if (mine.isError || list.length === 0) return null;

  const remove = async () => {
    if (!confirm) return;
    setBusy(true);
    setError(null);
    try {
      await removeRadioTrack(confirm.id);
      toast.success("Taken off the radio. The file is deleted.");
      setConfirm(null);
      await Promise.all([qc.invalidateQueries({ queryKey: radioKeys.mine(uid) }), qc.invalidateQueries({ queryKey: radioKeys.now })]);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="radio-mine-h" className="mt-10">
      <h3 id="radio-mine-h" className="text-lg font-[750]">
        Your songs on the radio
      </h3>
      <ul className="mt-3 divide-y divide-ink-600 border-y border-ink-600">
        {list.map((t) => {
          const song = trackSong(t);
          return (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1">
                {song ? (
                  <Link to={`/songs/${song.id}`} className="link font-semibold">
                    {song.title}
                  </Link>
                ) : (
                  <span className="font-semibold">A song</span>
                )}
                <p className={cx("mt-0.5 text-sm", t.status === "hidden" ? "text-warn" : "text-fg-muted")}>
                  {STATUS_WORDS[t.status]} · {clockText(t.duration_ms / 1000)}
                  {t.status === "hidden" ? ". Listeners reported it, so it waits for review." : ""}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setConfirm(t)} aria-label={`Take ${song?.title ?? "this song"} off the radio`}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Take off the radio
              </Button>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => {
          setConfirm(null);
          setError(null);
        }}
        onConfirm={remove}
        danger
        loading={busy}
        error={error}
        title="Take this song off the radio?"
        description="It stops playing at once and the audio file you sent is deleted. You can send it again later."
        confirmLabel="Take it off"
      />
    </section>
  );
}
