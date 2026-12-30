import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { Pass, PassName, PassPage } from "../components/AuthPass";
import { ConfirmDialog } from "../components/Dialog";
import { FormError, TextField, focusFirstInvalid } from "../components/Field";
import { ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { deleteMyAccount } from "../lib/features/account";
import { FOUND_VIA_OPTIONS, FOUND_VIA_OTHER_MAX, foundViaMetadata } from "../lib/foundVia";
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
  const [foundVia, setFoundVia] = useState("");
  const [foundViaOther, setFoundViaOther] = useState("");
  const [error, setError] = useState<string | undefined>();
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

  // Optional, and never in the way: when it can't be saved, the person still gets in.
  const keepSource = async () => {
    const answer = foundViaMetadata(foundVia, foundViaOther);
    if (!answer.found_via) return;
    try {
      await supabase.rpc("signup_source_set", { p_found_via: answer.found_via, p_other: answer.found_via_other ?? null });
    } catch {
      /* not worth stopping for */
    }
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const h = handle.trim();
    const bad = LIMITS.handle.pattern.test(h) ? undefined : h.length < 3 ? "Use at least 3 characters." : "Use only letters, numbers and underscores (_), up to 24.";
    setError(bad);
    if (bad) return focusFirstInvalid(form);
    setBusy(true);
    setServerError(null);
    const saved = await supabase.from("profiles").update({ handle: h, display_name: h }).eq("id", user.id);
    if (saved.error) {
      setBusy(false);
      if (saved.error.code === "23505") {
        setError("That handle is taken. Try another one.");
        focusFirstInvalid(form);
      } else setServerError(friendlyError(saved.error));
      return;
    }
    await keepSource();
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
    <PassPage
      radio={false}
      below={
        fresh && (
          <>
            No account here uses {user.email ? <span className="break-all text-fg-soft">{user.email}</span> : "this email"}, so this one is new.
            <br />
            <button type="button" className="link mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold" onClick={() => setAsking(true)}>
              Use my other account
            </button>
          </>
        )
      }
    >
      <Pass>
        <h1>Put your name on it</h1>
        <p className="mt-2 text-sm">You're in{service ? ` with ${service}` : ""}. Pick the name people see on your songs.</p>
        <form onSubmit={submit} noValidate className="mt-4 space-y-3.5">
          <PassName handle={handle} />
          <TextField
            label="Handle"
            prefix="@"
            value={handle}
            onChange={(e) => setHandle(e.target.value.replace(/\s/g, ""))}
            maxLength={LIMITS.handle.max}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="your_name"
            hint="3 to 24 letters, numbers or _. You can change it later."
            error={error}
          />
          <div>
            <label htmlFor="found-via" className="field-label">
              How did you find ONUS? <span className="font-normal">(optional)</span>
            </label>
            <select id="found-via" className="input" value={foundVia} onChange={(e) => setFoundVia(e.target.value)}>
              <option value="">Pick one</option>
              {FOUND_VIA_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          {foundVia === "other" && (
            <TextField label="Where?" optional value={foundViaOther} onChange={(e) => setFoundViaOther(e.target.value)} maxLength={FOUND_VIA_OTHER_MAX} placeholder="A podcast, a forum, a playlist" />
          )}
          <FormError message={serverError} />
          <button type="submit" className="pass-go" disabled={busy} aria-busy={busy || undefined}>
            {busy && <Loader2 className="h-4 w-4 moving:animate-spin" aria-hidden />}
            Save and continue
          </button>
        </form>
        <div className="-mb-2 mt-1 text-center">
          <button type="button" className="pass-quiet" onClick={() => void keepSource().then(() => navigate(next, { replace: true }))}>
            Skip for now
          </button>
        </div>
        <p className="mt-3 text-center text-xs">
          By using your new account, you agree to the{" "}
          <Link to="/terms" className="link">
            Terms
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="link">
            Privacy notice
          </Link>
          .
        </p>
      </Pass>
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
    </PassPage>
  );
}
