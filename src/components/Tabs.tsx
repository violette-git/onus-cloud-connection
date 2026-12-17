import { cx } from "./ui";

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: Array<{ key: T; label: string; count?: number }>; value: T; onChange: (key: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 flex gap-1 overflow-x-auto border-b border-ink-600 px-1">
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={cx(
              "relative -mb-px shrink-0 whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
              active ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg",
            )}
          >
            {t.label}
            {typeof t.count === "number" && <span className="ml-1.5 text-xs text-fg-subtle">{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
