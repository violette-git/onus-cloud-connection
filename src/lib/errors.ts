interface MaybePgError {
  message?: string;
  code?: string;
  details?: string;
  name?: string;
}

export function isNetworkError(err: unknown): boolean {
  const e = err as MaybePgError | null;
  const msg = `${e?.message ?? ""} ${e?.name ?? ""}`.toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network request failed") ||
    msg.includes("load failed") ||
    msg.includes("abort") ||
    msg.includes("fetch failed")
  );
}

/** Turn a Supabase or network error into a short sentence a person can act on. */
export function friendlyError(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!err) return fallback;
  if (isNetworkError(err)) return "We could not reach the ONUS server. Check your connection and try again.";
  const e = err as MaybePgError;
  const msg = e.message ?? "";
  if (e.code === "23505") return "That already exists. If it is a handle, pick another one.";
  if (e.code === "23514") return "One of the fields is outside the allowed format or length.";
  if (e.code === "42501" || /row-level security|permission denied/i.test(msg)) return "You do not have permission to do that.";
  if (/invalid login credentials/i.test(msg)) return "That email and password do not match an account.";
  if (/email not confirmed/i.test(msg)) return "Please confirm your email first. Check your inbox for the link.";
  if (/signups not allowed for otp|user not found/i.test(msg)) return "No account uses that email yet. Create an account first.";
  if (/rate limit|too many/i.test(msg)) return "Too many attempts. Please wait a minute and try again.";
  if (/user already registered/i.test(msg)) return "An account with that email already exists. Try signing in.";
  if (/password should be at least/i.test(msg)) return msg;
  if (msg && msg.length < 160 && !/^[A-Z0-9_]+$/.test(msg)) return msg.endsWith(".") ? msg : `${msg}.`;
  return fallback;
}
