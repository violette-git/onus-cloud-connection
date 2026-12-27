/**
 * /curators: the free curator queue. Anyone can turn curating on for themselves, listen to songs
 * artists send, and pick or pass with a note. Picks play on the Curator Picks radio channel.
 * Artists see their own sends here with every verdict, and how many sends they have left this week.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headphones, Radio as RadioIcon, SkipForward, ThumbsDown, ThumbsUp } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader, PersonLine } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { FormError, TextArea } from "../components/Field";
import { SongMedia } from "../components/SongMedia";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink } from "../components/ui";
import { sendsLeftText } from "../components/growth/CuratorSend";
import { friendlyError } from "../lib/errors";
import { displayName, timeAgo } from "../lib/format";
import {
  CURATOR_CHANNEL_ID,
  CURATOR_WEEKLY_SENDS,
  becomeCurator,
  curatorKeys,
  fetchCuratorQueue,
  fetchCurators,
  fetchMyCurator,
  fetchMySends,
  giveVerdict,
  sendsLeft,
  stopCurating,
  withdrawFromCurators,
} from "../lib/features/curators";
import type { CuratorVerdict } from "../lib/types";
import { MadeTags } from "../components/MadeTags";

function TurnOn({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const on = useMutation({
    mutationFn: () => becomeCurator(uid, note),
    onSuccess: async () => {
      toast.success("Curating is on. Your queue is ready.");
      await qc.invalidateQueries({ queryKey: curatorKeys.all });
    },
    onError: (err) => setError(friendlyError(err)),
  });
  return (
    <section aria-labelledby="turn-on-h" className="card space-y-4 p-5 sm:p-6">
      <h2 id="turn-on-h" className="text-lg font-[750]">
        Be a curator
      </h2>
      <ul className="list-inside list-disc space-y-1 text-sm text-fg-soft">
        <li>Listen to songs artists send, one at a time.</li>
        <li>Pick the ones you love, or pass, with a short note if you like. The artist sees your note.</li>
        <li>Your picks play on Curator Picks radio, and you get a Curator badge on your profile.</li>
        <li>It's free and unpaid, and you can turn it off any time.</li>
      </ul>
      <TextArea
        label="What you like to hear"
        optional
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={300}
        showCount
        rows={2}
        hint="Shown with your name on the curators list, so artists know your taste."
      />
      <FormError message={error} />
      <Button onClick={() => on.mutate()} loading={on.isPending}>
        <Headphones className="h-4 w-4" aria-hidden /> Turn on curating
      </Button>
    </section>
  );
}

function Queue({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [skipped, setSkipped] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const q = useQuery({ queryKey: curatorKeys.queue(uid), queryFn: () => fetchCuratorQueue(20) });
  const verdict = useMutation({
    mutationFn: (v: { id: string; verdict: CuratorVerdict }) => giveVerdict(v.id, v.verdict, note.trim() || undefined),
    onSuccess: async (_r, v) => {
      setError(null);
      setNote("");
      toast.success(v.verdict === "pick" ? "Picked. It's headed for Curator Picks radio." : "Passed. On to the next one.");
      await qc.invalidateQueries({ queryKey: curatorKeys.queue(uid) });
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const stop = useMutation({
    mutationFn: () => stopCurating(uid),
    onSuccess: async () => {
      setStopping(false);
      toast.success("Curating is off. Your picks stay.");
      await qc.invalidateQueries({ queryKey: curatorKeys.all });
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const list = (q.data ?? []).filter((x) => !skipped.includes(x.id));
  const item = list[0];

  return (
    <section aria-labelledby="queue-h" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="queue-h" className="text-xl font-[750]">
          Your queue {q.data ? <span className="font-mono text-sm font-normal text-fg-muted">{list.length} waiting</span> : null}
        </h2>
        <Button variant="ghost" size="sm" onClick={() => setStopping(true)}>
          Stop curating
        </Button>
      </div>
      {q.isLoading ? (
        <SkeletonCards count={1} className="lg:grid-cols-1" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => void q.refetch()} />
      ) : !item ? (
        <EmptyState
          icon={<Headphones className="h-5 w-5" aria-hidden />}
          title={skipped.length ? "You skipped the rest" : "Nothing waiting for you"}
          body={skipped.length ? "Start again to hear the songs you skipped." : "You've heard every song sent so far. New sends show up here."}
          action={
            skipped.length ? (
              <Button variant="secondary" size="sm" onClick={() => setSkipped([])}>
                Start again
              </Button>
            ) : undefined
          }
        />
      ) : (
        <article className="card space-y-4 p-5 sm:p-6" aria-labelledby="queue-song-h">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {item.sender && (
              <Link to={`/u/${item.sender.handle}`} className="rounded-md hover:opacity-90">
                <PersonLine profile={item.sender} suffix={`@${item.sender.handle}`} />
              </Link>
            )}
            <span className="font-mono text-xs text-fg-muted">
              Sent {timeAgo(item.created_at)}
              {item.pick_count ? ` · ${item.pick_count} ${item.pick_count === 1 ? "pick" : "picks"} so far` : ""}
            </span>
          </div>
          {item.song ? (
            <>
              <h3 id="queue-song-h" className="font-display text-xl font-bold stretch-87">
                <Link to={`/songs/${item.song.id}`} className="hover:text-accent-text">
                  {item.song.title}
                </Link>
              </h3>
              <MadeTags id={item.song.id} song={item.song} className="mt-1" />
              <SongMedia song={item.song} />
            </>
          ) : (
            <h3 id="queue-song-h" className="text-fg-muted">
              This song is no longer available.
            </h3>
          )}
          {item.note && (
            <p className="whitespace-pre-line break-words rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-soft">
              <span className="label mr-2">Note from the artist</span>
              {item.note}
            </p>
          )}
          <TextArea label="Your note to the artist" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} showCount rows={2} />
          <FormError message={error} />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => verdict.mutate({ id: item.id, verdict: "pick" })} loading={verdict.isPending && verdict.variables?.verdict === "pick"}>
              <ThumbsUp className="h-4 w-4" aria-hidden /> Pick
            </Button>
            <Button variant="secondary" onClick={() => verdict.mutate({ id: item.id, verdict: "pass" })} loading={verdict.isPending && verdict.variables?.verdict === "pass"}>
              <ThumbsDown className="h-4 w-4" aria-hidden /> Pass
            </Button>
            <Button variant="ghost" onClick={() => setSkipped((s) => [...s, item.id])}>
              <SkipForward className="h-4 w-4" aria-hidden /> Skip for now
            </Button>
          </div>
        </article>
      )}
      <ConfirmDialog
        open={stopping}
        onClose={() => setStopping(false)}
        onConfirm={() => stop.mutate()}
        title="Stop curating?"
        description="Your queue goes away and the Curator badge comes off your profile. Songs you already picked stay on Curator Picks radio."
        confirmLabel="Stop curating"
        danger
        loading={stop.isPending}
        error={error}
      />
    </section>
  );
}

function MySends({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const sends = useQuery({ queryKey: curatorKeys.mySends(uid), queryFn: () => fetchMySends(uid) });
  const left = useQuery({ queryKey: curatorKeys.sendsLeft(uid), queryFn: sendsLeft, retry: false });
  const withdraw = useMutation({
    mutationFn: (id: string) => withdrawFromCurators(id),
    onSuccess: async () => {
      setError(null);
      toast.success("Taken back from the curators.");
      await qc.invalidateQueries({ queryKey: curatorKeys.mySends(uid) });
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const list = sends.data ?? [];
  return (
    <section aria-labelledby="sends-h" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="sends-h" className="text-xl font-[750]">
          Your sends
        </h2>
        {typeof left.data === "number" && <span className="font-mono text-xs text-fg-muted">{sendsLeftText(left.data)}</span>}
      </div>
      <p className="text-sm text-fg-muted">
        Send a song from its own page with "Send to curators". It's free, {CURATOR_WEEKLY_SENDS} a week, and the song has to be able to play on ONUS Radio (its song file added and confirmed).
      </p>
      <FormError message={error} />
      {sends.isLoading ? (
        <SkeletonCards count={2} className="lg:grid-cols-2" />
      ) : sends.isError ? (
        <ErrorState error={sends.error} onRetry={() => void sends.refetch()} />
      ) : list.length === 0 ? (
        <p className="rounded-card border border-dashed border-line px-4 py-5 text-sm text-fg-soft">You haven't sent a song yet.</p>
      ) : (
        <ul className="space-y-3">
          {list.map((s) => {
            const picks = (s.picks ?? []).filter((p) => p.verdict === "pick");
            const passes = (s.picks ?? []).filter((p) => p.verdict === "pass");
            return (
              <li key={s.id} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link to={`/songs/${s.song_id}`} className="min-w-0 truncate font-medium hover:text-accent-text">
                    {s.song?.title ?? "Your song"}
                  </Link>
                  <MadeTags id={s.song_id} song={s.song} />
                  <div className="flex flex-wrap items-center gap-2">
                    {s.withdrawn_at ? <Badge>Taken back</Badge> : picks.length ? <Badge tone="success">{picks.length} {picks.length === 1 ? "pick" : "picks"}</Badge> : <Badge>Waiting</Badge>}
                    {passes.length > 0 && <Badge>{passes.length} {passes.length === 1 ? "pass" : "passes"}</Badge>}
                    {!s.withdrawn_at && (
                      <Button size="sm" variant="ghost" onClick={() => withdraw.mutate(s.id)} loading={withdraw.isPending && withdraw.variables === s.id}>
                        Take back
                      </Button>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-xs text-fg-subtle">Sent {timeAgo(s.created_at)}</p>
                {(s.picks ?? []).some((p) => p.note) && (
                  <ul className="mt-3 space-y-2">
                    {(s.picks ?? [])
                      .filter((p) => p.note)
                      .map((p) => (
                        <li key={p.curator_id} className="text-sm text-fg-soft">
                          <span className="font-medium text-fg">{p.curator ? displayName(p.curator) : "A curator"}</span> ({p.verdict === "pick" ? "picked it" : "passed"}): {p.note}
                        </li>
                      ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function CuratorList() {
  const q = useQuery({ queryKey: curatorKeys.list, queryFn: () => fetchCurators(24), retry: false });
  const list = (q.data ?? []).filter((c) => c.profile);
  if (!list.length) return null;
  return (
    <section aria-labelledby="who-h" className="card p-4">
      <h2 id="who-h" className="px-1 pb-2 text-sm font-[750]">
        Who curates
      </h2>
      <ul className="space-y-1">
        {list.map((c) => (
          <li key={c.user_id}>
            <Link to={`/u/${c.profile!.handle}`} className="block rounded-lg px-1 py-1.5 hover:bg-ink-800">
              <PersonLine profile={c.profile} suffix={`@${c.profile!.handle}`} />
              {c.note && <span className="mt-0.5 block truncate pl-8 text-xs text-fg-subtle">{c.note}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CuratorsPage() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const me = useQuery({ queryKey: curatorKeys.me(uid), queryFn: () => fetchMyCurator(uid), enabled: Boolean(user) });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Curators"
        title="Get picked for the radio"
        description="Artists send songs to ONUS curators for free. Curators listen and pick the ones they love, and picked songs play on Curator Picks radio for everyone."
        actions={
          <ButtonLink to={`/radio?ch=${CURATOR_CHANNEL_ID}`} variant="secondary" size="sm">
            <RadioIcon className="h-4 w-4" aria-hidden /> Curator Picks radio
          </ButtonLink>
        }
      />
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-10">
          {!user ? (
            <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <p className="text-sm text-fg-soft">Sign in to curate, or to send your songs to the curators.</p>
              <ButtonLink to={`/auth?next=${encodeURIComponent("/curators")}`} size="sm">
                Sign in
              </ButtonLink>
            </section>
          ) : me.isLoading ? (
            <SkeletonCards count={1} className="lg:grid-cols-1" />
          ) : me.isError ? (
            <ErrorState error={me.error} onRetry={() => void me.refetch()} />
          ) : me.data ? (
            <Queue uid={uid} />
          ) : (
            <TurnOn uid={uid} />
          )}
          {user && <MySends uid={uid} />}
        </div>
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          <CuratorList />
          <section className="card p-5 text-sm text-fg-soft">
            <h2 className="mb-2 label">Want words, not a pick?</h2>
            <p>Three artists review your song in private, and you review three back.</p>
            <ButtonLink to="/swap" variant="secondary" size="sm" className="mt-3 min-h-11">
              Review swap
            </ButtonLink>
          </section>
          <section className="card p-5 text-sm text-fg-soft">
            <h2 className="mb-2 label">How it works</h2>
            <p>Each artist can send {CURATOR_WEEKLY_SENDS} songs a week. Curators never see their own songs in the queue. A pick puts the song on Curator Picks radio; a pass just moves on. Nobody pays and nobody gets paid.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
