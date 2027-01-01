import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { safeNext } from "../lib/safeNext";
import type { Profile } from "../lib/types";
import { Pass, PassName, PassPage, PassTabs } from "../components/AuthPass";
import { FormError, PasswordField, TextField, focusFirstInvalid } from "../components/Field";
import { SocialSignIn } from "../components/SocialLogins";
import { useTitle } from "../hooks/useDocumentTitle";
import { useFlag } from "../lib/flags";
import { track } from "../lib/track";
import { FOUND_VIA_OPTIONS, FOUND_VIA_OTHER_MAX, foundViaMetadata } from "../lib/foundVia";

type Mode = "signin" | "signup" | "link" | "forgot";

const TAB_TITLES: Record<Mode, string> = {
  signin: "Sign in",
  signup: "Create an account",
  link: "Sign in with a link",
  forgot: "Reset your password",
};

export default function AuthPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const initial = params.get("mode");
  const [mode, setMode] = useState<Mode>(initial === "signup" || initial === "link" || initial === "forgot" ? initial : "signin");
  const next = safeNext(params.get("next"));
  // Set by the page itself, so a redirect here from a signed-in page (Settings, Inbox) never keeps that page's tab title.
  useTitle(TAB_TITLES[mode]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [handle, setHandle] = useState("");
  // Creating an account takes two short steps: email and password, then the handle.
  const [step, setStep] = useState<1 | 2>(1);
  // "How did you find ONUS?" (optional, nothing picked by default).
  const [foundVia, setFoundVia] = useState("");
  const [foundViaOther, setFoundViaOther] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; handle?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<null | { title: string; body: string }>(null);
  // The owner's "New sign-ups" switch (feature_flags.signups, /admin/flags). Sign-in always works.
  const signupsOn = useFlag("signups");
  const signupPaused = mode === "signup" && !signupsOn;

  useEffect(() => {
    if (!loading && user && !sent) navigate(next, { replace: true });
  }, [user, loading, navigate, next, sent]);

  const switchMode = (m: Mode) => {
    setMode(m);
    setStep(1);
    setErrors({});
    setServerError(null);
    const p = new URLSearchParams(params);
    if (m === "signin") p.delete("mode");
    else p.set("mode", m);
    setParams(p, { replace: true });
  };

  const redirect = `${typeof window === "undefined" ? "" : window.location.origin}${next}`;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const errs: typeof errors = {};
    const em = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(em)) errs.email = em ? "Check the email address. It should look like you@example.com." : "Enter your email address.";
    if ((mode === "signin" || mode === "signup") && password.length < (mode === "signup" ? 8 : 1))
      errs.password = mode === "signup" ? "Use at least 8 characters." : "Enter your password.";
    if (mode === "signup" && step === 2) {
      if (!LIMITS.handle.pattern.test(handle.trim()))
        errs.handle = handle.trim().length < 3 ? "Use at least 3 characters." : "Use only letters, numbers and underscores (_), up to 24.";
    }
    if (signupPaused) return;
    setErrors(errs);
    if (Object.keys(errs).length) {
      if (errs.email || errs.password) setStep(1);
      focusFirstInvalid(form);
      return;
    }
    if (mode === "signup" && step === 1) {
      setServerError(null);
      setStep(2);
      return;
    }

    setBusy(true);
    setServerError(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password });
        if (error) throw error;
        navigate(next, { replace: true });
      } else if (mode === "signup") {
        // Say a handle is taken now, instead of quietly adding numbers to it. If this can't be read, sign-up still works.
        const { data: taken } = await supabase.from("profiles").select("id").eq("handle", handle.trim()).maybeSingle();
        if (taken) {
          setErrors({ handle: "That handle is taken. Try another one." });
          focusFirstInvalid(form);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: em,
          password,
          options: {
            emailRedirectTo: redirect,
            data: { handle: handle.trim(), display_name: handle.trim(), ...foundViaMetadata(foundVia, foundViaOther) },
          },
        });
        if (error) throw error;
        track("signup");
        if (data.session && data.user) {
          // The handle may have received a suffix if it was taken: read it back.
          const { data: prof } = await supabase.from("profiles").select("handle").eq("id", data.user.id).maybeSingle();
          const finalHandle = (prof as Pick<Profile, "handle"> | null)?.handle;
          if (finalHandle && finalHandle.toLowerCase() !== handle.trim().toLowerCase()) {
            setSent({ title: "Welcome to ONUS", body: `@${handle.trim()} was taken, so your handle is @${finalHandle}. You can change it in Settings.` });
          } else {
            // The front page opens the tour for a new account (src/tour).
            navigate(next, { replace: true });
          }
        } else {
          setSent({ title: "Check your email", body: `We sent a confirmation link to ${em}. Open it on this device to finish creating your account.` });
        }
      } else if (mode === "link") {
        const { error } = await supabase.auth.signInWithOtp({ email: em, options: { emailRedirectTo: redirect, shouldCreateUser: false } });
        if (error) throw error;
        setSent({ title: "Check your email", body: `If an account uses ${em}, a sign-in link is on its way. It works once and expires soon.` });
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: `${window.location.origin}/reset` });
        if (error) throw error;
        setSent({ title: "Check your email", body: `If an account uses ${em}, we sent a link to choose a new password.` });
      }
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const words: Record<Mode, { title: string; cta: string; sub?: string }> = {
    signin: { title: "Welcome back", cta: "Sign in" },
    signup: step === 1 ? { title: "Get on the air", cta: "Next: pick your handle" } : { title: "Put your name on it", cta: "Create account" },
    link: { title: "Skip the password", cta: "Email me a link", sub: "We'll email you a link that signs you in. It works once." },
    forgot: { title: "Reset your password", cta: "Send reset link", sub: "We'll email you a link to choose a new one." },
  };
  const w = words[mode];
  const main = mode === "signin" || (mode === "signup" && step === 1);
  const picking = mode === "signup" && step === 2;

  // Start typing right away on the handle step.
  const handleRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picking) handleRef.current?.querySelector("input")?.focus();
  }, [picking]);

  const small = (
    <>
      By creating an account, you agree to the{" "}
      <Link to="/terms" className="link">
        Terms
      </Link>{" "}
      and{" "}
      <Link to="/privacy" className="link">
        Privacy notice
      </Link>
      .
    </>
  );

  if (sent)
    return (
      <PassPage>
        <Pass>
          <div className="text-center">
            <h1>{sent.title}</h1>
            <p className="mt-3 text-sm" role="status">
              {sent.body}
            </p>
            {user ? (
              <button type="button" className="pass-go mt-5" onClick={() => navigate("/settings")}>
                Set up your profile
              </button>
            ) : (
              <button
                type="button"
                className="pass-go mt-5"
                onClick={() => {
                  setSent(null);
                  switchMode("signin");
                }}
              >
                Back to sign in
              </button>
            )}
          </div>
        </Pass>
      </PassPage>
    );

  return (
    <PassPage below={small}>
      <Pass
        tabs={
          <PassTabs<"signin" | "signup">
            tabs={[
              { key: "signin", label: "Sign in" },
              { key: "signup", label: "Create account" },
            ]}
            value={mode === "signup" ? "signup" : "signin"}
            onChange={switchMode}
          />
        }
      >
        {signupPaused ? (
          <>
            <h1>Back soon</h1>
            <p className="mt-3 text-sm">New sign-ups are paused for now. You can still sign in.</p>
            <button type="button" className="pass-go mt-5" onClick={() => switchMode("signin")}>
              Go to sign in
            </button>
          </>
        ) : (
          <>
            <h1>{w.title}</h1>
            {w.sub && <p className="mt-2 text-sm">{w.sub}</p>}
            {main && <SocialSignIn next={next} />}

            <form onSubmit={submit} noValidate className="mt-4 space-y-3.5">
              {picking && (
                <div ref={handleRef} className="space-y-3.5">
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
                    error={errors.handle}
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
                </div>
              )}
              {/* Kept in the form on the handle step too, so a password manager saves the right email and password. */}
              <div className="space-y-3.5" hidden={picking}>
                <TextField
                  label="Email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete={mode === "signup" ? "email" : "username"}
                  inputMode="email"
                  placeholder="you@example.com"
                  error={errors.email}
                />
                {(mode === "signin" || mode === "signup") && (
                  <PasswordField
                    label="Password"
                    value={password}
                    onChange={setPassword}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    hint={mode === "signup" ? "At least 8 characters." : undefined}
                    error={errors.password}
                  />
                )}
              </div>
              <FormError message={serverError} />
              <button type="submit" className="pass-go" disabled={busy} aria-busy={busy || undefined}>
                {busy && <Loader2 className="h-4 w-4 moving:animate-spin" aria-hidden />}
                {w.cta}
              </button>
            </form>

            {mode === "signin" && (
              <div className="-mb-2 mt-1 flex justify-between gap-4">
                <button type="button" onClick={() => switchMode("forgot")} className="pass-quiet">
                  Forgot password?
                </button>
                <button type="button" onClick={() => switchMode("link")} className="pass-quiet">
                  Email me a link
                </button>
              </div>
            )}
            {mode === "signin" && (
              <div className="-mb-2 -mt-2 text-center">
                <Link to="/help/sign-in-problems" className="pass-quiet">
                  Can't get in?
                </Link>
              </div>
            )}
            {(picking || mode === "link" || mode === "forgot") && (
              <div className="-mb-2 mt-1 text-center">
                <button type="button" onClick={() => (picking ? setStep(1) : switchMode("signin"))} className="pass-quiet">
                  {picking ? "Back to email and password" : "Back to sign in"}
                </button>
              </div>
            )}
          </>
        )}
      </Pass>
    </PassPage>
  );
}
