/**
 * Late Night Radio: a creator sends one of their ONUS songs to the station as the audio file they
 * downloaded from their own Suno account, and sees the songs they already sent (and can take them off
 * the radio). Sending goes through song files: the file also lands on the song's page for the ONUS
 * app, with a smaller copy for phones and cars made on this device.
 */
import { useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RadioTower, Upload } from "lucide-react";
import { RADIO_DAILY_UPLOADS, checkRadioFile, clockText, listMyRadioTracks, radioKeys, trackSong, type MyRadioTrack } from "../lib/features/radio";
import { songFileKeys, updateSongFile } from "../lib/features/songFile";
import { friendlyError } from "../lib/errors";
import { ConfirmDialog } from "./Dialog";
import { FormError, focusFirstInvalid } from "./Field";
import { FileField, RightsCheck, SendProgress, useSongFileSender } from "./SongFile";
import { SongPicker } from "./SongPicker";
import { LyricsField } from "./LyricsField";
import { StyleField } from "./StyleField";
import { supabase } from "../lib/supabase";
import { GENRE_PRESETS } from "../lib/constants";
import { pickGenres } from "../lib/genres";
import { useMySongs } from "../hooks/useSocial";
import { getSongLyrics, saveSongLyrics, sunoClipId } from "../lib/features/lyrics";
import { useToast } from "./Toast";
import { Button, cx } from "./ui";

export function RadioSendForm({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const progressId = useId();
  const explicitId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const sender = useSongFileSender();
  const [songId, setSongId] = useState("");
  const [rights, setRights] = useState(false);
  const [explicit, setExplicit] = useState(false);
  const [errors, setErrors] = useState<{ song?: string; rights?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [lyrics, setLyrics] = useState("");
  const [style, setStyle] = useState("");
  const mySongs = useMySongs();
  const picked = (mySongs.data ?? []).find((s) => s.id === songId) ?? null;
  const clipId = picked ? sunoClipId(picked) : null;
  // A song with no style yet gets it from its Suno page here, saved with the song when it is sent.
  const needsStyle = Boolean(picked && !picked.style?.trim());

  // When a song is picked, start from lyrics already saved on ONUS; the Suno page fills the rest.
  const pickSong = async (id: string) => {
    setSongId(id);
    setLyrics("");
    setStyle("");
    if (!id) return;
    try {
      const saved = await getSongLyrics(id);
      if (saved?.lyrics) setLyrics(saved.lyrics);
    } catch {
      /* fall back to the Suno page */
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    let bad = false;
    if (!songId) next.song = "Pick the ONUS song this file is.";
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
    if (!rights) next.rights = "Tick the box to confirm the song is yours to share.";
    setErrors(next);
    setServerError(null);
    if (bad || Object.keys(next).length) {
      requestAnimationFrame(() => focusFirstInvalid(formRef.current));
      return;
    }
    try {
      // Radio songs always share their lyrics (the hosts may riff on them).
      await saveSongLyrics(songId, lyrics, true);
      if (needsStyle && style.trim()) {
        // Best effort: genres are set from the style only when the song has none.
        const patch: { style: string; genres?: string[] } = { style: style.trim() };
        if (!(picked?.genres?.length ?? 0)) {
          const g = pickGenres(style, GENRE_PRESETS);
          if (g.length) patch.genres = g;
        }
        await supabase.from("songs").update(patch).eq("id", songId).then(
          () => undefined,
          () => undefined,
        );
      }
      const { note } = await sender.send(songId, explicit, true);
      toast.success("Sent. Your song is on the station now, and it will come round in the shuffle.");
      if (note) toast.show(note, "info");
      const sent = songId;
      setSongId("");
      setLyrics("");
      setStyle("");
      setRights(false);
      setExplicit(false);
      sender.reset();
      await Promise.all([
        qc.invalidateQueries({ queryKey: radioKeys.mine(uid) }),
        qc.invalidateQueries({ queryKey: radioKeys.now }),
        qc.invalidateQueries({ queryKey: songFileKeys.forSong(sent) }),
        qc.invalidateQueries({ queryKey: ["my-songs"] }),
        qc.invalidateQueries({ queryKey: ["song", sent] }),
      ]);
    } catch (err) {
      setServerError(friendlyError(err, "ONUS could not add the song just now. Try again in a minute."));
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
          {needsStyle ? (
            <div className="mt-5">
              <StyleField key={songId} clipId={clipId} value={style} onChange={setStyle} />
            </div>
          ) : null}
        </div>
      ) : null}
      <FileField sender={sender} />
      <RightsCheck
        checked={rights}
        onChange={(v) => {
          setRights(v);
          if (v) setErrors((x) => ({ ...x, rights: undefined }));
        }}
        error={errors.rights}
      />
      <label htmlFor={explicitId} className="flex min-h-[28px] cursor-pointer items-start gap-3 text-sm text-fg-soft">
        <input id={explicitId} type="checkbox" checked={explicit} onChange={(e) => setExplicit(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]" />
        <span>
          <span className="font-medium text-fg">Explicit lyrics</span>
          <span className="mt-0.5 block text-xs text-fg-muted">Shows an E next to the song, so listeners know before they press play.</span>
        </span>
      </label>
      <FormError message={serverError} />
      <SendProgress phase={sender.phase} id={progressId} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={sender.busy} disabled={sender.measuring}>
          <Upload className="h-4 w-4" aria-hidden /> Send to the radio
        </Button>
        <p className="text-sm text-fg-muted">Up to {RADIO_DAILY_UPLOADS} song files a day.</p>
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
      await updateSongFile(confirm.id, { onRadio: false });
      toast.success("Taken off the radio. The file stays on the song's page for the ONUS app.");
      setConfirm(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: radioKeys.mine(uid) }),
        qc.invalidateQueries({ queryKey: radioKeys.now }),
        qc.invalidateQueries({ queryKey: songFileKeys.forSong(confirm.song_id) }),
      ]);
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
                <RadioTower className="h-3.5 w-3.5" aria-hidden /> Take off the radio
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
        description="It stops playing on the station at once. The audio file stays on the song's page, so it still plays in the ONUS app. You can remove the file there, or put it back on the radio."
        confirmLabel="Take it off"
      />
    </section>
  );
}
