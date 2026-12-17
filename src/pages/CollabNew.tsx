import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { GENRE_PRESETS, LIMITS, LOOKING_FOR } from "../lib/constants";
import { isSunoUrl } from "../lib/suno";
import { PageHeader } from "../components/Cards";
import { ChipInput } from "../components/ChipInput";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, focusFirstInvalid } from "../components/Field";
import { Button } from "../components/ui";

export default function CollabNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [v, setV, draft] = useDraft("collab", { title: "", description: "", lookingFor: [] as string[], genres: [] as string[], sunoUrl: "" });
  const { title, description, lookingFor, genres, sunoUrl } = v;
  const setTitle = (x: string) => setV((p) => ({ ...p, title: x }));
  const setDescription = (x: string) => setV((p) => ({ ...p, description: x }));
  const setLookingFor = (x: string[]) => setV((p) => ({ ...p, lookingFor: x }));
  const setGenres = (x: string[]) => setV((p) => ({ ...p, genres: x }));
  const setSunoUrl = (x: string) => setV((p) => ({ ...p, sunoUrl: x }));
  const [errors, setErrors] = useState<{ title?: string; description?: string; lookingFor?: string; sunoUrl?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const t = title.trim();
    const d = description.trim();
    const s = sunoUrl.trim();
    if (t.length < LIMITS.collabTitle.min) next.title = "Give it a title of at least 3 characters.";
    if (d.length < LIMITS.collabDescription.min) next.description = "Describe the project, at least 10 characters.";
    if (lookingFor.length === 0) next.lookingFor = "Pick at least one thing you need help with, like Vocals or Lyrics.";
    if (s && !isSunoUrl(s)) next.sunoUrl = "Use a link that starts with https://suno.com/";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const { data, error } = await supabase
      .from("collab_posts")
      .insert({ author_id: user!.id, title: t, description: d, looking_for: lookingFor, genres, suno_url: s || null })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      setServerError(friendlyError(error));
      return;
    }
    draft.clear();
    await qc.invalidateQueries({ queryKey: ["collabs"] });
    await qc.invalidateQueries({ queryKey: ["landing"] });
    navigate(`/collabs/${(data as { id: string }).id}`);
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          eyebrow="New collab"
          title="Start a collab"
          description="A collab (short for collaboration) is a call for help on a track. Say what your track needs. Other creators reply with their ideas and Suno links, and you message the ones you like."
        />
        <form onSubmit={submit} noValidate className="card mt-10 space-y-7 p-6 sm:p-8">
          <div className="space-y-3">
            <RequiredNote />
            <DraftNote draft={draft} />
          </div>
          <TextField
            label="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={LIMITS.collabTitle.max}
            showCount
            placeholder="Need a soulful hook for a lo-fi breakup track"
            error={errors.title}
          />
          <TextArea
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={LIMITS.collabDescription.max}
            showCount
            rows={6}
            placeholder="Where the track is now, what you have in mind, how you would like to work together and credit each other."
            error={errors.description}
          />
          <div>
            <ChipInput
              label="Looking for"
              value={lookingFor}
              onChange={setLookingFor}
              presets={LOOKING_FOR}
              max={LOOKING_FOR.length}
              allowCustom={false}
              hint="Pick one or more. These help the right people find your post."
              error={errors.lookingFor}
            />
          </div>
          <ChipInput label="Genres" optional value={genres} onChange={setGenres} presets={GENRE_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
          <TextField
            label="Suno link to your work in progress"
            optional
            type="url"
            value={sunoUrl}
            onChange={(e) => setSunoUrl(e.target.value)}
            placeholder="https://suno.com/song/..."
            hint="A link to the track as it is now, so people can hear it before they reply."
            error={errors.sunoUrl}
          />
          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-6 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              Post collab
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
