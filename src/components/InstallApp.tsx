// "Add ONUS to your home screen" controls (the site as a home screen shortcut, not the Play Store app):
// a row in the Menu drawer, a Settings card, and a one-time banner on /radio for phones.
// Hidden when ONUS already runs from the home screen. See src/lib/pwa.ts.
// Once the Android app is on Google Play, set VITE_PLAY_STORE_URL and Android visitors see a Google Play
// link in these places instead.
import { useEffect, useState } from "react";
import { Download, EllipsisVertical, Share, X } from "lucide-react";
import { useInstallState } from "../lib/pwa";
import { INSTALL_BANNER_KEY } from "../lib/pwaCore";
import { useToast } from "./Toast";
import { cx } from "./ui";

function IosSteps({ className }: { className?: string }) {
  return (
    <p className={cx("text-sm text-fg-muted", className)}>
      Tap <Share className="inline h-4 w-4 align-[-3px] text-fg-soft" aria-hidden /> Share, then <span className="text-fg-soft">Add to Home Screen</span>.
    </p>
  );
}

function AndroidSteps({ className }: { className?: string }) {
  return (
    <p className={cx("text-sm text-fg-muted", className)}>
      In Chrome, tap <EllipsisVertical className="inline h-4 w-4 align-[-3px] text-fg-soft" aria-hidden /> at the top right, then{" "}
      <span className="text-fg-soft">Add to Home screen</span> (some phones say <span className="text-fg-soft">Install</span>).
    </p>
  );
}

function InAppSteps({ className }: { className?: string }) {
  return (
    <p className={cx("text-sm text-fg-muted", className)}>
      This page is open inside another app. Open it in <span className="text-fg-soft">Chrome</span> (or Safari on iPhone) first, then add it to your home screen from there.
    </p>
  );
}

/** The how-to line for every mode that has no button. */
function Steps({ mode, className }: { mode: string; className?: string }) {
  if (mode === "ios") return <IosSteps className={className} />;
  if (mode === "android") return <AndroidSteps className={className} />;
  if (mode === "inapp") return <InAppSteps className={className} />;
  return null;
}

const SHOWS = new Set(["prompt", "ios", "android", "inapp"]);

/** The ONUS Android app's Google Play page. Empty until the app is published. */
const PLAY_STORE_URL = ((import.meta.env.VITE_PLAY_STORE_URL as string | undefined) ?? "").trim();

/** Android visitors get the Play Store app instead, once it is out. */
function usePlayLink(android: boolean, standalone: boolean): string | null {
  if (!PLAY_STORE_URL || !android || standalone) return null;
  return PLAY_STORE_URL;
}

function PlayLink({ href, className }: { href: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cx(
        "inline-flex h-10 items-center gap-2 rounded-lg border border-line px-3.5 text-sm font-semibold text-fg hover:bg-ink-700",
        className,
      )}
    >
      <Download className="h-4 w-4" aria-hidden /> Get ONUS on Google Play
    </a>
  );
}

function useInstallClick() {
  const state = useInstallState();
  const toast = useToast();
  const onInstall = async () => {
    const yes = await state.install();
    if (yes) toast.success("ONUS is on its way to your home screen.");
  };
  return { ...state, onInstall };
}

/** A compact row for the Menu drawer. Nothing shows when there is nothing to offer. */
export function InstallMenuItem() {
  const { mode, android, justInstalled, onInstall } = useInstallClick();
  const play = usePlayLink(android, mode === "installed");
  if (play)
    return (
      <div className="px-3 py-2">
        <PlayLink href={play} />
      </div>
    );
  if (justInstalled) return <p className="px-3 py-2 text-sm text-fg-muted">ONUS is on your home screen. Open it from there.</p>;
  if (mode === "prompt")
    return (
      <button
        type="button"
        onClick={() => void onInstall()}
        className="flex min-h-[48px] w-full items-center justify-between rounded px-3 py-3 text-left text-sm font-medium text-fg-soft hover:bg-ink-700 hover:text-fg"
      >
        <span>Add ONUS to your home screen</span>
        <Download className="h-5 w-5 text-accent-text" aria-hidden />
      </button>
    );
  if (SHOWS.has(mode))
    return (
      <div className="px-3 py-2">
        <p className="text-sm font-medium text-fg-soft">Add ONUS to your home screen</p>
        <Steps mode={mode} className="mt-1" />
      </div>
    );
  return null;
}

/** A Settings card. Nothing shows when there is nothing to offer. */
export function InstallCard() {
  const { mode, android, justInstalled, onInstall } = useInstallClick();
  const play = usePlayLink(android, mode === "installed");
  if (play)
    return (
      <section className="card mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8" aria-labelledby="install-h">
        <div>
          <h2 id="install-h" className="text-lg font-[750]">
            ONUS for Android
          </h2>
          <p className="mt-1 text-sm text-fg-muted">Get the ONUS app from Google Play for the radio in your notifications and in your car.</p>
        </div>
        <PlayLink href={play} className="shrink-0" />
      </section>
    );
  if (!SHOWS.has(mode) && !justInstalled) return null;
  return (
    <section className="card mt-8 flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8" aria-labelledby="install-h">
      <div>
        <h2 id="install-h" className="text-lg font-[750]">
          ONUS on your home screen
        </h2>
        {justInstalled ? (
          <p className="mt-1 text-sm text-fg-muted">ONUS is on your home screen. Open it from there.</p>
        ) : (
          <p className="mt-1 text-sm text-fg-muted">Add ONUS to your home screen. It opens in its own window, and the radio player in your notifications opens ONUS.</p>
        )}
        {mode !== "prompt" && !justInstalled && <Steps mode={mode} className="mt-2" />}
      </div>
      {mode === "prompt" && !justInstalled && (
        <button
          type="button"
          onClick={() => void onInstall()}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-line px-4 text-sm font-semibold text-fg hover:bg-ink-700"
        >
          <Download className="h-4 w-4" aria-hidden /> Add to home screen
        </button>
      )}
    </section>
  );
}

/** A one-time banner on the radio page, for phones only. Dismissing it hides it for good on this device. */
export function InstallBanner() {
  const { mode, mobile, android, onInstall } = useInstallClick();
  const play = usePlayLink(android, mode === "installed");
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(INSTALL_BANNER_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);
  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(INSTALL_BANNER_KEY, "1");
    } catch {
      /* private mode: hidden until the page reloads */
    }
  };
  if (dismissed || !mobile) return null;
  if (play)
    return (
      <div role="region" aria-label="ONUS for Android" className="mt-6 flex items-start gap-3 rounded-card border border-ink-600 bg-ink-850 p-4">
        <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-fg">Get the ONUS app for the radio in your notifications and your car</p>
          <PlayLink href={play} className="mt-2" />
        </div>
        <button type="button" onClick={dismiss} className="-m-1 rounded-md p-1.5 text-fg-muted hover:bg-ink-700 hover:text-fg" aria-label="Hide this">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
    );
  if (!SHOWS.has(mode)) return null;
  return (
    <div role="region" aria-label="Add ONUS to your home screen" className="mt-6 flex items-start gap-3 rounded-card border border-ink-600 bg-ink-850 p-4">
      <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">Add ONUS to your home screen so the player opens it</p>
        {mode !== "prompt" ? (
          <Steps mode={mode} className="mt-1" />
        ) : (
          <button
            type="button"
            onClick={() => void onInstall().then(dismiss)}
            className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-accent px-3.5 text-sm font-semibold text-accent-fg hover:bg-accent-hover"
          >
            <Download className="h-4 w-4" aria-hidden /> Add to home screen
          </button>
        )}
      </div>
      <button type="button" onClick={dismiss} className="-m-1 rounded-md p-1.5 text-fg-muted hover:bg-ink-700 hover:text-fg" aria-label="Hide this">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}
