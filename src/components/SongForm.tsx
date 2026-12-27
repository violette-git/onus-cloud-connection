import { useState, type FormEvent } from "react";
import { GENRE_PRESETS, LIMITS } from "../lib/constants";
import { ChipInput } from "./ChipInput";
import { FormError, TextArea, TextField, focusFirstInvalid } from "./Field";
import { SongToolDetails, ToolPicker } from "./SongToolFields";
import { validateSongTool, type SongToolErrors, type SongToolFields } from "../lib/features/songToolRules";
import { settleSunoLink } from "../lib/features/sunoLink";
import { toolInfo } from "../lib/tools";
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

/** Edit form used in a modal on the song page. With `tool`, it also edits the "made with" fields. */
export function SongEditForm({
  initial,
  onSave,
  onCancel,
  tool,
}: {
  initial: SongFields;
  onSave: (v: SongFields, tool: SongToolFields | null) => Promise<string | null>;
  onCancel: () => void;
  tool?: {
    initial: SongToolFields;
    /** The song has a content credential result, which a new tool clears. */
    hasCheck: boolean;
    /** The song has an audio file (a link-only tool can't keep one). */
    hasFile: boolean;
  };
}) {
  const [value, setValue] = useState(initial);
  const [tf, putTf] = useState<SongToolFields | null>(tool?.initial ?? null);
  const setTf = (next: SongToolFields) => {
    if (next.sunoUrl !== tf?.sunoUrl) setToolErrors((e) => (e.sunoUrl ? { ...e, sunoUrl: undefined } : e));
    putTf(next);
  };
  const [errors, setErrors] = useState<{ title?: string }>({});
  const [toolErrors, setToolErrors] = useState<SongToolErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const from = tool?.initial.tool;
  const changedTool = Boolean(tf && from && tf.tool !== from);
  const linkOnlyWithFile = Boolean(tf && tool?.hasFile && toolInfo(tf.tool).linkOnly);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const errs = validateSongFields(value);
    const link = tf?.tool === "suno" ? await settleSunoLink(tf.sunoUrl ?? "", setBusy) : null;
    const song = tf && link ? { ...tf, sunoUrl: link.url } : tf;
    const tErr = song ? validateSongTool(song, { requireAiLevel: true }) : {};
    if (link?.error) tErr.sunoUrl = link.error;
    if (linkOnlyWithFile) tErr.tool = `${toolInfo(tf!.tool).label} songs are links only. Remove the song's audio file first, then switch the tool.`;
    setErrors(errs);
    setToolErrors(tErr);
    if (errs.title || Object.keys(tErr).length) {
      requestAnimationFrame(() => focusFirstInvalid(formEl));
      return;
    }
    setBusy(true);
    setServerError(await onSave(value, song));
    setBusy(false);
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <SongDetailsFields value={value} onChange={setValue} errors={errors} />
      {tf ? (
        <div className="space-y-6 border-t border-ink-600 pt-6">
          <ToolPicker
            value={tf.tool}
            onChange={(t) => {
              const wasHuman = tf.tool === "other" && tf.aiLevel === "no_ai";
              setTf({ ...tf, tool: t, madePlan: t === tf.tool ? tf.madePlan : null, aiLevel: wasHuman ? null : tf.aiLevel });
              setToolErrors({});
            }}
            error={toolErrors.tool}
            human={tf.tool === "other" && tf.aiLevel === "no_ai"}
            onHuman={() => {
              setTf({ ...tf, tool: "other", madePlan: null, aiLevel: "no_ai" });
              setToolErrors({});
            }}
          />
          {changedTool ? (
            <p className="rounded-lg border border-warn/40 px-4 py-3 text-sm text-fg-soft" role="note">
              {from === "suno" ? "The Suno link comes off this song. " : ""}
              {tool?.hasCheck ? "A new tool clears the song's content credential result. " : ""}
              {tf.tool === "suno" ? "Paste the song's Suno link below." : toolInfo(tf.tool).linkOnly ? `Paste the song's ${toolInfo(tf.tool).label} link below.` : ""}
            </p>
          ) : null}
          <SongToolDetails value={tf} onChange={setTf} errors={toolErrors} showPreview={false} />
        </div>
      ) : null}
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
