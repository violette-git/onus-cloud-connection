import { useId, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { putDraft, useDraft } from "../hooks/useDraft";
import { friendlyError } from "../lib/errors";
import { PageHeader } from "../components/Cards";
import { DraftNote, FormError, RequiredNote, Toggle, focusFirstInvalid } from "../components/Field";
import { HostsLyricsCheck, LyricsField } from "../components/LyricsField";
import { StyleField } from "../components/StyleField";
import { pickGenres } from "../lib/genres";
import { GENRE_PRESETS } from "../lib/constants";
import { saveSongLyrics } from "../lib/features/lyrics";
import { SongDetailsFields, validateSongFields, type SongFields } from "../components/SongForm";
import { EMPTY_TOOL_FIELDS, HUMAN_MADE_NOTE, SongToolDetails, ToolPicker } from "../components/SongToolFields";
import {
  CheckRow,
  FileField,
  LICENSE_MISSING,
  PRO_MISSING,
  RIGHTS_MISSING,
  RightsCheck,
  SendProgress,
  StreamPermission,
  uploadNotes,
  useSongFileSender,
} from "../components/SongFile";
import { useToast } from "../components/Toast";
import { Button } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { FoundingLeft } from "../components/growth/Founding";
import { useMySongs } from "../hooks/useSocial";
import { checkRadioFile, fetchRadioStatus, radioKeys } from "../lib/features/radio";
import { songFileKeys, type ProGroup } from "../lib/features/songFile";
import {
  SongToolError,
  filePlanMissing,
  filePlanOptions,
  insertSongForTool,
  radioPreview,
  validateSongTool,
  type SongToolErrors,
  type SongToolFields,
} from "../lib/features/songTools";
import { settleSunoLink } from "../lib/features/sunoLink";
import { TOOLS, toolInfo, type ToolId } from "../lib/tools";

type Draft = {
  /** Suno link from drafts saved before the tool picker; read once into toolFields.sunoUrl. */
  url?: string;
  toolFields?: SongToolFields;
  fields: SongFields;
  lyrics?: string;
  shareLyrics?: boolean;
  hostsMayUse?: boolean;
  style?: string;
};

type FileErrors = { rights?: string; license?: string; pro?: string };

export default function SongNew() {
  const { user } = useAuth();
  const noSongsYet = useMySongs().data?.length === 0;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const progressId = useId();
  // This is the full form. /songs/new without a tool is the one box (AddSongs.tsx).
  // /songs/new?tool=treblo starts on that tool (a saved draft still wins).
  const [params] = useSearchParams();
  const asked = params.get("tool");
  // /songs/new?tool=human starts on Made by people (tool "other" with the Human-made label).
  const startHuman = asked === "human";
  const startTool: ToolId = startHuman ? "other" : TOOLS.some((t) => t.id === asked) ? (asked as ToolId) : "suno";
  const [form, setForm, draft] = useDraft<Draft>("song", {
    toolFields: { ...EMPTY_TOOL_FIELDS, tool: startTool, aiLevel: startHuman ? "no_ai" : null },
    fields: { title: "", description: "", genres: [] },
    lyrics: "",
    shareLyrics: true,
    hostsMayUse: false,
    style: "",
  });
  const { fields } = form;
  const tf: SongToolFields = form.toolFields ?? { ...EMPTY_TOOL_FIELDS, sunoUrl: form.url ?? "" };
  const setTf = (next: SongToolFields) => {
    if (next.sunoUrl !== tf.sunoUrl) setToolErrors((e) => (e.sunoUrl ? { ...e, sunoUrl: undefined } : e));
    setForm((f) => ({ ...f, toolFields: next }));
  };
  const pickTool = (tool: SongToolFields["tool"]) => {
    // Plans differ per tool; the link boxes keep what was typed in case the person switches back.
    // Leaving Made by people clears its Human-made label, so the new tool starts with no label.
    const wasHuman = tf.tool === "other" && tf.aiLevel === "no_ai";
    setTf({ ...tf, tool, madePlan: tf.tool === tool ? tf.madePlan : null, aiLevel: wasHuman ? null : tf.aiLevel });
    setToolErrors({});
  };
  const human = tf.tool === "other" && tf.aiLevel === "no_ai";
  const pickHuman = () => {
    setTf({ ...tf, tool: "other", madePlan: null, aiLevel: "no_ai" });
    setToolErrors({});
  };
  const info = toolInfo(tf.tool);
  const lyrics = form.lyrics ?? "";
  const shareLyrics = form.shareLyrics ?? true;
  const setLyrics = (l: string) => setForm((f) => ({ ...f, lyrics: l }));
  const style = form.style ?? "";
  const setStyle = (v: string) => setForm((f) => ({ ...f, style: v }));
  const hostsMayUse = form.hostsMayUse ?? false;
  const setHostsMayUse = (v: boolean) => setForm((f) => ({ ...f, hostsMayUse: v }));
  const suggestedGenres = pickGenres(style, GENRE_PRESETS);
  const showGenreSuggestion = suggestedGenres.length > 0 && fields.genres.length === 0;
  const setShareLyrics = (v: boolean) => setForm((f) => ({ ...f, shareLyrics: v }));
  const setFields = (next: SongFields) => setForm((f) => ({ ...f, fields: next }));
  const [errors, setErrors] = useState<{ title?: string }>({});
  const [toolErrors, setToolErrors] = useState<SongToolErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // The song file, for tools whose songs play from the artist's own file (not Suno, which uses its player, and not Udio).
  const takesFileHere = tf.tool !== "suno" && !info.linkOnly;
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000, enabled: takesFileHere });
  const sender = useSongFileSender();
  const [rights, setRights] = useState(false);
  const [license, setLicense] = useState(false);
  const [pro, setPro] = useState<ProGroup | null>(null);
  const [explicit, setExplicit] = useState(false);
  const [onRadioPick, setOnRadio] = useState(true);
  const [fileErrors, setFileErrors] = useState<FileErrors>({});
  const radioOk = radioPreview(tf).ok;
  const withFile = takesFileHere && Boolean(status.data?.uploads) && Boolean(sender.file);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next = validateSongFields(fields);
    const link = tf.tool === "suno" ? await settleSunoLink(tf.sunoUrl ?? "", setBusy) : null;
    const song = link ? { ...tf, sunoUrl: link.url } : tf;
    const tErr = validateSongTool(song, { requireAiLevel: true });
    if (link?.error) tErr.sunoUrl = link.error;
    const fErr: FileErrors = {};
    let badFile = false;
    if (withFile) {
      const problem = sender.file ? checkRadioFile(sender.file, sender.seconds) : null;
      if (problem) {
        sender.setFileError(problem);
        badFile = true;
      }
      if (!rights) fErr.rights = RIGHTS_MISSING;
      if (!license) fErr.license = LICENSE_MISSING;
      if (!pro) fErr.pro = PRO_MISSING;
      // The plan asked above is the one the file is confirmed on, so it must be one the tool lets you share.
      if (!tErr.madePlan && filePlanOptions(tf.tool).length && !filePlanOptions(tf.tool).some((p) => p.value === tf.madePlan))
        tErr.madePlan = filePlanMissing(tf.tool);
    }
    setErrors(next);
    setToolErrors(tErr);
    setFileErrors(fErr);
    if (Object.keys(next).length || Object.keys(tErr).length || Object.keys(fErr).length || badFile) {
      requestAnimationFrame(() => focusFirstInvalid(formEl));
      return;
    }
    setBusy(true);
    setServerError(null);
    let newId: string;
    try {
      newId = await insertSongForTool({ ownerId: user!.id, title: fields.title, description: fields.description, genres: fields.genres, style, ...song });
    } catch (err) {
      setBusy(false);
      if (err instanceof SongToolError) setToolErrors(err.errors);
      else if ((err as { code?: string })?.code === "23505") setToolErrors({ sunoUrl: "You already added this song to ONUS." });
      else setServerError(friendlyError(err));
      requestAnimationFrame(() => focusFirstInvalid(formEl));
      return;
    }
    // Lyrics are saved after the song row exists. A failure here does not undo the song, but the words are never lost.
    try {
      if (lyrics.trim() || !shareLyrics) await saveSongLyrics(newId, lyrics, shareLyrics, hostsMayUse && Boolean(lyrics.trim()));
    } catch {
      if (lyrics.trim()) {
        // The song page's own lyrics box opens with them.
        putDraft(user!.id, `lyrics:${newId}`, lyrics);
        toast.error("The song is posted, but its lyrics didn't save. They're kept on this device: press Add lyrics on this page to try again.");
      } else toast.error("The song is posted, but your lyrics choice didn't save. Set it on this page.");
    }
    let fileSent = false;
    if (withFile && pro) {
      try {
        const plan = filePlanOptions(tf.tool).length ? (tf.madePlan ?? null) : null;
        const sent = await sender.send(newId, explicit, radioOk && onRadioPick, plan, pro);
        fileSent = true;
        if (sent.note) toast.show(sent.note, "info");
        const notes = uploadNotes(sent);
        if (notes) toast.show(notes, "info");
      } catch (err) {
        toast.error(`The song is posted, but the file didn't go through: ${friendlyError(err)} Add it on the song page.`);
      }
    }
    setBusy(false);
    draft.clear();
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["my-songs"] }),
      qc.invalidateQueries({ queryKey: ["profile-songs"] }),
      qc.invalidateQueries({ queryKey: ["explore"] }),
      qc.invalidateQueries({ queryKey: songFileKeys.forSong(newId) }),
    ]);
    // Without a file yet, land on the song page's file box.
    navigate(`/songs/${newId}${takesFileHere && !fileSent ? "#song-file" : ""}`);
  };

  const fileLocked = busy || sender.busy;
  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Breadcrumbs trail={[{ to: "/songs/new", label: "Add songs" }]} current="Full form" />
        <div className="mt-6">
          <PageHeader
            eyebrow="Songs"
            title="Add a song"
            description="Share a song you made with Suno, Treblo, Google Flow Music, Eleven Music, Udio or another tool. Pick the tool first."
          />
        </div>
        <form onSubmit={submit} noValidate className="mt-10 space-y-8">
          <div className="space-y-3">
            <RequiredNote />
            <DraftNote draft={draft} />
          </div>
          <section className="card space-y-6 p-6 sm:p-8">
            <ToolPicker value={tf.tool} onChange={pickTool} error={toolErrors.tool} human={human} onHuman={pickHuman} />
          </section>
          <section className="card space-y-6 p-6 sm:p-8">
            <div>
              <h2 className="text-lg font-[750]">{human ? "Made by people" : `Made with ${info.label}`}</h2>
              <p className="mt-1 text-sm text-fg-muted">{human ? HUMAN_MADE_NOTE : info.rightsNote}</p>
            </div>
            <SongToolDetails value={tf} onChange={setTf} errors={toolErrors} />
          </section>
          <section className="card p-6 sm:p-8">
            <h2 className="mb-6 text-lg font-[750]">About the song</h2>
            <div className="space-y-6">
              <div>
                <StyleField value={style} onChange={setStyle} />
                {showGenreSuggestion ? (
                  <button
                    type="button"
                    onClick={() => setFields({ ...fields, genres: suggestedGenres })}
                    className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 text-sm text-accent-text hover:underline"
                  >
                    Use genres from the style: {suggestedGenres.join(", ")}
                  </button>
                ) : null}
              </div>
              <SongDetailsFields value={fields} onChange={setFields} errors={errors} />
            </div>
          </section>
          {takesFileHere ? (
            <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="new-file-h">
              <div>
                <h2 id="new-file-h" className="text-lg font-[750]">
                  The song's audio file
                </h2>
                <p className="mt-1 text-sm text-fg-muted">
                  {info.label} songs play on ONUS from your own file. Add it now, or later on the song page.
                </p>
              </div>
              {status.isLoading ? (
                <p className="text-sm text-fg-muted">Checking the file storage...</p>
              ) : !status.data?.uploads ? (
                <p className="text-sm text-fg-muted">Adding audio files opens when ONUS file storage is switched on. You can add the file on the song page then.</p>
              ) : (
                <>
                  <FileField sender={sender} tool={tf.tool} optional />
                  {sender.file ? (
                    <>
                      <RightsCheck
                        tool={tf.tool}
                        checked={rights}
                        onChange={(v) => {
                          setRights(v);
                          if (v) setFileErrors((x) => ({ ...x, rights: undefined }));
                        }}
                        error={fileErrors.rights}
                      />
                      {filePlanOptions(tf.tool).length ? (
                        <p className="text-sm text-fg-muted">The file is confirmed on the plan you picked above.</p>
                      ) : null}
                      <StreamPermission
                        checked={license}
                        onChecked={(v) => {
                          setLicense(v);
                          if (v) setFileErrors((x) => ({ ...x, license: undefined }));
                        }}
                        checkError={fileErrors.license}
                        pro={pro}
                        onPro={(v) => {
                          setPro(v);
                          setFileErrors((x) => ({ ...x, pro: undefined }));
                        }}
                        proError={fileErrors.pro}
                      />
                      <CheckRow checked={explicit} onChange={setExplicit} label="Explicit lyrics" hint="Shows an E next to the song, so listeners know before they press play." />
                      {radioOk ? (
                        <CheckRow
                          checked={onRadioPick}
                          onChange={setOnRadio}
                          label="Also play it on ONUS Radio"
                          hint="The station plays it for everyone who tunes in. You can turn this off later."
                        />
                      ) : null}
                    </>
                  ) : null}
                  <SendProgress phase={sender.phase} id={progressId} />
                </>
              )}
            </section>
          ) : null}
          <section className="card space-y-6 p-6 sm:p-8">
            <h2 className="text-lg font-[750]">Lyrics and sharing</h2>
            <LyricsField value={lyrics} onChange={setLyrics} />
            <Toggle
              checked={shareLyrics}
              onChange={setShareLyrics}
              label="Share my lyrics"
              description={shareLyrics ? "Anyone can read the lyrics on the song page." : "Only you can see the lyrics. You can turn this back on later."}
            />
            <HostsLyricsCheck checked={hostsMayUse} onChange={setHostsMayUse} />
          </section>
          {/* Down here by the button, so its line arriving never moves the form. */}
          {noSongsYet && <FoundingLeft />}
          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" size="lg" onClick={() => navigate(-1)} disabled={fileLocked}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={fileLocked} disabled={sender.measuring}>
              Add song
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
