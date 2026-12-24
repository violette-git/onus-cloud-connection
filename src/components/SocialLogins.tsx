// "Continue with Google" and the other social buttons on the sign-in page, and the card in Settings that
// connects them to an account. A service shows only once it is switched on in Supabase (useSocialProviders).
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { friendlyError } from "../lib/errors";
import { disconnectSocial, fetchIdentities, startSocialConnect, startSocialSignIn, useSocialProviders } from "../lib/socialAuth";
import { canDisconnect, isSocialProvider, providerLabel, SOCIAL_PROVIDERS, type SocialProvider } from "../lib/socialAuthCore";
import { ConfirmDialog } from "./Dialog";
import { FormError } from "./Field";
import { LoginMark } from "./LoginMarks";
import { useToast } from "./Toast";
import { Button } from "./ui";

/** Coming back with the Back button (or from the phone's browser to the app) must not leave a spinner behind. */
function useResetOnReturn(reset: () => void) {
  useEffect(() => {
    const onShow = () => {
      if (document.visibilityState === "visible") reset();
    };
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onShow);
    return () => {
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onShow);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

function SocialButton({ provider, busy, disabled, onClick }: { provider: SocialProvider; busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      className="relative flex h-12 w-full items-stretch overflow-hidden rounded border-[1.5px] border-line text-left font-display text-sm font-semibold text-fg transition-colors hover:border-fg hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:opacity-60"
    >
      <span className="flex w-10 shrink-0 items-center justify-center bg-white min-[360px]:w-12">
        <LoginMark provider={provider} className="h-5 w-5" />
      </span>
      <span className="flex flex-1 items-center whitespace-nowrap pl-3 min-[360px]:justify-center min-[360px]:pl-0 min-[360px]:pr-12">Continue with {providerLabel(provider)}</span>
      {busy && (
        <span className="absolute inset-y-0 right-0 flex w-10 items-center justify-center">
          <Loader2 className="h-4 w-4 moving:animate-spin" aria-hidden />
        </span>
      )}
    </button>
  );
}

/** The block above the email form. Draws nothing until at least one service is switched on. */
export function SocialSignIn({ next }: { next: string }) {
  const providers = useSocialProviders();
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  useResetOnReturn(() => setBusy(null));
  if (!providers.length) return null;

  const go = async (p: SocialProvider) => {
    setBusy(p);
    setError(null);
    try {
      await startSocialSignIn(p, next);
    } catch (err) {
      setBusy(null);
      setError(friendlyError(err));
    }
  };

  return (
    <div className="mt-7">
      <div className="space-y-3">
        {providers.map((p) => (
          <SocialButton key={p} provider={p} busy={busy === p} disabled={busy !== null} onClick={() => void go(p)} />
        ))}
      </div>
      <FormError message={error} />
      <p className="mt-3 text-center text-xs text-fg-subtle">
        New here? This makes your account, and you agree to the{" "}
        <Link to="/terms" className="link">
          Terms
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="link">
          Privacy notice
        </Link>
        .
      </p>
      <div className="mt-6 flex items-center gap-3 text-xs text-fg-subtle" aria-hidden>
        <span className="h-px flex-1 bg-ink-600" />
        or use your email
        <span className="h-px flex-1 bg-ink-600" />
      </div>
    </div>
  );
}

const IDENTITIES_KEY = "login-identities";

/** Settings: which accounts sign in to this ONUS account, with Connect and Disconnect. */
export function ConnectedLoginsCard({ uid }: { uid: string }) {
  const on = useSocialProviders();
  const qc = useQueryClient();
  const toast = useToast();
  const identities = useQuery({ queryKey: [IDENTITIES_KEY, uid], queryFn: fetchIdentities, enabled: on.length > 0 });
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const [asking, setAsking] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  useResetOnReturn(() => setBusy(null));

  const mine = identities.data ?? [];
  // A connected service stays listed after its switch goes off, so it can still be removed.
  const rows = SOCIAL_PROVIDERS.map((p) => p.id).filter((id) => on.includes(id) || mine.some((i) => i.provider === id));
  if (!on.length || !rows.length) return null;

  const connect = async (p: SocialProvider) => {
    setBusy(p);
    setError(null);
    try {
      await startSocialConnect(p);
    } catch (err) {
      setBusy(null);
      const e = err as { code?: string } | null;
      setError(e?.code === "manual_linking_disabled" ? "Connecting accounts isn't switched on yet. You can still sign in the way you do now." : friendlyError(err));
    }
  };

  const disconnect = async (p: SocialProvider) => {
    setBusy(p);
    setError(null);
    try {
      await disconnectSocial(p);
      await qc.invalidateQueries({ queryKey: [IDENTITIES_KEY, uid] });
      toast.success(`${providerLabel(p)} is disconnected.`);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
      setAsking(null);
    }
  };

  return (
    <section className="card mt-8 p-6 sm:p-8" aria-labelledby="logins-h">
      <h2 id="logins-h" className="text-lg font-[750]">
        Ways to sign in
      </h2>
      <p className="mt-1 text-sm text-fg-muted">Connect an account to sign in to this same ONUS account with one tap, even if it uses a different email.</p>
      {identities.isError ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          <span>Your connected accounts didn't load.</span>
          <Button size="sm" variant="secondary" onClick={() => void identities.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <ul className="mt-5 divide-y divide-ink-600 border-y border-ink-600">
          {rows.map((p) => {
            const row = mine.find((i) => i.provider === p);
            const only = Boolean(row) && !canDisconnect(mine, p);
            return (
              <li key={p} className="flex min-h-[64px] items-center gap-3 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-white">
                  <LoginMark provider={p} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{providerLabel(p)}</span>
                  <span className="block truncate text-xs text-fg-muted">
                    {row ? (only ? "Connected. Your only way to sign in." : (row.email ?? "Connected")) : "Not connected"}
                  </span>
                </span>
                {row ? (
                  !only && (
                    <Button size="sm" variant="ghost" loading={busy === p} disabled={busy !== null} onClick={() => setAsking(p)} aria-label={`Disconnect ${providerLabel(p)}`}>
                      Disconnect
                    </Button>
                  )
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === p}
                    disabled={busy !== null || identities.isPending}
                    onClick={() => void connect(p)}
                    aria-label={`Connect ${providerLabel(p)}`}
                  >
                    Connect
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <FormError message={error} />
      <ConfirmDialog
        open={asking !== null}
        title={`Disconnect ${providerLabel(asking)}?`}
        description={`You won't be able to sign in to ONUS with ${providerLabel(asking)} any more. Your songs and account stay as they are.`}
        confirmLabel="Disconnect"
        danger
        loading={busy !== null}
        onConfirm={() => isSocialProvider(asking) && void disconnect(asking)}
        onClose={() => setAsking(null)}
      />
    </section>
  );
}
