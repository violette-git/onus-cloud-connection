import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { parseSunoUrl } from "../lib/suno";
import { PageHeader } from "../components/Cards";
import { DraftNote, FormError, RequiredNote, TextField, Toggle, focusFirstInvalid } from "../components/Field";
import { HostsLyricsCheck, LyricsField } from "../components/LyricsField";
import { StyleField } from "../components/StyleField";
import { pickGenres } from "../lib/genres";
import { GENRE_PRESETS } from "../lib/constants";
import { saveSongLyrics } from "../lib/features/lyrics";
import { SongDetailsFields, validateSongFields, type SongFields } from "../components/SongForm";
import { SunoEmbed } from "../components/SunoEmbed";
import { Button } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";

/** Only full song links carry the song id that the database and the player need. */
function songIdFromUrl(value: string): string | null {
  const parsed = parseSunoUrl(value);
  return parsed?.kind === "song" ? parsed.id : null;
}

export default function SongNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm, draft] = useDraft<{ url: string; fields: SongFields; lyrics?: string; shareLyrics?: boolean; hostsMayUse?: boolean; style?: string }>("song", {
    url: "",
    fields: { title: "", description: "", genres: [] },
    lyrics: "",
    shareLyrics: true,
    hostsMayUse: false,
    style: "",
  });
  const { url, fields } = form;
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
  const setUrl = (u: string) => setForm((f) => ({ ...f, url: u }));
  const setFields = (next: SongFields) => setForm((f) => ({ ...f, fields: next }));
  const [errors, setErrors] = useState<{ url?: string; title?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const songId = songIdFromUrl(url);
  const short = parseSunoUrl(url)?.kind === "short";

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = { ...validateSongFields(fields) };
    if (!url.trim()) next.url = "Paste the link to your song on Suno.";
    else if (!songId)
      next.url = short
        ? "Short links do not include the song id. Open the link, then copy the full song link from the address bar."
        : "Use a song link like https://suno.com/song/... from Share > Copy link.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const { data, error } = await supabase
      .from("songs")
      .insert({
        owner_id: user!.id,
        // Canonical form: the database reads the song id from this URL.
        suno_url: `https://suno.com/song/${songId}`,
        title: fields.title.trim(),
        description: fields.description.trim() || null,
        genres: fields.genres,
        style: style.trim() || null,
      })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      if (error?.code === "23505") setErrors({ url: "You already added this song to ONUS." });
      else setServerError(friendlyError(error));
      return;
    }
    const newId = (data as { id: string }).id;
    // Lyrics are saved after the song row exists. A failure here does not undo the song.
    try {
      if (lyrics.trim() || !shareLyrics) await saveSongLyrics(newId, lyrics, shareLyrics, hostsMayUse && Boolean(lyrics.trim()));
    } catch {
      /* the song is posted; lyrics can be added from the song page later */
    }
    draft.clear();
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["my-songs"] }),
      qc.invalidateQueries({ queryKey: ["profile-songs"] }),
      qc.invalidateQueries({ queryKey: ["explore"] }),
    ]);
    navigate(`/songs/${(data as { id: string }).id}`);
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Breadcrumbs trail={[{ to: "/explore", label: "Explore" }]} current="Add a song" />
        <div className="mt-6">
          <PageHeader eyebrow="Songs" title="Add a Suno song" description="Share a song you made on Suno. It plays on ONUS with the official Suno player." />
        </div>
        <form onSubmit={submit} noValidate className="mt-10 space-y-8">
          <div className="space-y-3">
            <RequiredNote />
            <DraftNote draft={draft} />
          </div>
          <section className="card space-y-6 p-6 sm:p-8">
            <TextField
              label="Suno song link"
              type="url"
              inputMode="url"
              autoComplete="off"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://suno.com/song/..."
              error={errors.url}
              hint="Only links to a song page work, the kind with a long id after /song/."
            />
            <div className="flex gap-3 rounded-lg border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />
              <p>
                Where to find it: in Suno, open your song, choose <span className="font-medium text-fg-soft">Share</span>, then{" "}
                <span className="font-medium text-fg-soft">Copy link</span>. If you get a short suno.com/s/ link, open it in your browser and copy the full address
                instead.
              </p>
            </div>
            {songId && (
              <div>
                <p className="field-label">Preview</p>
                <SunoEmbed id={songId} url={`https://suno.com/song/${songId}`} title={fields.title || "Your song"} />
              </div>
            )}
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
          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" size="lg" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              Add song
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
