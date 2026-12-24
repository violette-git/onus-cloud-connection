import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Pass, PassPage } from "../components/AuthPass";
import { PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { useAuth } from "../auth/AuthProvider";
import { finishSocial, type SocialFinish } from "../lib/socialAuth";
import { hasStarterHandle, isFreshAccount, providerLabel, socialErrorText } from "../lib/socialAuthCore";
import { supabase } from "../lib/supabase";
import { track } from "../lib/track";
import type { Profile } from "../lib/types";

/** Where Google, GitHub and the others send people back. Finishes the sign-in, then moves on by itself. */
export default function AuthCallbackPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [failed, setFailed] = useState<Extract<SocialFinish, { ok: false }> | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const done = await finishSocial(window.location.search, window.location.hash);
      if (!active) return;
      if (!done.ok) {
        // Drop the used address, so a reload does not try it again.
        window.history.replaceState(window.history.state, "", window.location.pathname);
        setFailed(done);
        return;
      }
      if (done.linked) {
        await queryClient.invalidateQueries({ queryKey: ["login-identities"] });
        toast.success(`${providerLabel(done.provider)} is connected. You can sign in with it from now on.`);
        navigate("/settings", { replace: true });
        return;
      }
      const { data } = await supabase.from("profiles").select("handle").eq("id", done.userId).maybeSingle();
      if (!active) return;
      const starter = hasStarterHandle(done.userId, (data as Pick<Profile, "handle"> | null)?.handle);
      if (starter && isFreshAccount(done.createdAt, Date.now())) track("signup");
      navigate(starter ? `/auth/welcome?via=${done.provider}&next=${encodeURIComponent(done.next)}` : done.next, { replace: true });
    })();
    return () => {
      active = false;
    };
  }, [navigate, queryClient, toast]);

  if (!failed) return <PageLoading />;

  const linking = failed.linking && Boolean(user);
  return (
    <PassPage radio={false}>
      <Pass>
        <div className="text-center">
          <h1>{linking ? "Not connected" : "You're not signed in yet"}</h1>
          <p className="mt-3 text-sm" role="alert">
            {socialErrorText(failed.error, failed.provider, failed.linking)}
          </p>
          <button
            type="button"
            className="pass-go mt-5"
            onClick={() => navigate(linking ? "/settings" : `/auth?next=${encodeURIComponent(failed.next)}`, { replace: true })}
          >
            {linking ? "Back to Settings" : "Back to sign in"}
          </button>
        </div>
      </Pass>
    </PassPage>
  );
}
