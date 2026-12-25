import { useRef, type KeyboardEvent } from "react";
import { useOverflowFade } from "../hooks/useOverflowFade";
import { cx } from "./ui";

/**
 * A row of tabs. The row scrolls sideways only when the tabs do not fit (narrow screens),
 * with no visible scrollbar and a soft fade on the edge that still hides tabs.
 * Arrow keys, Home and End move between tabs, as in the WAI-ARIA tabs pattern.
 * Pass panelId to link the tabs to the panel they control.
 */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  panelId,
}: {
  tabs: Array<{ key: T; label: string; count?: number }>;
  value: T;
  onChange: (key: T) => void;
  label: string;
  panelId?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const { ref, fadeClass } = useOverflowFade<HTMLDivElement>();

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1;
    if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    const target = tabs[next];
    if (!target) return;
    e.preventDefault();
    onChange(target.key);
    const el = refs.current[next];
    el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    // The baseline is an inset shadow, not a border, so nothing is pushed outside the row
    // (that overflow is what drew the old scroll arrows). The active tab is a paper block, FADER and NTS style.
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      className={cx("no-scrollbar relative -mx-1 flex gap-1 overflow-x-auto overflow-y-hidden px-1 shadow-[inset_0_-2px_0_#3B382E]", fadeClass)}
    >
      {tabs.map((t, i) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={panelId ? `${panelId}-tab-${t.key}` : undefined}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.key)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cx(
              "relative min-h-11 shrink-0 whitespace-nowrap rounded-t-sm px-4 py-2 font-display text-sm font-[650] uppercase tracking-[0.04em] stretch-87 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring",
              "simple:normal-case simple:tracking-normal simple:stretch-100",
              active ? "bg-paper text-accent-fg focus-visible:ring-accent-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg",
            )}
          >
            {t.label}
            {typeof t.count === "number" && <span className={cx("ml-1.5 font-mono text-xs", active ? "text-accent-fg" : "text-fg-muted")}>{t.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
