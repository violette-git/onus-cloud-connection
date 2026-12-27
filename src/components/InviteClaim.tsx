import { useEffect } from "react";
import { useAuth } from "../auth/AuthProvider";

/** Somebody who came through an invite link and has an account now: said once, then forgotten on this device. */
export function InviteClaim() {
  const { user } = useAuth();
  const uid = user?.id;
  useEffect(() => {
    if (uid && localStorage.getItem("onus:invited-by")) void import("../lib/features/together").then((m) => m.claimInvite()).catch(() => undefined);
  }, [uid]);
  return null;
}
