// Installing ONUS as an app (a Progressive Web App): the service worker and the browser's install prompt.
// The manifest is public/manifest.webmanifest and the worker is public/sw.js.
import { useCallback, useSyncExternalStore } from "react";
import { hasNativePlayer } from "../native/onusPlayer";
import { canRegisterServiceWorker, installMode, isAndroidDevice, isInAppBrowser, isIosDevice, isMobileDevice, type InstallMode } from "./pwaCore";

/** Chrome and Edge fire this when the site can be installed. Not in the TypeScript DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};

/** Call once at startup, before React renders, so an early install prompt is not missed. */
export function setUpPwa(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => {
    // Keep the browser's own bar away; ONUS shows its own Install button instead.
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installedNow = true;
    emit();
  });
  const standaloneQuery = window.matchMedia?.("(display-mode: standalone)");
  standaloneQuery?.addEventListener?.("change", emit);

  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || !canRegisterServiceWorker(window.location)) return;
  const register = () => {
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      /* the site works the same without it */
    });
  };
  if (document.readyState === "complete") register();
  else window.addEventListener("load", register, { once: true });
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (hasNativePlayer()) return true; // the ONUS Android app is already installed
  if (installedNow) return false; // the browser tab stays a tab after installing; the new app opens separately
  const nav = navigator as Navigator & { standalone?: boolean };
  return Boolean(window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone);
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export interface InstallState {
  mode: InstallMode;
  mobile: boolean;
  /** Android phone or tablet, where the Play Store app is offered once it is out. */
  android: boolean;
  /** True once the person installed ONUS from this tab. */
  justInstalled: boolean;
  /** Opens the browser's install dialog. Resolves true when the person said yes. */
  install: () => Promise<boolean>;
}

const SERVER: Omit<InstallState, "install"> = { mode: "none", mobile: false, android: false, justInstalled: false };
let cached: { v: number; state: Omit<InstallState, "install"> } | null = null;

function snapshot(): Omit<InstallState, "install"> {
  if (cached && cached.v === version) return cached.state;
  const ios = isIosDevice(navigator.userAgent, navigator.platform ?? "", navigator.maxTouchPoints ?? 0);
  const state = {
    mode: installMode({
      standalone: isStandalone(),
      hasPrompt: deferred !== null,
      ios,
      android: isAndroidDevice(navigator.userAgent),
      inApp: isInAppBrowser(navigator.userAgent),
    }),
    mobile: isMobileDevice(navigator.userAgent, ios),
    android: isAndroidDevice(navigator.userAgent),
    justInstalled: installedNow,
  };
  cached = { v: version, state };
  return state;
}

export function useInstallState(): InstallState {
  const s = useSyncExternalStore(subscribe, snapshot, () => SERVER);
  const install = useCallback(async () => {
    const ev = deferred;
    if (!ev) return false;
    // A prompt can be shown only once.
    deferred = null;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      return choice.outcome === "accepted";
    } catch {
      return false;
    } finally {
      emit();
    }
  }, []);
  return { ...s, install };
}
