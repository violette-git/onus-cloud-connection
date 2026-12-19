import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { SmilePlus } from "lucide-react";
import { REACTION_EMOJIS, REACTION_NAMES, shortCount, type ReactionEmoji } from "../../lib/conversation";
import { cx } from "../ui";

/**
 * Emoji reactions: a chip for each emoji someone used (with its count), plus a small picker
 * to add one. Every chip and picker button is a toggle with aria-pressed.
 */
export function ReactionBar({
  counts,
  mine,
  onToggle,
  about,
  size = "sm",
  className,
}: {
  counts: ReadonlyMap<ReactionEmoji, number>;
  mine: ReadonlySet<ReactionEmoji>;
  onToggle: (emoji: ReactionEmoji) => void;
  /** What is being reacted to, for screen readers: "this song", "Demo You's comment". */
  about: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const used = REACTION_EMOJIS.filter((e) => (counts.get(e) ?? 0) > 0 || mine.has(e));
  return (
    <div className={cx("flex flex-wrap items-center gap-1", className)} role="group" aria-label={`Reactions to ${about}`}>
      {used.map((e) => {
        const n = Math.max(counts.get(e) ?? 0, mine.has(e) ? 1 : 0);
        const on = mine.has(e);
        return (
          <button
            key={e}
            type="button"
            onClick={() => onToggle(e)}
            aria-pressed={on}
            aria-label={`${REACTION_NAMES[e]}, ${n}. ${on ? "Remove your reaction" : "Add yours"}`}
            className={cx(
              "inline-flex items-center gap-1 rounded-full border font-mono tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
              size === "md" ? "h-9 px-3 text-sm" : "h-7 px-2 text-xs",
              on ? "border-accent/60 bg-accent-soft text-accent-text" : "border-ink-600 bg-ink-900 text-fg-muted hover:border-line hover:text-fg",
            )}
          >
            <span aria-hidden className={size === "md" ? "text-base leading-none" : "text-[0.9rem] leading-none"}>
              {e}
            </span>
            <span aria-hidden>{shortCount(n)}</span>
          </button>
        );
      })}
      <ReactionPicker mine={mine} onPick={onToggle} about={about} size={size} />
    </div>
  );
}

function ReactionPicker({ mine, onPick, about, size }: { mine: ReadonlySet<ReactionEmoji>; onPick: (e: ReactionEmoji) => void; about: string; size: "sm" | "md" }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    // Focus the first emoji so the keyboard lands in the picker.
    const first = wrap.current?.querySelector<HTMLButtonElement>("[data-emoji]");
    first?.focus();
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    const items = [...(wrap.current?.querySelectorAll<HTMLButtonElement>("[data-emoji]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  return (
    <div ref={wrap} className="relative" onKeyDown={onKey}>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Add a reaction to ${about}`}
        data-tip={open ? undefined : "React"}
        className={cx(
          "inline-flex items-center justify-center rounded-full border border-dashed text-fg-muted transition-colors hover:border-line hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
          size === "md" ? "h-9 w-9" : "h-7 w-7",
          open ? "border-accent/60 text-accent-text" : "border-ink-500",
        )}
      >
        <SmilePlus className={size === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label={`Pick a reaction for ${about}`}
          className="absolute left-0 top-full z-40 mt-1.5 flex w-max max-w-[calc(100vw-3rem)] flex-wrap gap-0.5 rounded-2xl border border-line bg-ink-900 p-1 shadow-[0_8px_24px_rgb(0_0_0/0.45)] moving:animate-pop-in"
        >
          {REACTION_EMOJIS.map((e) => {
            const on = mine.has(e);
            return (
              <button
                key={e}
                type="button"
                data-emoji
                aria-pressed={on}
                aria-label={REACTION_NAMES[e]}
                title={REACTION_NAMES[e]}
                onClick={() => {
                  onPick(e);
                  close();
                }}
                className={cx(
                  "inline-flex h-9 w-9 items-center justify-center rounded-full text-lg leading-none transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                  on ? "bg-accent-soft ring-1 ring-accent/60" : "hover:bg-ink-700 moving:hover:scale-110",
                )}
              >
                <span aria-hidden>{e}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
