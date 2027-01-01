import { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";
import { momentText, parseMoment, stepMoment } from "../../lib/features/new/moments";
import type { MomentPlayer } from "../../lib/momentPlayer";
import { cx } from "../ui";

const KEY =
  "inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border-[1.5px] border-line px-2.5 font-mono text-xs font-semibold tabular-nums text-fg-soft hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-50 sm:min-h-[36px]";

/**
 * The moment of the song a comment is about. While the song plays here a comment gets the second its writer started
 * typing at (Composer), and here it can be changed or taken off. Otherwise a time can be typed, except on the radio
 * (`byHand` false), where only the station knows the second. `value` is what stands in the box, null while there is none.
 */
export function MomentField({ id, player, value, typedAt, byHand, onChange, wrong }: { id: string; player: MomentPlayer; value: string | null; typedAt: number | null; byHand: boolean; onChange: (v: string | null) => void; wrong: boolean }) {
  const now = player.now();
  const known = now !== null;
  const box = useRef<HTMLInputElement>(null);
  const add = useRef<HTMLButtonElement>(null);
  const focus = useRef<"box" | "add" | null>(null);
  const [said, setSaid] = useState("");

  // The offered time runs along with the song until the first letter fixes it.
  const [, look] = useState(0);
  const running = value === null && typedAt === null;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => look((n) => n + 1), known ? 500 : 2000);
    return () => window.clearInterval(t);
  }, [running, known]);
  // The button and the box take each other's place, and the focus goes along.
  const before = useRef(value);
  useEffect(() => {
    // It came by itself, while the focus is in the words: say so once.
    if (before.current === null && value && !focus.current) setSaid(`This comment goes with ${value} in the song.`);
    before.current = value;
    if (focus.current === "box") box.current?.focus();
    if (focus.current === "add") add.current?.focus();
    focus.current = null;
  }, [value]);

  const status = (
    <span role="status" className="sr-only">
      {said}
    </span>
  );
  if (value === null) {
    const offer = typedAt ?? now;
    if (offer === null && !byHand) return null;
    return (
      <button
        ref={add}
        type="button"
        aria-label={offer === null ? "Add a time in the song" : `At ${momentText(offer)}, add this moment`}
        className={cx(KEY, "gap-1.5")}
        onClick={() => {
          focus.current = "box";
          setSaid("");
          onChange(offer === null ? "" : momentText(offer));
        }}
      >
        <Clock className="h-4 w-4" aria-hidden />
        {offer === null ? "Add a time" : `At ${momentText(offer)}`}
      </button>
    );
  }
  const seconds = parseMoment(value);
  const step = (by: number) => {
    const next = momentText(stepMoment(seconds ?? 0, by, player.length()));
    onChange(next);
    setSaid(next);
  };
  return (
    <div role="group" aria-label="The moment in the song" className="flex items-center gap-1.5">
      <label htmlFor={id} className="font-mono text-xs font-semibold text-accent-text">
        At
      </label>
      <button type="button" className={KEY} disabled={seconds === null} onClick={() => step(-1)} aria-label="One second earlier">
        -1s
      </button>
      <input
        ref={box}
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="1:23"
        maxLength={8}
        autoComplete="off"
        aria-label="Time in the song, minutes and seconds"
        aria-invalid={wrong || undefined}
        className="input !min-h-[44px] !w-[4.75rem] !px-2 !py-1 text-center font-mono tabular-nums sm:!min-h-[36px]"
      />
      <button type="button" className={KEY} disabled={seconds === null} onClick={() => step(1)} aria-label="One second later">
        +1s
      </button>
      <button
        type="button"
        className={cx(KEY, "!border-transparent")}
        aria-label="Take the time off"
        onClick={() => {
          focus.current = "add";
          onChange(null);
        }}
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      {status}
    </div>
  );
}
