import { useState } from "react";
import { Link } from "react-router-dom";
import { Pause, Play } from "lucide-react";
import { cx } from "./ui";

/**
 * Abstract print plates pinned to a wall, for the landing hero. Pure decoration: no song titles,
 * handles or numbers, because ONUS does not show invented activity. The tape labels name ONUS
 * features. When generative cover plates exist, real plates can take these places.
 */
const PLATES: Array<{ pattern: string; ink: string; tape?: string; className: string }> = [
  { pattern: "plate-halftone", ink: "bg-riso-acid", tape: "Take lineups", className: "left-[4%] top-[6%] w-[44%] -rotate-2" },
  { pattern: "plate-grooves", ink: "bg-riso-flare", tape: "Sealed", className: "right-[3%] top-0 w-[38%] rotate-2" },
  { pattern: "plate-stripes", ink: "bg-riso-sky", className: "left-[30%] top-[40%] w-[34%] rotate-1" },
  { pattern: "plate-roll", ink: "bg-riso-paper", tape: "Chip-In", className: "right-[6%] top-[52%] w-[36%] -rotate-1" },
  { pattern: "plate-dots", ink: "bg-riso-tangerine", className: "left-0 top-[58%] w-[28%] rotate-2" },
];

export function FlyerWall({ className }: { className?: string }) {
  return (
    <div className={cx("flyer-wall relative mx-auto aspect-[5/4] w-full max-w-lg", className)} aria-hidden>
      {PLATES.map((p) => (
        <div key={p.pattern} className={cx("plate absolute aspect-square", p.className)}>
          <div className={cx("plate-art absolute inset-0 rounded-cut-sm", p.ink, p.pattern)} />
          {p.tape && <span className="tape absolute -left-2 -top-3">{p.tape}</span>}
        </div>
      ))}
    </div>
  );
}

/**
 * The broadcast strip: a full-width band of links that scrolls slowly. It pauses on hover and
 * focus, has a visible Pause button (WCAG 2.2.2), and is a static wrapped row under reduced
 * motion or Simpler look. The moving copy is a duplicate hidden from screen readers and the keyboard.
 */
export function Ticker({ items, label }: { items: Array<{ label: string; to: string }>; label: string }) {
  const [paused, setPaused] = useState(false);
  const row = (dup: boolean) => (
    <ul className={cx("ticker-row", dup && "ticker-dup")} aria-hidden={dup || undefined}>
      {items.map((it) => (
        <li key={it.label} className="flex items-center">
          <Link to={it.to} tabIndex={dup ? -1 : undefined} className="ticker-link">
            {it.label}
          </Link>
          <span className="ticker-sep" aria-hidden>
            /
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <nav aria-label={label} className="ticker border-y border-ink-600 bg-ink-900" data-paused={paused || undefined}>
      <div className="container-onus flex items-center gap-3">
        <span className="label hidden shrink-0 text-flare-text sm:inline">On ONUS</span>
        <div className="ticker-window min-w-0 flex-1">
          <div className="ticker-track">
            {row(false)}
            {row(true)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="ticker-pause h-9 shrink-0 items-center gap-1.5 rounded-sm border-[1.5px] border-line px-2.5 font-mono text-xs font-semibold uppercase text-fg-soft hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
        >
          {paused ? <Play className="h-3.5 w-3.5" aria-hidden /> : <Pause className="h-3.5 w-3.5" aria-hidden />}
          {paused ? "Play" : "Pause"}
        </button>
      </div>
    </nav>
  );
}
