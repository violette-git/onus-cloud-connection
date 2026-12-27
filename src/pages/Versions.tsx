/** /versions: two versions of a song side by side. Artists start one, listeners pick without seeing the names. */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, SplitSquareHorizontal } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { FormError } from "../components/Field";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { endsText, fetchVersions, startVersion, type VersionList } from "../lib/features/artistTools";
import { displayName } from "../lib/format";

export default function VersionsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["versions", user?.id ?? ""], queryFn: fetchVersions, staleTime: 30_000 });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Two versions" title="Which one is better?" description="An artist can't decide. Hear both versions, pick one, and find out which it was." />
      {q.isLoading ? (
        <div className="mt-10">
          <SkeletonCards count={3} />
        </div>
      ) : q.isError || !q.data ? (
        <ErrorState className="mt-10" error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <section aria-labelledby="open-h">
            <h2 id="open-h" className="text-xl font-[750]">
              Waiting for your ear
            </h2>
            {q.data.open.length === 0 ? (
              <EmptyState className="mt-4" icon={<SplitSquareHorizontal className="h-5 w-5" aria-hidden />} title="Nothing to pick from right now" body="New ones show up here as artists start them." />
            ) : (
              <ul className="mt-4 space-y-3">
                {q.data.open.map((t) => (
                  <li key={t.id}>
                    <Link to={`/versions/${t.id}`} className="card card-hover flex items-center gap-4 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                      <span className="stamp shrink-0 font-extrabold" aria-hidden>
                        1/2
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">Two versions by {displayName(t)}</span>
                        <span className="block text-sm text-fg-muted">{endsText(t.closes_at, Date.now())}</span>
                      </span>
                      {t.picked && (
                        <span className="inline-flex shrink-0 items-center gap-1 text-sm text-fg-soft">
                          <Check className="h-4 w-4" aria-hidden /> Picked
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="mine-h">
            <h2 id="mine-h" className="text-xl font-[750]">
              Try two of yours
            </h2>
            {user ? (
              <Start list={q.data} />
            ) : (
              <div className="mt-4">
                <p className="text-sm text-fg-muted">Put two versions up and let listeners pick, without names or covers.</p>
                <ButtonLink to="/auth?next=%2Fversions" className="mt-4">
                  Sign in to start
                </ButtonLink>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Start({ list }: { list: VersionList }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!a || !b) return setError("Pick both versions.");
    if (a === b) return setError("Pick two different songs.");
    setBusy(true);
    setError(null);
    try {
      const id = await startVersion(a, b);
      await qc.invalidateQueries({ queryKey: ["versions"] });
      navigate(`/versions/${id}`);
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  };
  const pick = (label: string, value: string, set: (v: string) => void) => (
    <label className="block text-sm font-semibold">
      {label}
      <select value={value} onChange={(e) => set(e.target.value)} className="mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
        <option value="">Pick a song</option>
        {list.can.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="mt-4 space-y-8">
      {list.can.length < 2 ? (
        <div className="card p-5">
          <p className="text-sm text-fg-soft">You need two songs with an audio file on ONUS. Add both versions as songs first.</p>
          <ButtonLink to="/me/song-files" variant="secondary" size="sm" className="mt-4">
            Add song files
          </ButtonLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="card space-y-4 p-5">
          {pick("One version", a, setA)}
          {pick("The other", b, setB)}
          <p className="text-sm text-fg-muted">It runs for 14 days. Listeners hear them in mixed order, and see the names after they pick.</p>
          <FormError message={error} />
          <Button type="submit" loading={busy}>
            Start
          </Button>
        </form>
      )}
      {list.mine.length > 0 && (
        <div>
          <h3 className="font-semibold">Yours</h3>
          <ul className="mt-2 divide-y divide-ink-600 border-y border-ink-600">
            {list.mine.map((t) => (
              <li key={t.id}>
                <Link to={`/versions/${t.id}`} className="block py-3 hover:underline">
                  <span className="block break-words font-semibold">
                    {t.a} or {t.b}
                  </span>
                  <span className="text-sm text-fg-muted">
                    {t.votes} {t.votes === 1 ? "pick" : "picks"}, {t.open ? endsText(t.closes_at, Date.now()).toLowerCase() : "over"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
