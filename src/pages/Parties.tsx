/** /parties: listening parties that are on or coming, and a form to throw one. */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, PartyPopper, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { FormError } from "../components/Field";
import { SongFinder } from "../components/SongPick";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { SignInCard, TogetherNav, useRun } from "../components/Together";
import { Button, Chip, cx } from "../components/ui";
import { whenText, type HourSong } from "../lib/features/radioHours";
import { comeParty, createParty, fetchParties, togetherKeys, type PartyCard } from "../lib/features/together";
import { displayName } from "../lib/format";

export const field = "mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

export default function PartiesPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: [...togetherKeys.parties, user?.id ?? ""], queryFn: fetchParties, staleTime: 15_000, refetchInterval: 60_000 });
  const now = Date.now();
  const on = (q.data ?? []).filter((p) => new Date(p.starts_at).getTime() <= now);
  const soon = (q.data ?? []).filter((p) => new Date(p.starts_at).getTime() > now);
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Together" title="Listening parties" description="Everyone hears the same song at the same second, and talks while it plays." />
      <TogetherNav />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-10">
          {q.isLoading ? (
            <SkeletonCards count={2} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !q.data?.length ? (
            <EmptyState icon={<PartyPopper className="h-5 w-5" aria-hidden />} title="No party planned" body="Pick a few songs and a time, then send people the link." />
          ) : (
            <>
              {on.length > 0 && <Group title="On now" list={on} live />}
              {soon.length > 0 && <Group title="Coming up" list={soon} />}
            </>
          )}
        </div>
        <section aria-labelledby="throw-h" className="min-w-0">
          <h2 id="throw-h" className="text-xl font-[750]">
            Throw one
          </h2>
          {user ? <Throw /> : <SignInCard text="You pick the songs and the time, and you get a link to share." cta="Sign in to throw a party" />}
        </section>
      </div>
    </div>
  );
}

function Group({ title, list, live = false }: { title: string; list: PartyCard[]; live?: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { busy, error, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.parties }));
  return (
    <section aria-label={title}>
      <h2 className="text-xl font-[750]">{title}</h2>
      <FormError message={error} />
      <ul className="mt-4 space-y-4">
        {list.map((p) => (
          <li key={p.id} className="card flex flex-wrap items-center gap-4 p-4" data-testid="party">
            {p.cover && <SongCoverPlate song={p.cover} title={p.cover.title} tags={false} className="w-16 shrink-0" />}
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-mono text-xs font-semibold uppercase text-fg-muted">{live ? `${p.here} here now` : whenText(p.starts_at, Date.now())}</p>
              <Link to={`/parties/${p.id}`} className="block font-semibold leading-snug [overflow-wrap:anywhere] hover:underline">
                {p.title}
              </Link>
              <p className="truncate text-sm text-fg-muted">
                With {displayName(p.host)}, {p.songs} {p.songs === 1 ? "song" : "songs"}
              </p>
            </div>
            {live ? (
              <Link to={`/parties/${p.id}`} className="btn-quiet">
                Go in
              </Link>
            ) : (
              user &&
              p.host.id !== user.id && (
                <Button size="sm" variant={p.coming ? "primary" : "secondary"} aria-pressed={p.coming} loading={busy === p.id} onClick={() => void run(p.id, () => comeParty(p.id, !p.coming))}>
                  {p.coming ? "You're coming" : "I'm coming"}
                </Button>
              )
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Throw() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [songs, setSongs] = useState<HourSong[]>([]);
  const [later, setLater] = useState(false);
  const [at, setAt] = useState("");
  const { busy, error, setError, run } = useRun(() => qc.invalidateQueries({ queryKey: togetherKeys.parties }));
  const minutes = Math.round(songs.reduce((n, s) => n + (s.duration_ms ?? 0), 0) / 60_000);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Give it a name.");
    if (!songs.length) return setError("Pick at least one song.");
    if (later && !at) return setError("Pick a time.");
    await run("throw", async () => navigate(`/parties/${await createParty(title.trim(), songs.map((s) => s.id), later ? new Date(at).toISOString() : null)}`));
  };
  return (
    <form onSubmit={submit} noValidate className="mt-4 space-y-5">
      <label className="block text-sm font-semibold">
        Name
        <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="First listen of my new songs" className={field} />
      </label>
      <SongFinder label="Add songs" skip={songs.map((s) => s.id)} onPick={(s) => songs.length < 20 && setSongs([...songs, s])} />
      {songs.length > 0 && (
        <div>
          <p className="text-sm font-semibold">
            {songs.length} {songs.length === 1 ? "song" : "songs"}, {minutes} {minutes === 1 ? "minute" : "minutes"}
          </p>
          <ol className="mt-2 divide-y divide-ink-600 border-y border-ink-600" data-testid="party-picks">
            {songs.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2 py-1">
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                <button type="button" disabled={i === 0} onClick={() => setSongs(songs.map((x, k) => (k === i - 1 ? s : k === i ? songs[i - 1]! : x)))} aria-label={`Move ${s.title} up`} className="inline-flex h-10 w-10 items-center justify-center rounded text-fg-muted hover:text-fg disabled:opacity-30">
                  <ArrowUp className="h-4 w-4" aria-hidden />
                </button>
                <button type="button" onClick={() => setSongs(songs.filter((x) => x.id !== s.id))} aria-label={`Take ${s.title} out`} className="inline-flex h-10 w-10 items-center justify-center rounded text-fg-muted hover:text-fg">
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label="When">
        <Chip selected={!later} onClick={() => setLater(false)}>
          In a minute
        </Chip>
        <Chip selected={later} onClick={() => setLater(true)}>
          Pick a time
        </Chip>
      </div>
      {later && (
        <label className="block text-sm font-semibold">
          Starts at
          <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={cx(field, "max-w-xs")} />
        </label>
      )}
      <FormError message={error} />
      <Button type="submit" loading={busy === "throw"}>
        Set it up
      </Button>
    </form>
  );
}
