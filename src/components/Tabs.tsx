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
    // The bottom line is an inset shadow, not a border, so the active underline can sit on it
    // without pushing anything outside the row (that overflow is what drew the old scroll arrows).
    <div
      ref={ref}
      role="tablist"
      aria-label={label}
      className={cx("no-scrollbar -mx-1 flex gap-1 overflow-x-auto overflow-y-hidden px-1 shadow-[inset_0_-1px_0_#2b2934]", fadeClass)}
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
              "relative min-h-[40px] shrink-0 whitespace-nowrap rounded-t-md px-3 pb-3 pt-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ring",
              "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full",
              active ? "text-fg after:bg-accent" : "text-fg-muted after:bg-transparent hover:text-fg",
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
