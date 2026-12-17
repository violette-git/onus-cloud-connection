import { useState, type FormEvent } from "react";
import { GENRE_PRESETS, LIMITS } from "../lib/constants";
import { ChipInput } from "./ChipInput";
import { FormError, TextArea, TextField } from "./Field";
import { Button } from "./ui";

export interface SongFields {
  title: string;
  description: string;
  genres: string[];
}

/** Title, description and genres for a song (used to add and to edit). */
export function SongDetailsFields({
  value,
  onChange,
  errors,
}: {
  value: SongFields;
  onChange: (next: SongFields) => void;
  errors: { title?: string };
}) {
  return (
    <div className="space-y-6">
      <TextField
        label="Title"
        value={value.title}
        onChange={(e) => onChange({ ...value, title: e.target.value })}
        maxLength={LIMITS.songTitle.max}
        showCount
        placeholder="The song title as you want it shown"
        error={errors.title}
      />
      <TextArea
        label="Description"
        optional
        rows={4}
        value={value.description}
        onChange={(e) => onChange({ ...value, description: e.target.value })}
        maxLength={LIMITS.songDescription}
        showCount
        placeholder="The story behind it, the prompt idea, who sings, what you want feedback on."
      />
      <ChipInput
        label="Genres"
        optional
        value={value.genres}
        onChange={(genres) => onChange({ ...value, genres })}
        presets={GENRE_PRESETS}
        max={LIMITS.songGenres}
        maxLength={LIMITS.tagLength}
      />
    </div>
  );
}

export function validateSongFields(v: SongFields): { title?: string } {
  const t = v.title.trim();
  if (t.length < LIMITS.songTitle.min) return { title: "Give the song a title." };
  if (t.length > LIMITS.songTitle.max) return { title: `Keep it under ${LIMITS.songTitle.max} characters.` };
  return {};
}

/** Edit form used in a modal on the song page. */
export function SongEditForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: SongFields;
  onSave: (v: SongFields) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [errors, setErrors] = useState<{ title?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const errs = validateSongFields(value);
    setErrors(errs);
    if (errs.title) return;
    setBusy(true);
    setServerError(await onSave(value));
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <SongDetailsFields value={value} onChange={setValue} errors={errors} />
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save song
        </Button>
      </div>
    </form>
  );
}
