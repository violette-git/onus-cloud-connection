import { useState, type FormEvent } from "react";
import { GENRE_PRESETS, LIMITS } from "../lib/constants";
import { centsToDollarsInput, dollarsToCents, todayISO } from "../lib/format";
import type { SongRequest } from "../lib/types";
import { ChipInput } from "./ChipInput";
import { FormError, TextArea, TextField } from "./Field";
import { Button } from "./ui";

export interface RequestValues {
  title: string;
  brief: string;
  occasion: string | null;
  genres: string[];
  mood: string | null;
  budget_cents: number | null;
  deadline: string | null;
}

type Errors = Partial<Record<"title" | "brief" | "occasion" | "mood" | "budget" | "deadline", string>>;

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
  onSubmit: (values: RequestValues) => void;
  onCancel?: () => void;
  busy?: boolean;
  serverError?: string | null;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [brief, setBrief] = useState(initial?.brief ?? "");
  const [occasion, setOccasion] = useState(initial?.occasion ?? "");
  const [genres, setGenres] = useState<string[]>(initial?.genres ?? []);
  const [mood, setMood] = useState(initial?.mood ?? "");
  const [budget, setBudget] = useState(centsToDollarsInput(initial?.budget_cents));
  const [deadline, setDeadline] = useState(initial?.deadline ?? "");
  const [errors, setErrors] = useState<Errors>({});

  const validate = (): Errors => {
    const e: Errors = {};
    const t = title.trim();
    if (t.length < LIMITS.requestTitle.min) e.title = "Give it a title of at least 3 characters.";
    else if (t.length > LIMITS.requestTitle.max) e.title = `Keep the title under ${LIMITS.requestTitle.max} characters.`;
    const b = brief.trim();
    if (b.length < LIMITS.requestBrief.min) e.brief = "Tell creators a bit more, at least 10 characters.";
    else if (b.length > LIMITS.requestBrief.max) e.brief = `Keep the brief under ${LIMITS.requestBrief.max} characters.`;
    if (occasion.trim().length > LIMITS.occasion) e.occasion = `Keep it under ${LIMITS.occasion} characters.`;
    if (mood.trim().length > LIMITS.mood) e.mood = `Keep it under ${LIMITS.mood} characters.`;
    if (budget.trim()) {
      const cents = dollarsToCents(budget);
      if (cents === undefined) e.budget = "Enter a dollar amount like 40 or 40.50.";
      else if (cents > LIMITS.budgetDollars * 100) e.budget = `The most you can set is $${LIMITS.budgetDollars.toLocaleString("en-US")}.`;
    }
    if (deadline && !initial && deadline < todayISO()) e.deadline = "Pick a date from today on.";
    return e;
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    onSubmit({
      title: title.trim(),
      brief: brief.trim(),
      occasion: occasion.trim() || null,
      genres,
      mood: mood.trim() || null,
      budget_cents: budget.trim() ? (dollarsToCents(budget) ?? null) : null,
      deadline: deadline || null,
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-7">
      <TextField
        label="Title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        maxLength={LIMITS.requestTitle.max}
        showCount
        placeholder="A birthday anthem for my sister Maya"
        error={errors.title}
        required
      />
      <TextArea
        label="The brief"
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        maxLength={LIMITS.requestBrief.max}
        showCount
        rows={7}
        placeholder="Who is it for, what story should it tell, names or inside jokes to include, anything to avoid."
        hint="Creators read this first. Specific details make better songs."
        error={errors.brief}
        required
      />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          label="Occasion"
          optional
          value={occasion}
          onChange={(e) => setOccasion(e.target.value)}
          maxLength={LIMITS.occasion}
          placeholder="Birthday, wedding, launch day"
          error={errors.occasion}
        />
        <TextField label="Mood" optional value={mood} onChange={(e) => setMood(e.target.value)} maxLength={LIMITS.mood} placeholder="Warm, nostalgic, a little goofy" error={errors.mood} />
      </div>
      <ChipInput label="Genres" optional value={genres} onChange={setGenres} presets={GENRE_PRESETS} max={LIMITS.tags} maxLength={LIMITS.tagLength} />
      <div className="grid gap-6 sm:grid-cols-2">
        <TextField
          label="Budget in US dollars"
          optional
          inputMode="decimal"
          prefix="$"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          placeholder="Leave empty for an open budget"
          hint="ONUS does not take payments. You and your creator settle this between you."
          error={errors.budget}
        />
        <TextField
          label="Deadline"
          optional
          type="date"
          min={initial ? undefined : todayISO()}
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
          error={errors.deadline}
        />
      </div>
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
    </form>
  );
}
