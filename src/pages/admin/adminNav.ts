/** What the shell knows and the phone menu shows: the pages this role may open and what waits on them. */
import { createContext, useContext, useSyncExternalStore, type ComponentType } from "react";
import { isAppShell } from "../../app/shell";
import type { AdminOverview } from "../../lib/features/admin";

export interface MenuItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** How many wait there. Undefined when nothing can wait, or while the numbers load. */
  n?: number;
  /** The page is a queue: it stands on top of the menu with its number, also when it is empty. */
  queue?: boolean;
}
export interface AdminNav {
  groups: Array<{ group: string; items: MenuItem[] }>;
  kpis?: AdminOverview["kpis"];
}
/** The console stands inside the app's frame there. The website's copy of this file answers false. */
export const inApp = isAppShell;

export const AdminNavContext = createContext<AdminNav>({ groups: [] });
export const useAdminNav = () => useContext(AdminNavContext);

/** Where "back to ONUS" goes: the You tab holds the Admin row in the app. */
export const homeOf = () => (inApp() ? "/you" : "/");

/**
 * Room for the side menu? The app's own tabs can stand on the left of an open fold, so it needs more width there, and
 * a phone on its side is wide but far too low.
 */
const query = () => `(min-width: ${inApp() ? 1100 : 860}px) and (min-height: 500px)`;
const watch = (cb: () => void) => {
  const m = window.matchMedia(query());
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export const useSideMenu = () => useSyncExternalStore(watch, () => window.matchMedia(query()).matches, () => true);
