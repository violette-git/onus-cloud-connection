import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { KeyRound } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { FormError, PasswordField, focusFirstInvalid } from "../components/Field";
import { PageLoading } from "../components/States";
import { Button, ButtonLink } from "../components/ui";

export default function ResetPage() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const errs: typeof errors = {};
    if (password.length < 8) errs.password = "Use at least 8 characters.";
    if (confirm !== password) errs.confirm = "The two passwords are different. Use Show to compare them.";
    setErrors(errs);
    if (Object.keys(errs).length) {
      focusFirstInvalid(form);
      return;
    }
    setBusy(true);
    setServerError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setServerError(friendlyError(error));
    else setDone(true);
  };

  if (loading) return <PageLoading />;

  return (
    <div className="container-onus py-12 sm:py-20">
      <div className="card mx-auto max-w-md p-6 sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-text">
          <KeyRound className="h-6 w-6" aria-hidden />
        </div>
        {!user ? (
          <div className="text-center">
            <h1 className="mt-5 text-2xl font-extrabold">Reset link needed</h1>
            <p className="mt-2 text-sm text-fg-muted">
              Open this page from the reset link in your email. If the link expired, request a new one.
            </p>
            <ButtonLink to="/auth?mode=forgot" className="mt-6 w-full">
              Send a new reset link
            </ButtonLink>
          </div>
        ) : done ? (
          <div className="text-center">
            <h1 className="mt-5 text-2xl font-extrabold">Password updated</h1>
            <p className="mt-2 text-sm text-fg-muted">You are signed in with your new password.</p>
            <Button className="mt-6 w-full" onClick={() => navigate("/")}>
              Continue
            </Button>
          </div>
        ) : (
          <>
            <h1 className="mt-5 text-center text-2xl font-extrabold">Choose a new password</h1>
            <p className="mt-2 text-center text-sm text-fg-muted">For {user.email}</p>
            <form onSubmit={submit} noValidate className="mt-7 space-y-5">
              <PasswordField label="New password" autoComplete="new-password" value={password} onChange={setPassword} hint="At least 8 characters." error={errors.password} />
              <PasswordField
                label="Type the new password again"
                autoComplete="new-password"
                value={confirm}
                onChange={setConfirm}
                hint="This checks for typos. Paste works here."
                error={errors.confirm}
              />
              <FormError message={serverError} />
              <Button type="submit" size="lg" className="w-full" loading={busy}>
                Update password
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
