// Pure helpers for installing ONUS as an app. No browser globals here, so tests can import this file.

/** A service worker may be registered on https, or on localhost while testing. */
export function canRegisterServiceWorker(loc: { protocol: string; hostname: string }): boolean {
  if (loc.protocol === "https:") return true;
  return loc.protocol === "http:" && (loc.hostname === "localhost" || loc.hostname === "127.0.0.1" || loc.hostname === "[::1]");
}

/** iPhone, iPod or iPad (newer iPads say they are a Mac with touch). These have no install prompt. */
export function isIosDevice(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  if (/iPad|iPhone|iPod/.test(userAgent)) return true;
  return platform === "MacIntel" && maxTouchPoints > 1;
}

/** Phones and tablets, where the radio shows in the notification bar or lock screen. */
export function isMobileDevice(userAgent: string, ios: boolean): boolean {
  return ios || /Android|Mobi/i.test(userAgent);
}

export type InstallMode = "installed" | "prompt" | "ios" | "none";

/**
 * What to offer: nothing when ONUS already runs as an app, the browser's own prompt when it gave
 * us one, Share then Add to Home Screen on iPhone and iPad, otherwise nothing.
 */
export function installMode(opts: { standalone: boolean; hasPrompt: boolean; ios: boolean }): InstallMode {
  if (opts.standalone) return "installed";
  if (opts.hasPrompt) return "prompt";
  if (opts.ios) return "ios";
  return "none";
}

export const INSTALL_BANNER_KEY = "onus.installBanner.dismissed";
