/**
 * The ONUS phone app draws its own screens (src/app): a music player first, five tabs, one small
 * player on every screen. The website keeps its own Layout and never loads any of this.
 *
 * True inside the Android app. On a computer the same screens can be looked at with ?app=1, but only
 * on a local or test address, never on onus.social.
 */
import { hasNativePlayer } from "../native/onusPlayer";

const KEY = "onus:app-look";

export function testAddress(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || /^[a-z0-9-]+\.onus-2rv\.pages\.dev$/.test(host);
}

let answer: boolean | null = null;

export function isAppShell(): boolean {
  if (answer !== null) return answer;
  // Set by the page checks (scripts/ssr-check.mjs), which draw every screen without a phone.
  const forced = (globalThis as { __ONUS_APP_SHELL__?: boolean }).__ONUS_APP_SHELL__;
  if (typeof window === "undefined" || forced) return forced === true;
  if (hasNativePlayer()) return (answer = true);
  if (!testAddress(window.location.hostname)) return (answer = false);
  try {
    const asked = new URLSearchParams(window.location.search).get("app");
    if (asked === "1") window.sessionStorage.setItem(KEY, "1");
    if (asked === "0") window.sessionStorage.removeItem(KEY);
    return (answer = window.sessionStorage.getItem(KEY) === "1");
  } catch {
    return (answer = false);
  }
}
