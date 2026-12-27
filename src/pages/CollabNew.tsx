import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT } from "../lib/selects";
import { friendlyError } from "../lib/errors";
import { GENRE_PRESETS, LIMITS, LOOKING_FOR } from "../lib/constants";
import { isSunoUrl } from "../lib/suno";
import { settleSunoLink } from "../lib/features/sunoLink";
import { SunoLinkField } from "../components/SunoLinkField";
import type { CollabCredit, CollabScope } from "../lib/types";
import { COLLAB_CREDITS, COLLAB_LIMITS, COLLAB_SCOPES, createLookingForPost, updateLookingForPost, type LookingForPost } from "../lib/features/collabFinding";
import { PageHeader } from "../components/Cards";
import { ChipInput } from "../components/ChipInput";
import { RadioRow, RoleChips, ToolChips } from "../components/CollabFinding";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, Toggle, focusFirstInvalid } from "../components/Field";
import { SongPicker } from "../components/SongPicker";
import { ErrorState, PageLoading } from "../components/States";
import { Button } from "../components/ui";

interface FormValues {
  title: string;
  description: string;
  lookingFor: string[];
  genres: string[];
  sunoUrl: string;
  rolesWanted: string[];
  remoteOk: boolean;
  city: string;
  scope: CollabScope | "";
  credit: CollabCredit | "";
  tools: string[];
  songId: string;
}

const EMPTY: FormValues = {
  title: "",
  description: "",
  lookingFor: [],
  genres: [],
  sunoUrl: "",
  rolesWanted: [],
  remoteOk: true,
  city: "",
  scope: "",
  credit: "credit_only",
  tools: [],
  songId: "",
};

function fromPost(p: LookingForPost): FormValues {
  return {
    title: p.title,
    description: p.description,
    lookingFor: p.looking_for ?? [],
    genres: p.genres ?? [],
    sunoUrl: p.suno_url ?? "",
    rolesWanted: p.roles_wanted ?? [],
    remoteOk: p.remote_ok ?? true,
    city: p.city ?? "",
    scope: p.scope ?? "",
    credit: p.credit ?? "",
    tools: p.tools ?? [],
    songId: p.song_id ?? "",
  };
}

/** /collabs/new, and /collabs/:id/edit for the author. */
export default function CollabNew() {
  const { id } = useParams();
  const { user } = useAuth();
  const editing = Boolean(id);
  const postQ = useQuery({
    queryKey: ["collab", id],
    enabled: editing,
    queryFn: async () => {
      const { data, error } = await supabase.from("collab_posts").select(COLLAB_SELECT).eq("id", id!).maybeSingle();
      if (error) throw error;
      return data as LookingForPost | null;
    },
  });
  if (!editing) return <CollabForm initial={EMPTY} />;
  if (postQ.isLoading) return <PageLoading />;
  if (postQ.isError || !postQ.data || postQ.data.author_id !== user?.id)
    return (
      <div className="container-onus py-16">
        <ErrorState error={postQ.error ?? new Error("Only the person who posted this collab can edit it.")} />
      </div>
    );
  return <CollabForm initial={fromPost(postQ.data)} editId={postQ.data.id} />;
}

function CollabForm({ initial, editId }: { initial: FormValues; editId?: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [v, setV, draft] = useDraft<FormValues>(editId ? null : "collab-v2", initial);
  const set = <K extends keyof FormValues>(k: K) => (x: FormValues[K]) => setV((p) => ({ ...p, [k]: x }));
  const [errors, setErrors] = useState<Partial<Record<"title" | "description" | "roles" | "sunoUrl" | "city", string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(initial.lookingFor.length > 0 || Boolean(initial.sunoUrl));
  useEffect(() => {
    if (v.lookingFor.length || v.sunoUrl) setMore(true);
  }, [v.lookingFor.length, v.sunoUrl]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const t = v.title.trim();
    const d = v.description.trim();
    const s = (await settleSunoLink(v.sunoUrl, setBusy)).url;
    if (t.length < LIMITS.collabTitle.min) next.title = "Give it a title of at least 3 characters.";
    if (d.length < LIMITS.collabDescription.min) next.description = "Describe the project, at least 10 characters.";
    if (v.rolesWanted.length === 0) next.roles = "Pick at least one role you need, like Vocalist or Producer.";
    if (!v.remoteOk && !v.city.trim()) next.city = "Say which city, or switch Remote is fine back on.";
    if (s && !isSunoUrl(s)) next.sunoUrl = "Use a link that starts with https://suno.com/";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const input = {
      title: t,
      description: d,
      lookingFor: v.lookingFor,
      genres: v.genres,
      sunoUrl: s || null,
      rolesWanted: v.rolesWanted,
      remoteOk: v.remoteOk,
      city: v.remoteOk ? null : v.city,
      scope: v.scope || null,
      credit: v.credit || null,
      tools: v.tools,
      songId: v.songId || null,
    };
    try {
      let postId = editId;
      if (editId) await updateLookingForPost(editId, input);
      else postId = (await createLookingForPost(user!.id, input)).id;
      draft.clear();
      await qc.invalidateQueries({ queryKey: ["collabs"] });
      await qc.invalidateQueries({ queryKey: ["collab", postId] });
      await qc.invalidateQueries({ queryKey: ["landing"] });
      navigate(`/collabs/${postId}`);
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          eyebrow={editId ? "Edit collab" : "New collab"}
          title={editId ? "Edit your collab" : "Start a collab"}
          description="A collab (short for collaboration) is a call for help on a track. Say which roles you need. People who fit can reply, and you can ask everyone who matches at once."
        />
        <form onSubmit={submit} noValidate className="card mt-10 space-y-7 p-6 sm:p-8">
          <div className="space-y-3">
            <RequiredNote />
            {!editId && <DraftNote draft={draft} />}
          </div>
          <TextField
            label="Title"
            value={v.title}
            onChange={(e) => set("title")(e.target.value)}
            maxLength={LIMITS.collabTitle.max}
            showCount
            placeholder="Need a soulful hook for a lo-fi breakup track"
            error={errors.title}
          />
          <TextArea
            label="Description"
            value={v.description}
            onChange={(e) => set("description")(e.target.value)}
            maxLength={LIMITS.collabDescription.max}
            showCount
            rows={6}
            placeholder="Where the track is now, what you have in mind, and how you would like to work together."
            error={errors.description}
          />
          <RoleChips value={v.rolesWanted} onChange={set("rolesWanted")} label="Roles you need" hint="Pick up to 6. People search by these." error={errors.roles} />
          <div className="space-y-3">
            <Toggle checked={v.remoteOk} onChange={set("remoteOk")} label="Remote is fine" description="Turn off if you need someone in the same city." />
            {!v.remoteOk && (
              <TextField label="City" value={v.city} onChange={(e) => set("city")(e.target.value)} maxLength={COLLAB_LIMITS.city} placeholder="Birmingham, AL" error={errors.city} />
            )}
          </div>
          <RadioRow<CollabScope> label="How big is it?" value={v.scope} onChange={set("scope")} options={COLLAB_SCOPES} />
          <RadioRow<CollabCredit>
            label="How you'll thank people"
            value={v.credit}
            onChange={set("credit")}
            options={COLLAB_CREDITS}
            hint="ONUS has no payments between people. Accepted takes in a room give credit on your song."
          />
          <ChipInput label="Genres" optional value={v.genres} onChange={set("genres")} presets={GENRE_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
          <ToolChips value={v.tools} onChange={set("tools")} label="Tools you use" hint="The AI music tools on this project, if any." />
          <SongPicker value={v.songId} onChange={set("songId")} label="Link one of your songs" />
          {more ? (
            <div className="space-y-7 rounded-card border border-ink-600 p-4">
              <p className="label">More details</p>
              <ChipInput
                label="Also looking for"
                optional
                value={v.lookingFor}
                onChange={set("lookingFor")}
                presets={LOOKING_FOR}
                max={LOOKING_FOR.length}
                allowCustom={false}
                hint="The older quick tags. Roles above are what people search by."
              />
              <SunoLinkField
                label="Suno link to your work in progress"
                optional
                anyLink
                value={v.sunoUrl}
                onChange={(x) => {
                  set("sunoUrl")(x);
                  setErrors((p) => ({ ...p, sunoUrl: undefined }));
                }}
                error={errors.sunoUrl}
              />
            </div>
          ) : (
            <button type="button" className="link text-sm" onClick={() => setMore(true)}>
              More details (quick tags, a Suno link)
            </button>
          )}
          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-6 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              {editId ? "Save changes" : "Post collab"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
