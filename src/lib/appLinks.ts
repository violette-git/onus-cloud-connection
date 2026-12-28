/** Where a link that came in from the phone takes the open app. No runtime imports: scripts/app-links-test.mjs loads this file. */
export function linkMove(path: unknown, here: string): { path: string; replace: boolean } | null {
  // The phone's side already checked it (OnusLink.kt). Still only ever a page of ONUS: one slash, then no second one.
  if (typeof path !== "string" || !/^\/(?![/\\])/.test(path)) return null;
  // The page that is open already: no second copy of it behind the Back button.
  return { path, replace: path === here };
}
