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

/** Android, where Chrome's own menu can always install a site even before it offers a prompt. */
export function isAndroidDevice(userAgent: string): boolean {
  return /Android/i.test(userAgent);
}

/**
 * A browser inside another app (Instagram, Facebook, TikTok, a chat app's link viewer, or any Android
 * WebView). These can't install sites, so the person has to open the page in Chrome first.
 */
export function isInAppBrowser(userAgent: string): boolean {
  return /; wv\)|FBAN|FBAV|Instagram|BytedanceWebview|musical_ly|TikTok|Line\/|Snapchat|Twitter|GSA\//i.test(userAgent);
}

export type InstallMode = "installed" | "prompt" | "ios" | "android" | "inapp" | "none";

/**
 * What to offer: nothing when ONUS already runs as an app, the browser's own prompt when it gave
 * us one, Share then Add to Home Screen on iPhone and iPad, the Chrome menu steps on Android when no
 * prompt came (yet), "open in Chrome first" inside another app's browser, otherwise nothing.
 */
export function installMode(opts: { standalone: boolean; hasPrompt: boolean; ios: boolean; android?: boolean; inApp?: boolean }): InstallMode {
  if (opts.standalone) return "installed";
  if (opts.inApp && (opts.android || opts.ios)) return "inapp";
  if (opts.hasPrompt) return "prompt";
  if (opts.ios) return "ios";
  if (opts.android) return "android";
  return "none";
}

export const INSTALL_BANNER_KEY = "onus.installBanner.dismissed";
