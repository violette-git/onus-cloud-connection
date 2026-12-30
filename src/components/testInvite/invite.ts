import { useCallback, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lookAgain } from "../../hooks/useWaiting";
import { friendlyError } from "../../lib/errors";
import { ASK_AGAIN_MS, TIMES, type InviteAnswer, type TestInvite } from "../../lib/features/new/testInvite";
import { supabase } from "../../lib/supabase";

const KEY = "onus.testInvite.again";
/** When "Later" is over on this device, or null. */
export function askAgainAt(uid: string): number | null {
  try {
    const [who, at] = (localStorage.getItem(KEY) ?? "").split(" ");
    return who === uid && Number(at) > 0 ? Number(at) : null;
  } catch {
    return null;
  }
}
function keepAgain(uid: string, at: number | null) {
  try {
    if (at) localStorage.setItem(KEY, `${uid} ${at}`);
    else localStorage.removeItem(KEY);
  } catch {
    /* no storage: the invite still waits in Settings */
  }
}

async function send(answer: InviteAnswer, email?: string): Promise<TestInvite | null> {
  const { data, error } = await supabase.rpc("test_invite_answer", email ? { p_answer: answer, p_email: email } : { p_answer: answer });
  if (error) throw error;
  return (data as TestInvite | null) ?? null;
}
export const answerQuietly = (answer: InviteAnswer): Promise<unknown> => send(answer).catch(() => undefined);

export function useTestInvite(uid: string) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<InviteAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["test-invite", uid],
    queryFn: async () => {
      const { data, error: e } = await supabase.rpc("my_test_invite");
      if (e) throw e;
      return (data as TestInvite | null) ?? null;
    },
    refetchOnMount: "always",
    retry: 1,
  });
  const act = useCallback(
    async (answer: InviteAnswer, email?: string): Promise<boolean> => {
      setBusy(answer);
      setError(null);
      try {
        // Kept first: whoever says Later is often gone before the server has answered.
        const was = qc.getQueryData<TestInvite | null>(["test-invite", uid]);
        keepAgain(uid, answer === "later" && was?.state === "asked" && was.laters + 1 < TIMES ? Date.now() + ASK_AGAIN_MS : null);
        const now = await send(answer, email);
        qc.setQueryData(["test-invite", uid], now);
        void lookAgain(qc);
        void qc.invalidateQueries({ queryKey: ["notifications"] });
        return true;
      } catch (e) {
        setError(friendlyError(e));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [qc, uid],
  );
  return { q, act, busy, error, clearError: () => setError(null) };
}
