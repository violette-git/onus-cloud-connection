import { useId, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { AlertCircle, Eye, EyeOff, Save } from "lucide-react";
import type { DraftControls } from "../hooks/useDraft";
import { useToast } from "./Toast";
import { cx } from "./ui";

/** ids for aria-describedby: the hint stays visible next to an error, so both are read. */
function describedBy(id: string, hint: unknown, error: unknown): string | undefined {
  const ids = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

/**
 * After a failed submit, move focus to the first field with a problem so people do not
 * have to hunt for it (COGA: help users avoid mistakes and know how to correct them).
 */
export function focusFirstInvalid(form: HTMLFormElement | null) {
  if (!form) return;
  window.setTimeout(() => {
    const el = form.querySelector<HTMLElement>('[aria-invalid="true"]');
    el?.focus();
  }, 0);
}

interface FieldShellProps {
  label: string;
  id: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  counter?: { value: number; max: number };
  children: ReactNode;
}

export function FieldShell({ label, id, hint, error, optional, counter, children }: FieldShellProps) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="field-label">
          {label}
          {optional && <span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>}
        </label>
        {counter && (
          <span className={cx("text-xs tabular-nums", counter.value > counter.max ? "text-danger" : "text-fg-subtle")}>
            {counter.value}/{counter.max}
          </span>
        )}
      </div>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="field-error flex items-start gap-1.5" role="alert">
          <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  showCount?: boolean;
  prefix?: string;
}

export function TextField({ label, hint, error, optional, showCount, prefix, className, id, maxLength, value, ...rest }: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const len = typeof value === "string" ? value.length : 0;
  return (
    <FieldShell
      label={label}
      id={fieldId}
      hint={hint}
      error={error}
      optional={optional}
      counter={showCount && maxLength ? { value: len, max: maxLength } : undefined}
    >
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-fg-subtle" aria-hidden>
            {prefix}
          </span>
        )}
        <input
          id={fieldId}
          value={value}
          maxLength={maxLength}
          aria-invalid={error ? true : undefined}
          aria-required={optional ? undefined : true}
          aria-describedby={describedBy(fieldId, hint, error)}
          className={cx("input", prefix && "pl-7", className)}
          {...rest}
        />
      </div>
    </FieldShell>
  );
}

interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  showCount?: boolean;
}

export function TextArea({ label, hint, error, optional, showCount, className, id, maxLength, value, rows = 5, ...rest }: TextAreaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const len = typeof value === "string" ? value.length : 0;
  return (
    <FieldShell
      label={label}
      id={fieldId}
      hint={hint}
      error={error}
      optional={optional}
      counter={showCount && maxLength ? { value: len, max: maxLength } : undefined}
    >
      <textarea
        id={fieldId}
        value={value}
        rows={rows}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        aria-required={optional ? undefined : true}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cx("input min-h-[96px] resize-y leading-relaxed", className)}
        {...rest}
      />
    </FieldShell>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-fg">
          {label}
        </label>
        {description && (
          <p id={`${id}-desc`} className="mt-0.5 text-sm text-fg-muted">
            {description}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${id}-desc` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 disabled:cursor-not-allowed disabled:opacity-60 items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
          checked ? "border-accent bg-accent" : "border-line bg-ink-700",
        )}
      >
        <span
          className={cx(
            cx("inline-block h-4 w-4 rounded-full shadow transition-transform", checked ? "bg-accent-fg" : "bg-fg-soft"),
            checked ? "translate-x-[22px]" : "translate-x-[3px]",
          )}
        />
      </button>
    </div>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm text-danger">
      {message}
    </div>
  );
}

/**
 * Password box with a Show button, so people can check what they typed instead of typing
 * it twice from memory. Paste and password managers work as normal (WCAG 3.3.8).
 */
export function PasswordField({
  label,
  hint,
  error,
  value,
  onChange,
  autoComplete,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
}) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <FieldShell label={label} id={id} hint={hint} error={error}>
      <div className="relative">
        <input
          id={id}
          type={shown ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-required
          aria-describedby={describedBy(id, hint, error)}
          className="input pr-20"
        />
        <button
          type="button"
          onClick={() => setShown((v) => !v)}
          aria-pressed={shown}
          aria-controls={id}
          className="absolute inset-y-1 right-1 inline-flex items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-fg-muted hover:bg-ink-700 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        >
          {shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
          {shown ? "Hide" : "Show"}
          <span className="sr-only"> password</span>
        </button>
      </div>
    </FieldShell>
  );
}

/** One line at the top of a form that says how required and optional fields are marked. */
export function RequiredNote() {
  return <p className="text-sm text-fg-muted">Fill in every field unless it says (optional).</p>;
}

/**
 * Says that what you type is kept on this device, and offers Start over with an Undo.
 * Pair with useDraft.
 */
export function DraftNote<T>({ draft, className }: { draft: DraftControls<T>; className?: string }) {
  const toast = useToast();
  if (!draft.restored && !draft.saved) return null;
  return (
    <div role="status" className={cx("flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-ink-600 bg-ink-900 px-3.5 py-2 text-sm text-fg-muted", className)}>
      <Save className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
      <span className="min-w-0 flex-1">
        {draft.restored ? "We kept what you wrote last time. It is saved on this device until you post it." : "Draft saved on this device."}
      </span>
      <button
        type="button"
        className="btn-quiet -my-1 -mr-1.5"
        onClick={() => {
          const before = draft.clear();
          toast.success("Draft cleared.", { label: "Undo", onClick: () => draft.restore(before) });
        }}
      >
        Start over
      </button>
    </div>
  );
}
