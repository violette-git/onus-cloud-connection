/** The sleep timer's buttons (src/lib/sleepTimer.ts): what to pick, and the moon that opens it on the players. */
import { useCallback, useState, type ReactNode } from "react";
import { Moon, Plus } from "lucide-react";
import { SLEEP_CHOICES, useSleep } from "../lib/sleepTimer";
import { isOnusApp } from "../lib/socialAuthCore";
import { Modal } from "./Dialog";
import { Button, cx } from "./ui";

/** The choices themselves, for the website's dialog and the app's sheet. onPick: something was chosen. */
export function SleepChoices({ onPick }: { onPick?: () => void }) {
  const sleep = useSleep();
  const pick = (go: () => void) => () => {
    go();
    onPick?.();
  };
  return (
    <div>
      <p role="status" className="text-sm text-fg-soft">
        {sleep.on ? (
          <>
            The sound stops <strong className="text-accent-text">{sleep.text}</strong>.
          </>
        ) : (
          "Pick when the sound stops. It goes down slowly, then pauses."
        )}
      </p>
      {sleep.on && (
        <div className="mt-4 flex flex-wrap gap-2">
          {!sleep.state.endOfSong && (
            <Button variant="secondary" onClick={sleep.more}>
              <Plus className="h-4 w-4" aria-hidden /> 10 min
            </Button>
          )}
          <Button variant="secondary" onClick={pick(sleep.clear)}>
            Turn off
          </Button>
        </div>
      )}
      <div role="group" aria-label="Stop after" className="mt-4 grid grid-cols-3 gap-2">
        {SLEEP_CHOICES.map((m) => (
          <Choice key={m} onClick={pick(() => sleep.set(m))}>
            {m} min
          </Choice>
        ))}
        <Choice onClick={pick(sleep.endOfSong)} disabled={!sleep.hasSong} pressed={sleep.state.endOfSong} className="col-span-3">
          End of this song
        </Choice>
      </div>
    </div>
  );
}

function Choice({ children, onClick, disabled, pressed, className }: { children: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      className={cx(
        "min-h-[48px] rounded border-[1.5px] px-2 text-base font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-40",
        pressed ? "border-accent bg-accent-soft text-accent-text" : "border-line text-fg hover:border-fg hover:bg-ink-800",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The moon on a player. While the timer runs it says how long is left. */
export function SleepButton({ className, wordy = false }: { className?: string; wordy?: boolean }) {
  const sleep = useSleep();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const short = sleep.left === null ? null : sleep.left < 60_000 ? `${Math.ceil(sleep.left / 1000)}s` : `${Math.ceil(sleep.left / 60_000)}m`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={sleep.on ? `Sleep timer: the sound stops ${sleep.text}` : "Sleep timer"}
        aria-haspopup="dialog"
        className={cx(
          "inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-1.5 rounded-sm px-2 font-mono text-xs font-semibold tabular-nums hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
          sleep.on ? "text-accent-text" : "text-fg-soft",
          className,
        )}
      >
        <Moon className={cx("h-5 w-5", sleep.on && "fill-current")} aria-hidden />
        {sleep.on ? <span aria-hidden>{short ?? "on"}</span> : wordy ? <span aria-hidden>Sleep timer</span> : null}
      </button>
      <Modal open={open} onClose={close} title="Sleep timer">
        <SleepChoices onPick={close} />
        {!isOnusApp(navigator.userAgent) && <p className="mt-5 text-sm text-fg-muted">Wake-up songs are in the Android app.</p>}
      </Modal>
    </>
  );
}
