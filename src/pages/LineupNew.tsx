import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { createLineup, lineupKeys } from "../lib/features/lineups";
import { SUNO_SONG_LINK_ERROR, SUNO_SONG_URL } from "../lib/features/shared";
import { hasShortLink } from "../lib/features/new/sunoLink";
import { settleSunoLink } from "../lib/features/sunoLink";
import { friendlyError } from "../lib/errors";
import { PageHeader } from "../components/Cards";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, focusFirstInvalid } from "../components/Field";
import { SunoLinkField } from "../components/SunoLinkField";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { CoverPlate } from "../components/CoverPlate";
import { sunoSeed } from "../lib/suno";
import { useToast } from "../components/Toast";
import { Button } from "../components/ui";
import { IDEAS_C_LIMITS as L, isDuplicate, localInputToIso } from "../components/ideasC/common";

interface TakeDraft {
  url: string;
  label: string;
}
interface Form {
  title: string;
  prompt: string;
  takes: TakeDraft[];
  closesAt: string;
}
interface Errors {
  title?: string;
  prompt?: string;
  takes?: Array<string | undefined>;
  closesAt?: string;
}

const EMPTY: Form = { title: "", prompt: "", takes: [{ url: "", label: "" }, { url: "", label: "" }], closesAt: "" };

export default function LineupNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV, draft] = useDraft<Form>("lineup-new", EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setTake = (i: number, patch: Partial<TakeDraft>) => setV((p) => ({ ...p, takes: p.takes.map((t, idx) => (idx === i ? { ...t, ...patch } : t)) }));
  const addTake = () => setV((p) => (p.takes.length >= 4 ? p : { ...p, takes: [...p.takes, { url: "", label: "" }] }));
  // Removing a take you filled in can be undone, so nothing typed is lost by a slip.
  const removeTake = (i: number) => {
    if (v.takes.length <= 2) return;
    const removed = v.takes[i]!;
    setV((p) => ({ ...p, takes: p.takes.filter((_, idx) => idx !== i) }));
    setErrors((e) => ({ ...e, takes: undefined }));
    if (removed.url.trim() || removed.label.trim())
      toast.success(`Take ${i + 1} removed.`, {
        label: "Undo",
        onClick: () => setV((p) => (p.takes.length >= 4 ? p : { ...p, takes: [...p.takes.slice(0, i), removed, ...p.takes.slice(i)] })),
      });
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: Errors = {};
    const title = v.title.trim();
    if (title.length < L.title.min) next.title = "Write a title of at least 3 characters.";
    if (!v.prompt.trim()) next.prompt = "Paste the prompt you used for these takes.";
    const seen = new Set<string>();
    const short = v.takes.some((t) => hasShortLink(t.url));
    if (short) setBusy(true);
    const links = await Promise.all(v.takes.map((t) => settleSunoLink(t.url)));
    if (short) setBusy(false);
    const takeErrors = links.map(({ url, error }) => {
      if (!url) return "Paste the Suno song link for this take.";
      if (!SUNO_SONG_URL.test(url)) return error ?? SUNO_SONG_LINK_ERROR;
      const key = url.toLowerCase().replace("://www.", "://");
      if (seen.has(key)) return "This link is already in the lineup. Each take needs its own link.";
      seen.add(key);
      return undefined;
    });
    if (takeErrors.some(Boolean)) next.takes = takeErrors;
    const closesIso = localInputToIso(v.closesAt);
    if (v.closesAt && (!closesIso || new Date(closesIso).getTime() <= Date.now())) next.closesAt = "Pick a time in the future, or leave it empty.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    try {
      const lineup = await createLineup(user!.id, {
        title,
        prompt: v.prompt,
        closesAt: closesIso,
        takes: v.takes.map((t, i) => ({ sunoUrl: links[i]!.url, label: t.label })),
      });
      draft.clear();
      await qc.invalidateQueries({ queryKey: lineupKeys.all });
      navigate(`/lineups/${lineup.id}`);
    } catch (err) {
      setServerError(isDuplicate(err) ? "Two takes use the same link. Each take needs its own link." : friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Breadcrumbs trail={[{ to: "/play", label: "Play" }, { to: "/lineups", label: "Take Lineups" }]} current="New lineup" />
        <div className="mt-6">
          <PageHeader
            eyebrow="Take Lineup"
            title="Start a lineup"
            description="Add 2 to 4 takes you made from the same prompt. Listeners hear them as Take A, B, C and D in a shuffled order and vote for the keeper. You close the lineup when you are ready."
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
              onChange={(e) => setV((p) => ({ ...p, title: e.target.value }))}
              maxLength={L.title.max}
              showCount
              placeholder="Which take of Porch Light should I keep?"
              hint="One line that tells listeners what they are choosing."
              error={errors.title}
            />
            <TextArea
              label="The prompt"
              rows={4}
              value={v.prompt}
              onChange={(e) => setV((p) => ({ ...p, prompt: e.target.value }))}
              maxLength={L.prompt.max}
              showCount
              hint="The style and lyrics prompt you gave Suno. Everyone can read it."
              error={errors.prompt}
            />
          </section>

          <section className="card space-y-6 p-6 sm:p-8" aria-labelledby="takes-h">
            <div>
              <h2 id="takes-h" className="text-lg font-[750]">
                Your takes
              </h2>
              <p className="mt-1 text-sm text-fg-muted">
                Paste the Suno song link for each take. The name you give a take stays private until you close the lineup, so it does not sway anyone.
              </p>
            </div>
            {v.takes.map((t, i) => (
              <fieldset key={i} className="space-y-4 rounded-card border border-ink-600 p-4">
                <legend className="px-1 text-sm font-semibold text-fg">Take {i + 1}</legend>
                <SunoLinkField
                  label="Suno song link"
                  value={t.url}
                  onChange={(url) => {
                    setTake(i, { url });
                    setErrors((x) => (x.takes?.[i] ? { ...x, takes: x.takes.map((m, n) => (n === i ? undefined : m)) } : x));
                  }}
                  error={errors.takes?.[i]}
                />
                <TextField
                  label="Your name for this take"
                  optional
                  value={t.label}
                  onChange={(e) => setTake(i, { label: e.target.value })}
                  maxLength={L.takeLabel.max}
                  hint="Only you see this until the lineup closes."
                />
                {v.takes.length > 2 && (
                  <Button variant="ghost" size="sm" onClick={() => removeTake(i)}>
                    <Trash2 className="h-4 w-4" aria-hidden /> Remove take {i + 1}
                  </Button>
                )}
              </fieldset>
            ))}
            <ListenerPreview urls={v.takes.map((t) => t.url.trim()).filter((u) => SUNO_SONG_URL.test(u))} />
            {v.takes.length < 4 ? (
              <Button variant="secondary" onClick={addTake}>
                <Plus className="h-4 w-4" aria-hidden /> Add another take
              </Button>
            ) : (
              <p className="text-sm text-fg-muted">4 takes is the most a lineup can hold.</p>
            )}
          </section>

          <section className="card space-y-6 p-6 sm:p-8">
            <TextField
              label="Stop voting at"
              type="datetime-local"
              optional
              value={v.closesAt}
              onChange={(e) => setV((p) => ({ ...p, closesAt: e.target.value }))}
              hint="After this time nobody can vote. Leave it empty to keep voting open until you close the lineup."
              error={errors.closesAt}
            />
          </section>

          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" size="lg" onClick={() => navigate("/lineups")}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              Start the lineup
            </Button>
          </div>
          <p className="text-sm text-fg-muted">What happens next: your lineup opens for votes right away. You can see how many people voted, but not who they picked, until you close it.</p>
        </form>
      </div>
    </div>
  );
}

/**
 * What listeners will see: lettered takes with plates and no names. Shown once a link is valid.
 * Only the creator sees this page, so the plates here come from the pasted Suno links; the live
 * lineup draws each take's plate from the take's own id.
 */
function ListenerPreview({ urls }: { urls: string[] }) {
  if (urls.length === 0) return null;
  return (
    <section aria-labelledby="preview-h" className="rounded-card border border-ink-600 bg-ink-900 p-4">
      <h3 id="preview-h" className="label">
        Listener preview
      </h3>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-3">
        {urls.map((u, i) => (
          <li key={`${i}-${u}`} className="flex items-center gap-2.5">
            <CoverPlate seed={sunoSeed(u)} className="h-12 w-12" />
            <span className="text-sm font-semibold text-fg">Take {String.fromCharCode(65 + i)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-fg-muted">Listeners see letters and plates, never your names, in a shuffled order. Each take gets its own plate when the lineup starts.</p>
    </section>
  );
}
