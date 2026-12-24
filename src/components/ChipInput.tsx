import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AlertCircle, Plus, X } from "lucide-react";
import { Chip, cx } from "./ui";

interface ChipInputProps {
  label: string;
  value: string[];
  onChange: (next: string[]) => void;
  presets: readonly string[];
  max?: number;
  maxLength?: number;
  optional?: boolean;
  hint?: string;
  /** A problem from the form, shown under the chips. */
  error?: string | null;
  allowCustom?: boolean;
  /** Taller chips, box and button on phones, for picking many in a row. */
  roomy?: boolean;
  /** Hears what is typed in the box but not added yet. */
  onDraft?: (draft: string) => void;
}

/** Pick from a preset list, or type a custom value and press Enter. */
export function ChipInput({
  label,
  value,
  onChange,
  presets,
  max = 8,
  maxLength = 30,
  optional,
  hint,
  error,
  allowCustom = true,
  roomy = false,
  onDraft,
}: ChipInputProps) {
  const id = useId();
  const tall = roomy ? "max-[859px]:min-h-11" : undefined;
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => onDraft?.(draft), [draft, onDraft]);
  const [note, setNote] = useState<string | null>(null);
  const lower = value.map((v) => v.toLowerCase());
  const atMax = value.length >= max;

  const toggle = (tag: string) => {
    setNote(null);
    const i = lower.indexOf(tag.toLowerCase());
    if (i >= 0) {
      onChange(value.filter((_, idx) => idx !== i));
    } else if (atMax) {
      setNote(`You can pick up to ${max}.`);
    } else {
      onChange([...value, tag]);
    }
  };

  const addDraft = () => {
    const tag = draft.trim().replace(/\s+/g, " ");
    if (!tag) return;
    if (tag.length > maxLength) {
      setNote(`Keep each one under ${maxLength} characters.`);
      return;
    }
    if (lower.includes(tag.toLowerCase())) {
      setDraft("");
      return;
    }
    if (atMax) {
      setNote(`You can pick up to ${max}.`);
      return;
    }
    onChange([...value, tag]);
    setDraft("");
    setNote(null);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addDraft();
    }
  };

  const custom = value.filter((v) => !presets.some((p) => p.toLowerCase() === v.toLowerCase()));

  return (
    <fieldset>
      <legend className="field-label flex w-full items-baseline justify-between gap-3">
        <span>
          {label}
          {optional && <span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>}
        </span>
        <span className="text-xs font-normal tabular-nums text-fg-subtle">
          {value.length} of {max} picked
        </span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <Chip key={p} className={tall} selected={lower.includes(p.toLowerCase())} onClick={() => toggle(p)}>
            {p}
          </Chip>
        ))}
        {custom.map((c) => (
          <Chip key={c} className={tall} selected onClick={() => toggle(c)}>
            {c}
            <X className="h-3.5 w-3.5" aria-label={`Remove ${c}`} />
          </Chip>
        ))}
      </div>
      {allowCustom && (
        <div className="mt-3 flex gap-2">
          <label htmlFor={id} className="sr-only">
            Add your own
          </label>
          <input
            ref={box}
            id={id}
            className={cx("input h-10 max-w-xs scroll-my-4 py-0", tall)}
            placeholder="Type your own, then Add"
            value={draft}
            maxLength={maxLength}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKey}
            aria-invalid={error ? true : undefined}
            aria-describedby={[error || note ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined}
          />
          <button
            type="button"
            onClick={() => {
              addDraft();
              // Add turns off once the box is empty, so focus goes back to the box for the next one.
              box.current?.focus();
            }}
            disabled={!draft.trim()}
            className={cx(
              "inline-flex h-10 items-center gap-1 rounded border-[1.5px] border-line px-3 font-display text-sm font-semibold uppercase tracking-[0.04em] stretch-87 text-fg transition-colors hover:border-fg hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-50 simple:normal-case simple:tracking-normal simple:stretch-100",
              tall,
            )}
          >
            <Plus className="h-4 w-4" aria-hidden /> Add
          </button>
        </div>
      )}
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {note || error ? (
        <p id={`${id}-error`} className={cx("field-error flex items-start gap-1.5", roomy && "sticky -bottom-4 bg-ink-900 py-2")} role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{note ?? error}</span>
        </p>
      ) : null}
    </fieldset>
  );
}
