import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { trackPageView } from "../lib/track";

/** Counts one page view per route change (src/lib/track.ts). Owner console pages (/admin) are not counted. */
export function usePageViews(): void {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === "/admin" || pathname.startsWith("/admin/")) return;
    trackPageView(pathname);
  }, [pathname]);
}
