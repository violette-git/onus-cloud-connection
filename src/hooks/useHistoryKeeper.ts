import { useEffect } from "react";
import { useAuth } from "../auth/AuthProvider";
import { setHistoryToken, startHistory } from "../lib/history";

/** Notes what the person signed in hears, if they turned their listening history on (src/lib/history.ts). */
export function useHistoryKeeper(): void {
  const { user, session } = useAuth();
  const uid = user?.id;
  const token = session?.access_token ?? null;
  useEffect(() => setHistoryToken(token), [token]);
  useEffect(() => (uid ? startHistory(uid) : undefined), [uid]);
}
