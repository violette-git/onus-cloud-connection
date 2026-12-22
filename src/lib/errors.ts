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

/**
 * Messages that come from the database, PostgREST or code, never meant for people:
 * table and column names, constraint wording, SQL, schema cache, JWT, JS type errors.
 */
const TECHNICAL =
  /relation "|column "|constraint|violates|null value|duplicate key|syntax error|does not exist|schema cache|in the schema|\bPGRST\d*|\bJWT\b|jwt|uuid|invalid input|operator|foreign key|out of range|malformed|statement|value too long|could not find the|cannot read|undefined|is not a function|is not defined|typeerror|referenceerror|unexpected token|\bsql\b|postgres|pg_|\bRPC\b|function [a-z_]+\(|on conflict|deadlock|stack depth|permission denied for|\bat line\b/i;

/** True when a message reads like database or code output rather than a sentence for a person. */
export function looksTechnical(msg: string): boolean {
  return TECHNICAL.test(msg) || /^[A-Z0-9_]+$/.test(msg.trim()) || /[{}<>`]|\w+\.\w+\(/.test(msg);
}

type HiddenReporter = (err: unknown) => void;
let hiddenReporter: HiddenReporter | null = null;

/** Lets the app log the raw error whenever friendlyError hides it (wired up in errorCapture). */
export function setHiddenErrorReporter(fn: HiddenReporter | null): void {
  hiddenReporter = fn;
}

function hide(err: unknown, text: string): string {
  try {
    hiddenReporter?.(err);
  } catch {
    /* logging is best effort */
  }
  return text;
}

/** Turn a Supabase or network error into a short sentence a person can act on. Raw database text is never shown. */
export function friendlyError(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!err) return fallback;
  if (isNetworkError(err)) return "We could not reach the ONUS server. Check your connection and try again.";
  const e = err as MaybePgError;
  const msg = (e.message ?? "").trim();
  if (e.code === "23505") return "That already exists. If it is a handle, pick another one.";
  if (e.code === "23514") return hide(err, "One of the fields is outside the allowed format or length.");
  if (e.code === "23502") return hide(err, "Something that needs a value was left empty. Fill it in and try again.");
  if (e.code === "23503") return hide(err, "That item is no longer there. Refresh the page and try again.");
  if (e.code === "22001") return hide(err, "One of the fields is too long. Shorten it and try again.");
  if (e.code === "22P02" || e.code === "22007" || e.code === "22008") return hide(err, "One of the fields has a value ONUS can't read. Check it and try again.");
  if (e.code === "PGRST116") return hide(err, "That item was not found. It may have been removed.");
  if (e.code === "42501" || /row-level security|permission denied/i.test(msg)) return hide(err, "You do not have permission to do that.");
  if (/invalid login credentials/i.test(msg)) return "That email and password do not match an account.";
  if (/email not confirmed/i.test(msg)) return "Please confirm your email first. Check your inbox for the link.";
  if (/signups not allowed for otp|user not found/i.test(msg)) return "No account uses that email yet. Create an account first.";
  if (/rate limit|too many/i.test(msg)) return "Too many attempts. Please wait a minute and try again.";
  if (/user already registered/i.test(msg)) return "An account with that email already exists. Try signing in.";
  if (/email address not authorized|error sending (confirmation|recovery|magic link|invite)/i.test(msg))
    return hide(err, "ONUS could not send the email just now. Please try again in a few minutes.");
  if (/password should be at least/i.test(msg)) return msg;
  if (msg && msg.length < 160 && !looksTechnical(msg)) return msg.endsWith(".") ? msg : `${msg}.`;
  return hide(err, fallback);
}
