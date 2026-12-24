// The sign-in pages are drawn as a paper backstage pass (src/index.css, "Sign-in pass"): two tabs along its
// top edge, everything on one phone screen, and the pass fills in with your handle as you type it.
import { useEffect, useState, type ReactNode } from "react";
import { CoverPlate } from "./CoverPlate";
import { HeroPlayer } from "./radio-player/HeroPlayer";
import { cx } from "./ui";

export interface PassTab<T extends string> {
  key: T;
  label: string;
}

export function PassTabs<T extends string>({ tabs, value, onChange }: { tabs: Array<PassTab<T>>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="pass-tabs" role="group" aria-label="Account">
      {tabs.map((t) => (
        <button key={t.key} type="button" aria-pressed={t.key === value} onClick={() => onChange(t.key)} className="pass-tab">
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** The paper card itself. `tabs` sit on its top edge; without them the pass shows its lanyard slot. */
export function Pass({ tabs, children, className }: { tabs?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx("auth-pass", className)}>
      {tabs ?? <span className="pass-slot" aria-hidden />}
      <div className="pass-body">{children}</div>
    </div>
  );
}

/** Your name on the pass, updated as you type. The art is drawn from the handle, so every name gets its own. */
export function PassName({ handle }: { handle: string }) {
  const name = handle.trim();
  return (
    <div className="pass-name" aria-hidden>
      <CoverPlate seed={name.toLowerCase() || "onus"} className="w-16" />
      <span className="min-w-0 flex-1">
        <span className="pass-label">ONUS Social / Artist</span>
        <span className={cx("pass-handle", name.length > 14 && "pass-handle-long", !name && "opacity-50")}>@{name || "your_name"}</span>
      </span>
    </div>
  );
}

const WIDE = "(min-width: 1024px)";

/** Wide screens only: the radio, live, beside the pass. Phones never load it here. */
function useWide(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const read = () => setWide(mq.matches);
    read();
    mq.addEventListener("change", read);
    return () => mq.removeEventListener("change", read);
  }, []);
  return wide;
}

/** The page around the pass: the pass alone on phones, with the live radio beside it on wide screens. */
export function PassPage({ children, below, radio = true }: { children: ReactNode; below?: ReactNode; radio?: boolean }) {
  const wide = useWide() && radio;
  return (
    <div className={cx("container-onus pass-page", radio && "lg:grid lg:grid-cols-[minmax(0,1fr)_420px] lg:items-center lg:gap-16")}>
      {radio && (
        <div className="hidden lg:block">
          <p className="display text-display-l">
            The radio's on.
            <br />
            Come on in.
          </p>
          <div className="mt-8 min-h-[236px] max-w-xl">{wide && <HeroPlayer />}</div>
        </div>
      )}
      <div className="mx-auto w-full max-w-[420px]">
        {children}
        {below && <div className="mt-5 text-center text-xs text-fg-muted">{below}</div>}
      </div>
    </div>
  );
}
