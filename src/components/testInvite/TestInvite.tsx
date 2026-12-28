import { Suspense, lazy, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { useWaiting } from "../../hooks/useWaiting";
import { isInviteKind } from "../../lib/features/new/testInvite";
import { answerQuietly, askAgainAt } from "./invite";
import { inInstalledApp } from "./where";

const Ticket = lazy(() => import("./Ticket").then((m) => ({ default: m.PopTicket })));

/**
 * Opens the invite to the Android test on the website. It asks the server nothing until the look for what waits
 * (useWaiting) says that an invite or a link is there, so it costs nobody else anything. Inside the installed app
 * it never opens: whoever is there has the app already.
 */
export function TestInvite() {
  const { user } = useAuth();
  const { kinds } = useWaiting();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const uid = user?.id;
  const again = uid ? askAgainAt(uid) : null;
  const news = kinds.some(isInviteKind);
  const app = inInstalledApp();
  // Settings has the whole invite on the page, and signing in is no moment for it.
  const elsewhere = /^\/(auth|settings)(\/|$)/.test(pathname);
  const due = Boolean(uid) && !elsewhere && (news || (again !== null && again < Date.now()));

  useEffect(() => {
    if (due && !app) setOpen(true);
    if (due && app && news) void answerQuietly("app");
  }, [due, app, news]);
  useEffect(() => {
    if (!uid || elsewhere) setOpen(false);
  }, [uid, elsewhere]);

  if (!open || !uid || app) return null;
  return (
    <Suspense fallback={null}>
      <Ticket key={uid} uid={uid} onClose={() => setOpen(false)} />
    </Suspense>
  );
}
