import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const TITLES: Array<[RegExp, string]> = [
  [/^\/$/, "ONUS: custom songs and collabs from Suno creators"],
  [/^\/requests\/new$/, "Request a song · ONUS"],
  [/^\/requests\/[^/]+$/, "Song request · ONUS"],
  [/^\/requests$/, "Song requests · ONUS"],
  [/^\/collabs\/new$/, "Start a collab · ONUS"],
  [/^\/collabs\/[^/]+$/, "Collab · ONUS"],
  [/^\/collabs$/, "Collabs · ONUS"],
  [/^\/u\/[^/]+$/, "Profile · ONUS"],
  [/^\/inbox/, "Inbox · ONUS"],
  [/^\/settings$/, "Settings · ONUS"],
  [/^\/auth$/, "Sign in · ONUS"],
  [/^\/reset$/, "Reset password · ONUS"],
  [/^\/terms$/, "Terms · ONUS"],
  [/^\/privacy$/, "Privacy · ONUS"],
];

/** Default title per route; pages with real content can refine it with useTitle. */
export function useDocumentTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = TITLES.find(([re]) => re.test(pathname));
    document.title = match ? match[1] : "Page not found · ONUS";
  }, [pathname]);
}

export function useTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return;
    // Run after the route-level default title effect, which fires later in the same commit.
    queueMicrotask(() => {
      document.title = `${title} · ONUS`;
    });
  }, [title]);
}
