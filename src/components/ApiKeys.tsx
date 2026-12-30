/**
 * A person's keys for the public API: make one, name it, copy it the one time it shows, see today's calls, switch it off.
 * Goes on the developers page. Works signed out too (a way to sign in).
 */
import { useId, useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useSignInRedirect } from "../hooks/useSocial";
import { friendlyError } from "../lib/errors";
import { formatDate } from "../lib/format";
import { KEY_NAME_MAX, createApiKey, fetchMyApiKeys, publicApiKeys, revokeApiKey, type ApiKey, type NewApiKey } from "../lib/features/publicApi";
import { ConfirmDialog } from "./Dialog";
import { FormError, TextField } from "./Field";
import { ErrorState } from "./States";
import { useToast } from "./Toast";
import { Button, cx } from "./ui";

const n = (v: number) => v.toLocaleString("en-US");

/** onKey: hands a new key to the page while it is open, so it can be tried at once. */
export function ApiKeys({ className, onKey }: { className?: string; onKey?: (key: string) => void }) {
  const { user } = useAuth();
  const signIn = useSignInRedirect();
  return (
    <section id="keys" className={cx("card scroll-mt-24 p-6 sm:p-8", className)} aria-labelledby="api-keys-h">
      <h2 id="api-keys-h" className="flex items-center gap-2 text-lg font-[750]">
        <KeyRound className="h-5 w-5 text-accent-text" aria-hidden /> Your keys
      </h2>
      {user ? (
        <Mine uid={user.id} onKey={onKey} />
      ) : (
        <>
          <p className="mb-5 mt-1 text-sm text-fg-muted">A key is free and takes a moment. It belongs to your ONUS account.</p>
          <Button onClick={signIn}>Sign in to make a key</Button>
        </>
      )}
    </section>
  );
}

function Mine({ uid, onKey }: { uid: string; onKey?: (key: string) => void }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: publicApiKeys.mine(uid), queryFn: fetchMyApiKeys, staleTime: 15_000 });
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<NewApiKey | null>(null);

  if (q.isLoading) return <div className="skeleton mt-5 h-24 w-full" aria-busy="true" aria-label="Loading your keys" />;
  if (q.isError || !q.data) return <ErrorState compact className="mt-5" error={q.error} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const on = d.keys.filter((k) => !k.off_at);
  const refresh = () => qc.invalidateQueries({ queryKey: publicApiKeys.mine(uid) });

  const make = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!name.trim()) {
      setNameError("Give the key a name, like the app it is for.");
      return;
    }
    setBusy(true);
    setError(null);
    setNameError(null);
    try {
      const fresh = await createApiKey(name.trim());
      setMade(fresh);
      onKey?.(fresh.key);
      setName("");
      await refresh();
    } catch (err) {
      setError(friendlyError(err, "ONUS could not make a key just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="mt-1 text-sm text-fg-muted">
        Up to {d.max_keys} keys. Each one has {n(d.per_key_daily)} calls a day and {n(d.per_key_minute)} a minute. The day starts at midnight UTC.
      </p>
      {made && <NewKey made={made} onDone={() => setMade(null)} />}
      {d.keys.length > 0 && (
        <ul className="mt-5 divide-y divide-ink-700 rounded-card border border-ink-600">
          {d.keys.map((k) => (
            <KeyRow key={k.id} k={k} onChanged={refresh} />
          ))}
        </ul>
      )}
      {!d.open ? (
        <p role="status" className="mt-5 text-sm text-fg-soft">
          The ONUS API is switched off right now. You can make a key once it is on.
        </p>
      ) : on.length >= d.max_keys ? (
        <p className="mt-5 text-sm text-fg-soft">You have {d.max_keys} keys. Switch one off to make another.</p>
      ) : (
        <form onSubmit={(e) => void make(e)} noValidate className="mt-6 space-y-4">
          <TextField label="Name of the key" value={name} onChange={(e) => setName(e.target.value)} maxLength={KEY_NAME_MAX} autoComplete="off" hint="Only you and ONUS see it. The name of your app is a good one." error={nameError ?? undefined} />
          <FormError message={error} />
          <Button type="submit" loading={busy}>
            Make a key
          </Button>
        </form>
      )}
    </>
  );
}

/** The whole key, once. */
function NewKey({ made, onDone }: { made: NewApiKey; onDone: () => void }) {
  const toast = useToast();
  const id = useId();
  const box = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(made.key);
      setCopied(true);
      toast.success("Key copied.");
    } catch {
      box.current?.select();
      toast.error("Copy did not work here. The key is selected: copy it from the box.");
    }
  };
  return (
    <div role="status" className="mt-5 rounded-card border-[1.5px] border-accent bg-ink-900 p-4 sm:p-5">
      <label htmlFor={id} className="field-label">
        Your new key, {made.name}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input ref={box} id={id} readOnly value={made.key} onFocus={(e) => e.currentTarget.select()} spellCheck={false} className="input min-w-0 flex-1 font-mono text-sm" />
        <Button type="button" onClick={() => void copy()}>
          <Copy className="h-4 w-4" aria-hidden /> {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <p className="mt-3 text-sm text-fg-soft">Copy it now and keep it somewhere safe. ONUS can't show it again. Don't put it in code that other people can read.</p>
      <Button type="button" variant="secondary" size="sm" className="mt-4 !min-h-[44px] sm:min-h-0" onClick={onDone}>
        I saved it
      </Button>
    </div>
  );
}

function KeyRow({ k, onChanged }: { k: ApiKey; onChanged: () => Promise<unknown> }) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const off = async () => {
    setBusy(true);
    setError(null);
    try {
      await revokeApiKey(k.id);
      await onChanged();
      setAsking(false);
      toast.success("Key switched off.");
    } catch (err) {
      setError(friendlyError(err, "ONUS could not switch the key off just now. Try again."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="break-words font-medium">{k.name}</p>
        <p className="mt-0.5 text-sm text-fg-muted">
          Ends in <span className="font-mono">{k.hint}</span>. Made {formatDate(k.created_at)}.{" "}
          {k.off_at ? null : `${n(k.calls_today)} of ${n(k.daily_cap)} calls today.`}
        </p>
        {k.off_by === "admin" ? (
          <p className="mt-1 text-sm text-warn">
            ONUS switched this key off{k.reason ? `: ${k.reason}` : "."} Questions? Write to{" "}
            <a className="link" href="mailto:hello@onus.social">
              hello@onus.social
            </a>
            .
          </p>
        ) : k.off_at ? (
          <p className="mt-1 text-sm text-fg-subtle">You switched it off on {formatDate(k.off_at)}.</p>
        ) : null}
      </div>
      {!k.off_at && (
        <Button type="button" variant="secondary" size="sm" className="!min-h-[44px] sm:min-h-0" onClick={() => setAsking(true)} aria-label={`Switch off ${k.name}`}>
          Switch off
        </Button>
      )}
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        onConfirm={() => void off()}
        title="Switch this key off?"
        description={`Apps that use "${k.name}" stop getting answers at once. A key that is off stays off, but you can make a new one.`}
        confirmLabel="Switch it off"
        danger
        loading={busy}
        error={error}
      />
    </li>
  );
}
