/** Sits in the layout of the website and of the app, and loads the tour only for someone who is about to see it. */
import { Suspense, lazy, useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { setTourOpen, tourIsDue, useTourOpen } from "./state";

const Tour = lazy(() => import("./Tour"));

export function TourGate() {
  const { user, profile, profileLoading } = useAuth();
  const { pathname } = useLocation();
  const open = useTourOpen();
  // Only at the front door. Someone who signed up to like a song goes back to that song first.
  const due = pathname === "/" && Boolean(profile) && !profileLoading && tourIsDue(user, Date.now());
  useEffect(() => {
    if (due) setTourOpen(true);
  }, [due]);
  useEffect(() => {
    if (!user) setTourOpen(false);
  }, [user]);
  if (!open || !user) return null;
  return (
    <Suspense fallback={null}>
      <Tour />
    </Suspense>
  );
}
