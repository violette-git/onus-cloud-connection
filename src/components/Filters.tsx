import { Search, X } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useOverflowFade } from "../hooks/useOverflowFade";
import { cx } from "./ui";

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const id = useId();
  return (
    <div className="relative w-full sm:max-w-xs">
      <label htmlFor={id} className="sr-only">
        {placeholder}
      </label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
      <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="input h-10 py-0 pl-9 pr-9" />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-sm text-fg-muted hover:bg-ink-800 hover:text-fg"
          aria-label="Clear search"
          data-tip="Clear search"
          data-tip-align="end"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

/**
 * A segmented choice. When the options do not fit (phones), the inner row scrolls sideways inside the
 * frame and fades the edge that still hides options; the chosen option scrolls into view.
 */
export function Segmented<T extends string>({ options, value, onChange, label }: { options: Array<{ key: T; label: string }>; value: T; onChange: (v: T) => void; label: string }) {
  const { ref, fadeClass } = useOverflowFade<HTMLDivElement>();
  return (
    <div className="inline-flex max-w-full rounded-sm border-[1.5px] border-line bg-ink-900 p-1">
      <div ref={ref} role="radiogroup" aria-label={label} className={cx("no-scrollbar relative flex min-w-0 overflow-x-auto overflow-y-hidden", fadeClass)}>
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={o.key === value}
            onClick={(e) => {
              onChange(o.key);
              e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
            }}
            className={cx(
              "h-9 shrink-0 whitespace-nowrap rounded-sm px-3 max-sm:px-2.5 font-display text-sm font-[650] uppercase tracking-[0.04em] stretch-87 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset simple:normal-case simple:tracking-normal simple:stretch-100",
              o.key === value ? "bg-paper text-accent-fg focus-visible:ring-accent-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg focus-visible:ring-accent-ring",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A row of chips: scrolls sideways on phones (bleeding to the screen edge), wraps on larger screens. */
export function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  // relative: words only for screen readers are placed freely, and without it those past the edge made the whole page
  // as wide as the row on phones, which pushed the bar at the bottom out of sight.
  // On phones the row scrolls; the fade (wider than the 24px bleed) shows there are more chips past the edge.
  const { ref, fadeClass } = useOverflowFade<HTMLDivElement>();
  return (
    <div
      ref={ref}
      role="group"
      aria-label={label}
      className={cx(
        "no-scrollbar relative -mx-6 -my-1 flex gap-2 overflow-x-auto overflow-y-hidden px-6 py-1 [--fade:72px] sm:mx-0 sm:my-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:py-0 [&>*]:shrink-0",
        fadeClass,
      )}
    >
      {children}
    </div>
  );
}
