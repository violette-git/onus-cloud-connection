import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { safeNext } from "../lib/safeNext";
import type { Profile } from "../lib/types";
import { LogoLockup } from "../components/Logo";
import { FormError, PasswordField, TextField, focusFirstInvalid } from "../components/Field";
import { Segmented } from "../components/Filters";
import { SocialSignIn } from "../components/SocialLogins";
import { Button } from "../components/ui";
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
  const [name, setName] = useState("");
  // "How did you find ONUS?" (optional, nothing picked by default).
  const [foundVia, setFoundVia] = useState("");
  const [foundViaOther, setFoundViaOther] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; handle?: string; name?: string }>({});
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
    if (mode === "signup") {
      if (!LIMITS.handle.pattern.test(handle.trim()))
        errs.handle = handle.trim().length < 3 ? "Use at least 3 characters." : "Use only letters, numbers and underscores (_), up to 24.";
      if (name.trim().length > LIMITS.displayName) errs.name = `Keep it under ${LIMITS.displayName} characters.`;
    }
    if (signupPaused) return;
    setErrors(errs);
    if (Object.keys(errs).length) {
      focusFirstInvalid(form);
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
        const { data, error } = await supabase.auth.signUp({
          email: em,
          password,
          options: {
            emailRedirectTo: redirect,
            data: { handle: handle.trim(), display_name: name.trim() || handle.trim(), ...foundViaMetadata(foundVia, foundViaOther) },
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
            navigate(next === "/" ? "/settings" : next, { replace: true });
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

  const headings: Record<Mode, { title: string; sub: string; cta: string }> = {
    signin: { title: "Welcome back", sub: "Sign in to send songs to the radio, find collaborators and message people.", cta: "Sign in" },
    signup: { title: "Create your account", sub: "Free to join. Send your songs to the 24/7 radio, find collaborators and talk with other AI musicians.", cta: "Create account" },
    link: { title: "Sign in with a link", sub: "We will email you a one-time sign-in link. No password needed.", cta: "Email me a link" },
    forgot: { title: "Reset your password", sub: "Enter your email and we will send you a reset link.", cta: "Send reset link" },
  };
  const h = headings[mode];

  return (
    <div className="container-onus py-12 sm:py-20">
      <div className="mx-auto max-w-md">
        <div className="flex justify-center">
          <LogoLockup size="md" />
        </div>
        <div className="card mt-8 p-6 sm:p-8">
          {sent ? (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center border-[1.5px] border-line text-fg-soft">
                <MailCheck className="h-6 w-6" aria-hidden />
              </div>
              <h1 className="mt-5 text-2xl font-extrabold">{sent.title}</h1>
              <p className="mt-2 text-sm text-fg-muted">{sent.body}</p>
              <div className="mt-6 flex flex-col gap-2">
                {user ? (
                  <Button onClick={() => navigate("/settings")}>Set up your profile</Button>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSent(null);
                      switchMode("signin");
                    }}
                  >
                    Back to sign in
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              {(mode === "signin" || mode === "signup") && (
                <div className="mb-6 flex justify-center">
                  <Segmented<Mode>
                    label="Account"
                    options={[
                      { key: "signin", label: "Sign in" },
                      { key: "signup", label: "Create account" },
                    ]}
                    value={mode}
                    onChange={switchMode}
                  />
                </div>
              )}
              {signupPaused ? (
                <div className="text-center">
                  <h1 className="text-2xl font-extrabold">{h.title}</h1>
                  <p className="mt-3 text-sm text-fg-muted">New sign-ups are paused for now. You can still sign in.</p>
                  <Button variant="secondary" className="mt-6" onClick={() => switchMode("signin")}>
                    Go to sign in
                  </Button>
                </div>
              ) : (
                <>
                  <h1 className="text-center text-2xl font-extrabold">{h.title}</h1>
                  <p className="mt-2 text-center text-sm text-fg-muted">{h.sub}</p>
                  {(mode === "signin" || mode === "signup") && <SocialSignIn next={next} />}

                  <form onSubmit={submit} noValidate className="mt-7 space-y-5">
                    {mode === "signup" && (
                      <>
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
                      </>
                    )}
                    <TextField
                      label="Email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      inputMode="email"
                      placeholder="you@example.com"
                      error={errors.email}
                    />
                    {(mode === "signin" || mode === "signup") && (
                      <div>
                        <PasswordField
                          label="Password"
                          value={password}
                          onChange={setPassword}
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          hint={mode === "signup" ? "At least 8 characters. A password manager can make and remember one for you." : undefined}
                          error={errors.password}
                        />
                        {mode === "signin" && (
                          <div className="mt-2 text-right">
                            <button type="button" onClick={() => switchMode("forgot")} className="btn-quiet -mr-2.5 text-sm">
                              Forgot password?
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    {mode === "signup" && (
                      <div className="space-y-3">
                        <div>
                          <label htmlFor="found-via" className="field-label">
                            How did you find ONUS?
                            <span className="ml-1.5 font-normal text-fg-subtle">(optional)</span>
                          </label>
                          <select id="found-via" className="input h-10 py-0" value={foundVia} onChange={(e) => setFoundVia(e.target.value)}>
                            <option value="">Pick one</option>
                            {FOUND_VIA_OPTIONS.map((o) => (
                              <option key={o.key} value={o.key}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {foundVia === "other" && (
                          <TextField
                            label="Where?"
                            optional
                            value={foundViaOther}
                            onChange={(e) => setFoundViaOther(e.target.value)}
                            maxLength={FOUND_VIA_OTHER_MAX}
                            placeholder="A podcast, a forum, a playlist"
                          />
                        )}
                      </div>
                    )}
                    <FormError message={serverError} />
                    <Button type="submit" size="lg" className="w-full" loading={busy}>
                      {h.cta}
                    </Button>
                  </form>

                  <div className="mt-6 border-t border-ink-600 pt-5 text-center text-sm text-fg-muted">
                    {mode === "signin" && (
                      <>
                        <p className="mb-2 text-xs text-fg-subtle">Hard to remember passwords? Skip it:</p>
                        <button type="button" onClick={() => switchMode("link")} className="link inline-flex min-h-[32px] items-center">
                          Email me a sign-in link instead
                        </button>
                      </>
                    )}
                    {mode === "signup" && (
                      <p className="text-xs text-fg-subtle">
                        By creating an account you agree to the{" "}
                        <Link to="/terms" className="link">
                          Terms
                        </Link>{" "}
                        and{" "}
                        <Link to="/privacy" className="link">
                          Privacy notice
                        </Link>
                        .
                      </p>
                    )}
                    {(mode === "link" || mode === "forgot") && (
                      <button type="button" onClick={() => switchMode("signin")} className="link inline-flex min-h-[32px] items-center">
                        Back to sign in with a password
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
