import { useState, type FormEvent } from "react";
import { useDraft } from "../hooks/useDraft";
import { GENRE_PRESETS, LIMITS } from "../lib/constants";
import { todayISO } from "../lib/format";
import { REQUEST_RIGHTS_NOTE } from "../lib/features/chipIn";
import type { SongRequest } from "../lib/types";
import { ChipInput } from "./ChipInput";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, focusFirstInvalid } from "./Field";
import { Button } from "./ui";

export interface RequestValues {
  title: string;
  brief: string;
  occasion: string | null;
  genres: string[];
  mood: string | null;
  deadline: string | null;
}

type Errors = Partial<Record<"title" | "brief" | "occasion" | "mood" | "deadline", string>>;

export function RequestForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  busy,
  serverError,
}: {
  initial?: SongRequest;
  submitLabel: string;
  /** Return true once saved, so the local draft can be cleared. */
  onSubmit: (values: RequestValues) => void | boolean | Promise<boolean | void>;
  onCancel?: () => void;
  busy?: boolean;
  serverError?: string | null;
}) {
  // A new request is kept as a draft on this device; editing an existing one is not.
  const [v, setV, draft] = useDraft(initial ? null : "request", {
    title: initial?.title ?? "",
    brief: initial?.brief ?? "",
    occasion: initial?.occasion ?? "",
    genres: (initial?.genres ?? []) as string[],
    mood: initial?.mood ?? "",
    deadline: initial?.deadline ?? "",
  });
  const { title, brief, occasion, genres, mood, deadline } = v;
  const set = <K extends keyof typeof v>(k: K) => (value: (typeof v)[K]) => setV((prev) => ({ ...prev, [k]: value }));
  const [errors, setErrors] = useState<Errors>({});

  const validate = (): Errors => {
    const e: Errors = {};
    const t = title.trim();
    if (t.length < LIMITS.requestTitle.min) e.title = "Give it a title of at least 3 characters.";
    else if (t.length > LIMITS.requestTitle.max) e.title = `Keep the title under ${LIMITS.requestTitle.max} characters.`;
    const b = brief.trim();
    if (b.length < LIMITS.requestBrief.min) e.brief = "Tell artists a bit more, at least 10 characters.";
    else if (b.length > LIMITS.requestBrief.max) e.brief = `Keep the brief under ${LIMITS.requestBrief.max} characters.`;
    if (occasion.trim().length > LIMITS.occasion) e.occasion = `Keep it under ${LIMITS.occasion} characters.`;
    if (mood.trim().length > LIMITS.mood) e.mood = `Keep it under ${LIMITS.mood} characters.`;
    if (deadline && !initial && deadline < todayISO()) e.deadline = "Pick a date from today on.";
    return e;
  };

  const submit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(ev.currentTarget);
      return;
    }
    const values: RequestValues = {
      title: title.trim(),
      brief: brief.trim(),
      occasion: occasion.trim() || null,
      genres,
      mood: mood.trim() || null,
      deadline: deadline || null,
    };
    void Promise.resolve(onSubmit(values)).then((ok) => {
      if (ok === true) draft.clear();
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-7">
      <div className="space-y-3">
        <RequiredNote />
        <DraftNote draft={draft} />
      </div>
      <TextField
        label="Title"
        value={title}
        onChange={(e) => set("title")(e.target.value)}
        maxLength={LIMITS.requestTitle.max}
        showCount
        placeholder="A birthday anthem for my sister Maya"
        error={errors.title}
        required
      />
      <TextArea
        label="The brief"
        value={brief}
        onChange={(e) => set("brief")(e.target.value)}
        maxLength={LIMITS.requestBrief.max}
        showCount
        rows={7}
        placeholder="Who is it for, what story should it tell, names or inside jokes to include, anything to avoid."
        hint="The brief is your description of the song. Artists read it first, so specific details make better songs."
        error={errors.brief}
        required
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          label="Occasion"
          optional
          value={occasion}
          onChange={(e) => set("occasion")(e.target.value)}
          maxLength={LIMITS.occasion}
          placeholder="Birthday, wedding, launch day"
          error={errors.occasion}
        />
        <TextField label="Mood" optional value={mood} onChange={(e) => set("mood")(e.target.value)} maxLength={LIMITS.mood} placeholder="Warm, nostalgic, a little goofy" error={errors.mood} />
      </div>
      <ChipInput label="Genres" optional value={genres} onChange={set("genres")} presets={GENRE_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          label="Deadline"
          optional
          type="date"
          min={initial ? undefined : todayISO()}
          value={deadline}
          onChange={(e) => set("deadline")(e.target.value)}
          hint="The date you would like the song by. Leave empty if there is no rush."
          error={errors.deadline}
        />
      </div>
      <p className="rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-soft">{REQUEST_RIGHTS_NOTE}</p>
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-6 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="lg" loading={busy}>
          {submitLabel}
        </Button>
      </div>
      <p className="text-right text-xs text-fg-subtle">
        {initial ? "Changes show on the request right away." : "Next: your request goes on the request board, and artists can claim it."}
      </p>
    </form>
  );
}
