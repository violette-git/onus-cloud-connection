/**
 * The addresses ONUS answers on.
 *   onus.social                  the website, and what every shared link uses
 *   app.onus.social              the phone app from Google Play loads its screens here (Pages branch "app")
 *   *.onus-2rv.pages.dev         test builds and tries
 * The last two have no Discord settings of their own.
 */
export const SITE = "https://onus.social";
export const APP_HOST = "app.onus.social";

export function isAppAddress(host: string): boolean {
  return host === APP_HOST || host.endsWith(".onus-2rv.pages.dev");
}

/** The start of a link people send to others: always the website, also when it is copied inside the app. */
export function shareOrigin(at: { hostname: string; origin: string } | undefined = typeof window === "undefined" ? undefined : window.location): string {
  return !at || isAppAddress(at.hostname) ? SITE : at.origin;
}
