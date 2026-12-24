import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { ConfirmDialog } from "../components/Dialog";
import { FormError, TextField, focusFirstInvalid } from "../components/Field";
import { ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button } from "../components/ui";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { deleteMyAccount } from "../lib/features/account";
import { safeNext } from "../lib/safeNext";
import { hasStarterHandle, isFreshAccount, isSocialProvider, providerLabel } from "../lib/socialAuthCore";
import { supabase } from "../lib/supabase";

/**
 * After a first sign-in with Google, GitHub and the others: pick a handle. Also the moment to catch someone
 * who already has an ONUS account under another email, before anything is on the new one.
 */
export default function AuthWelcomePage() {
  const { user, loading, profile, profileLoading, profileError, refreshProfile, signOut } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const next = safeNext(params.get("next"));
  const via = params.get("via");
  const service = isSocialProvider(via) ? providerLabel(via) : null;

  const [handle, setHandle] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState<{ handle?: string; name?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  // Only an account made in the last hour can be undone here. Read after mount, so the clock is the browser's.
  const [fresh, setFresh] = useState(false);
  useEffect(() => setFresh(isFreshAccount(user?.created_at, Date.now())), [user?.created_at]);

  // The page checks for a signed-in person itself: going back to the other account signs out first and then
  // picks where to go, and a guard around the page would send people to a different place at that moment.
  if (loading || profileLoading || (undoing && !user)) return <PageLoading />;
  if (!user) return <Navigate to="/auth" replace />;
  if (profileError || !profile)
    return (
      <div className="container-onus py-12">
        <ErrorState error={profileError ?? new Error("Your profile is still being set up. Try again in a moment.")} onRetry={() => void refreshProfile()} />
      </div>
    );
  // Someone who already picked a handle has nothing to do here.
  if (!busy && !undoing && !hasStarterHandle(user.id, profile.handle)) return <Navigate to={next} replace />;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const h = handle.trim();
    const errs: typeof errors = {};
    if (!LIMITS.handle.pattern.test(h)) errs.handle = h.length < 3 ? "Use at least 3 characters." : "Use only letters, numbers and underscores (_), up to 24.";
    if (name.trim().length > LIMITS.displayName) errs.name = `Keep it under ${LIMITS.displayName} characters.`;
    setErrors(errs);
    if (Object.keys(errs).length) return focusFirstInvalid(form);
    setBusy(true);
    setServerError(null);
    const { error } = await supabase
      .from("profiles")
      .update({ handle: h, display_name: name.trim() || h })
      .eq("id", user.id);
    if (error) {
      setBusy(false);
      if (error.code === "23505") {
        setErrors({ handle: "That handle is taken. Try another one." });
        focusFirstInvalid(form);
      } else setServerError(friendlyError(error));
      return;
    }
    await refreshProfile();
    navigate(next, { replace: true });
  };

  const undo = async () => {
    setUndoing(true);
    setUndoError(null);
    try {
      await deleteMyAccount(profile.handle);
    } catch (err) {
      setUndoError(friendlyError(err));
      setUndoing(false);
      return;
    }
    await signOut();
    queryClient.clear();
    toast.success(`The new account is gone. Sign in the way you did before, then connect ${service ?? "the other account"} here.`);
    navigate(`/auth?next=${encodeURIComponent("/settings")}`, { replace: true });
  };

  return (
    <div className="container-onus py-12 sm:py-20">
      <div className="mx-auto max-w-md">
        <div className="card p-6 sm:p-8">
          <h1 className="text-center text-2xl font-extrabold">Pick your handle</h1>
          <p className="mt-2 text-center text-sm text-fg-muted">
            You're in{service ? ` with ${service}` : ""}. This is the name people see on your songs, and it's the only thing left to do.
          </p>
          <form onSubmit={submit} noValidate className="mt-7 space-y-5">
            <TextField
              label="Handle"
              prefix="@"
              value={handle}
              onChange={(e) => setHandle(e.target.value.replace(/\s/g, ""))}
              maxLength={LIMITS.handle.max}
              autoComplete="username"
              placeholder="your_name"
              hint="Your public name, used in your page link (/u/your_name). 3 to 24 letters, numbers or underscores. You can change it later."
              error={errors.handle}
            />
            <TextField
              label="Display name"
              optional
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={LIMITS.displayName}
              autoComplete="nickname"
              hint="The name people see on your posts. Leave it empty to use your handle."
              error={errors.name}
            />
            <FormError message={serverError} />
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              Save and continue
            </Button>
          </form>
          <div className="mt-3 text-center">
            <Button variant="ghost" onClick={() => navigate(next, { replace: true })}>
              Skip for now
            </Button>
          </div>
        </div>
        {fresh && (
          <div className="mt-6 rounded-card border border-ink-600 bg-ink-850 p-5 text-sm">
            <p className="font-semibold">Already have an ONUS account?</p>
            <p className="mt-1 text-fg-muted">
              No account here uses {user.email ? <span className="break-all text-fg-soft">{user.email}</span> : "this email"}, so this is a new, empty one. If your songs are on another
              account, go back to it and connect {service ?? "this sign-in"} there.
            </p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => setAsking(true)}>
              Use my other account
            </Button>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void undo()}
        title="Remove this new account?"
        description={`The new, empty account made just now is deleted. Then you sign in to your other account and connect ${service ?? "this sign-in"} in Settings.`}
        confirmLabel="Remove it and go back"
        cancelLabel="Keep the new one"
        danger
        loading={undoing}
        error={undoError}
      />
    </div>
  );
}
