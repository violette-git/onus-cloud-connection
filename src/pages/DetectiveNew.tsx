import { useId, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Lock } from "lucide-react";
import { useDraft } from "../hooks/useDraft";
import { useMySongs } from "../hooks/useSocial";
import { createCase, detectiveKeys } from "../lib/features/detective";
import { SUNO_SONG_LINK_ERROR, SUNO_SONG_URL } from "../lib/features/shared";
import { settleSunoLink } from "../lib/features/sunoLink";
import { friendlyError } from "../lib/errors";
import { PageHeader } from "../components/Cards";
import { ChipInput } from "../components/ChipInput";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, focusFirstInvalid } from "../components/Field";
import { SunoLinkField } from "../components/SunoLinkField";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { Button, Chip } from "../components/ui";
import { IDEAS_C_LIMITS as L, STYLE_TAG_PRESETS, localInputToIso, localInputValue } from "../components/ideasC/common";

interface Form {
  title: string;
  source: "mine" | "link";
  songId: string;
  url: string;
  tags: string[];
  prompt: string;
  revealAt: string;
}
type Errors = Partial<Record<"title" | "songId" | "url" | "tags" | "revealAt", string>>;

export default function DetectiveNew() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const selectId = useId();
  const songs = useMySongs();
  const [v, setV, draft] = useDraft<Form>("case-new", { title: "", source: "mine", songId: "", url: "", tags: [], prompt: "", revealAt: localInputValue(3) });
  const set = <K extends keyof Form>(k: K, val: Form[K]) => setV((p) => ({ ...p, [k]: val }));
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mySongs = songs.data ?? [];

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: Errors = {};
    if (v.title.trim().length < L.title.min) next.title = "Write a title of at least 3 characters.";
    if (v.source === "mine" && !v.songId) next.songId = "Pick one of your songs, or choose Paste a Suno song link.";
    const link = v.source === "link" ? await settleSunoLink(v.url, setBusy) : null;
    if (link && !SUNO_SONG_URL.test(link.url)) next.url = link.url ? (link.error ?? SUNO_SONG_LINK_ERROR) : "Paste the Suno song link.";
    if (v.tags.length === 0) next.tags = "Add at least one real style tag. These are what players try to guess.";
    const revealIso = localInputToIso(v.revealAt);
    if (!revealIso) next.revealAt = "Pick a date and time for the reveal.";
    else if (new Date(revealIso).getTime() <= Date.now() + 5 * 60000) next.revealAt = "Pick a time at least a few minutes from now.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      const id = await createCase({
        title: v.title,
        revealAt: revealIso!,
        trueTags: v.tags,
        trueStylePrompt: v.prompt,
        songId: v.source === "mine" ? v.songId : null,
        sunoUrl: link?.url ?? null,
      });
      draft.clear();
      await qc.invalidateQueries({ queryKey: detectiveKeys.all });
      navigate(`/detective/${id}`);
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Breadcrumbs trail={[{ to: "/play", label: "Play" }, { to: "/detective", label: "Prompt Detective" }]} current="New case" />
        <div className="mt-6">
          <PageHeader
            eyebrow="Prompt Detective"
            title="Open a case"
            description="Share a song and keep its style prompt secret. Players guess the tags. At the reveal time everyone sees the real prompt and who guessed best."
          />
        </div>
        <form onSubmit={submit} noValidate className="mt-10 space-y-8">
          <div className="space-y-3">
            <RequiredNote />
            <DraftNote draft={draft} />
          </div>
          <section className="card space-y-6 p-6 sm:p-8">
            <TextField
              label="Title"
              value={v.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={L.title.max}
              showCount
              placeholder="Can you guess how I made this?"
              error={errors.title}
            />
            <fieldset>
              <legend className="field-label">Which song?</legend>
              <div className="flex flex-wrap gap-2">
                <Chip selected={v.source === "mine"} onClick={() => set("source", "mine")}>
                  One of my songs
                </Chip>
                <Chip selected={v.source === "link"} onClick={() => set("source", "link")}>
                  Paste a Suno song link
                </Chip>
              </div>
            </fieldset>
            {v.source === "mine" ? (
              <div>
                <label htmlFor={selectId} className="field-label">
                  Your song
                </label>
                <select
                  id={selectId}
                  className="input h-10 py-0"
                  value={v.songId}
                  onChange={(e) => set("songId", e.target.value)}
                  disabled={songs.isLoading || songs.isError}
                  aria-invalid={errors.songId ? true : undefined}
                  aria-describedby={`${selectId}-hint${errors.songId ? ` ${selectId}-error` : ""}`}
                >
                  <option value="">{songs.isLoading ? "Loading your songs..." : "Pick a song"}</option>
                  {mySongs.map((s) => {
                    const ok = !!s.suno_url && SUNO_SONG_URL.test(s.suno_url);
                    return (
                      <option key={s.id} value={s.id} disabled={!ok}>
                        {s.title}
                        {ok ? "" : s.suno_url ? " (its Suno link doesn't open a song)" : " (only Suno songs can be cases)"}
                      </option>
                    );
                  })}
                </select>
                <p id={`${selectId}-hint`} className="field-hint">
                  {songs.isError ? (
                    "Your songs could not be loaded. Choose Paste a Suno song link instead."
                  ) : mySongs.length === 0 && !songs.isLoading ? (
                    <>
                      You have not added any songs yet.{" "}
                      <Link to="/songs/new" className="link">
                        Add a Suno song
                      </Link>{" "}
                      or paste a link instead.
                    </>
                  ) : (
                    "Only songs you made with Suno can be cases."
                  )}
                </p>
                {errors.songId && (
                  <p id={`${selectId}-error`} className="field-error flex items-start gap-1.5" role="alert">
                    <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>{errors.songId}</span>
                  </p>
                )}
              </div>
            ) : (
              <SunoLinkField
                label="Suno song link"
                value={v.url}
                onChange={(url) => {
                  set("url", url);
                  setErrors((x) => ({ ...x, url: undefined }));
                }}
                error={errors.url}
              />
            )}
          </section>

          <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="secret-h">
            <div>
              <h2 id="secret-h" className="flex items-center gap-2 text-lg font-[750]">
                <Lock className="h-4 w-4 text-accent-text" aria-hidden /> The secret prompt
              </h2>
              <p className="mt-1 text-sm text-fg-muted">Only you can see this until the reveal. You can fix it until the first guess comes in.</p>
            </div>
            <ChipInput
              label="True style tags"
              value={v.tags}
              onChange={(t) => set("tags", t)}
              presets={STYLE_TAG_PRESETS}
              max={L.tags.max}
              maxLength={L.tags.length}
              hint="Pick or type each tag you really used. Players score one point for each one they match."
              error={errors.tags}
            />
            <TextArea
              label="Full style prompt"
              optional
              rows={3}
              value={v.prompt}
              onChange={(e) => set("prompt", e.target.value)}
              maxLength={L.prompt.max}
              showCount
              hint="The whole prompt as you typed it into Suno. Shown at the reveal. It is not scored."
            />
          </section>

          <section className="card space-y-6 p-6 sm:p-8">
            <TextField
              label="Reveal the answer at"
              type="datetime-local"
              value={v.revealAt}
              onChange={(e) => set("revealAt", e.target.value)}
              hint="Guessing stops at this time. You can also reveal early from the case page."
              error={errors.revealAt}
            />
          </section>

          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" size="lg" onClick={() => navigate("/detective")}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              Open the case
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
