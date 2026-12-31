/**
 * /challenges/:id: one weekly challenge. The brief and its dates (Central time), entering with one of
 * your own songs (free, one each), withdrawing, every entry with its player, and for the judges the
 * shortlist and the winners. Radio admins can open and close it.
 */
import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Check, Gavel, ListChecks, Star, Trophy } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PersonLine } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { FieldShell, FormError, TextArea } from "../components/Field";
import { SongMedia } from "../components/SongMedia";
import { SongPicker } from "../components/SongPicker";
import { EmptyState, ErrorState, PageLoading, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink, cx } from "../components/ui";
import { PhaseBadge } from "../components/growth/ChallengeCards";
import { useTitle } from "../hooks/useDocumentTitle";
import { friendlyError } from "../lib/errors";
import {
  CHALLENGE_PRIZE_LINE,
  canEnterNow,
  canJudge,
  canPickWinners,
  centralRangeText,
  centralTimeText,
  challengeKeys,
  challengePhase,
  enterChallenge,
  fetchChallenge,
  fetchEntries,
  isTheirs,
  pickWinners,
  placeLabel,
  setChallengeStatus,
  shortlistEntry,
  timeLeftText,
  winnersError,
  winnersFromSlots,
  withdrawEntry,
} from "../lib/features/challenges";
import { fetchIsRadioAdmin, streamKeys } from "../lib/features/radioStream";
import type { Challenge, ChallengeEntry } from "../lib/types";
import { MadeTags } from "../components/MadeTags";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function BackLink({ current }: { current?: string }) {
  return <Breadcrumbs trail={[{ to: "/challenges", label: "Challenges" }]} current={current} />;
}

function useRefresh(id: string) {
  const qc = useQueryClient();
  return async () => {
    await qc.invalidateQueries({ queryKey: challengeKeys.one(id) });
    await qc.invalidateQueries({ queryKey: challengeKeys.entries(id) });
    await qc.invalidateQueries({ queryKey: challengeKeys.all });
  };
}

/* ------------------------------------------------------------------ entering */

function EnterPanel({ challenge, mine }: { challenge: Challenge; mine: ChallengeEntry | null }) {
  const { user } = useAuth();
  const toast = useToast();
  const refresh = useRefresh(challenge.id);
  const [song, setSong] = useState("");
  const [note, setNote] = useState("");
  const [songError, setSongError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const open = canEnterNow(challenge);
  const enter = useMutation({
    mutationFn: () => enterChallenge(challenge.id, song, note.trim() || undefined),
    onSuccess: async () => {
      setError(null);
      setSong("");
      setNote("");
      toast.success("You're in. Good luck!");
      await refresh();
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const withdraw = useMutation({
    mutationFn: () => withdrawEntry(mine!.id),
    onSuccess: async () => {
      setWithdrawing(false);
      toast.success("Your entry is withdrawn. You can enter again while it's open.");
      await refresh();
    },
    onError: (err) => setError(friendlyError(err)),
  });

  if (mine) {
    const canWithdraw = open && !mine.shortlisted_at && !mine.winner_rank;
    return (
      <section aria-labelledby="mine-h" className="card space-y-3 border-accent/50 p-5 sm:p-6">
        <h2 id="mine-h" className="flex items-center gap-2 text-lg font-[750]">
          <Check className="h-5 w-5 text-success" aria-hidden /> You entered
        </h2>
        <p className="text-sm text-fg-soft">
          Your song: <Link to={`/songs/${mine.song_id}`} className="link font-medium">{mine.song?.title ?? "your song"}</Link>
          {mine.winner_rank ? `. ${placeLabel(mine.winner_rank)}!` : mine.shortlisted_at ? ". It's on the shortlist." : "."}
        </p>
        {canWithdraw && (
          <Button variant="secondary" size="sm" onClick={() => setWithdrawing(true)}>
            Withdraw my entry
          </Button>
        )}
        <FormError message={error} />
        <ConfirmDialog
          open={withdrawing}
          onClose={() => setWithdrawing(false)}
          onConfirm={() => withdraw.mutate()}
          title="Withdraw your entry?"
          description="Your song comes out of this challenge. You can enter again, with any of your songs, while it's open."
          confirmLabel="Withdraw entry"
          danger
          loading={withdraw.isPending}
          error={error}
        />
      </section>
    );
  }

  if (!open) return null;
  if (!user) {
    return (
      <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <p className="text-sm text-fg-soft">Sign in to enter with one of your songs. It's free.</p>
        <ButtonLink to={`/auth?next=${encodeURIComponent(`/challenges/${challenge.id}`)}`} size="sm">
          Sign in to enter
        </ButtonLink>
      </section>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!song) {
      setSongError("Pick one of your songs to enter.");
      return;
    }
    setSongError(null);
    enter.mutate();
  };

  return (
    <section aria-labelledby="enter-h" className="card p-5 sm:p-6">
      <h2 id="enter-h" className="text-lg font-[750]">
        Enter this challenge
      </h2>
      <p className="mt-1 text-sm text-fg-muted">One entry each, with a song you added to ONUS. Free to enter.</p>
      <form onSubmit={submit} noValidate className="mt-4 space-y-4">
        <SongPicker value={song} onChange={setSong} label="Your song" required error={songError} />
        <TextArea label="A note for the judge" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} showCount rows={3} />
        <FormError message={error} />
        <Button type="submit" loading={enter.isPending}>
          Enter my song
        </Button>
      </form>
    </section>
  );
}

/* ------------------------------------------------------------------ judging */

function WinnersPicker({ challenge, entries }: { challenge: Challenge; entries: ChallengeEntry[] }) {
  const toast = useToast();
  const refresh = useRefresh(challenge.id);
  const [slots, setSlots] = useState<string[]>(["", "", ""]);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picked = winnersFromSlots(slots);
  const save = useMutation({
    mutationFn: () => pickWinners(challenge.id, picked),
    onSuccess: async () => {
      setConfirming(false);
      toast.success("Winners picked. The challenge is closed.");
      await refresh();
    },
    onError: (err) => setError(friendlyError(err)),
  });
  // Shortlisted entries first in the lists, so the judge's own shortlist is easy to find.
  const options = [...entries].sort((a, b) => (a.shortlisted_at ? 0 : 1) - (b.shortlisted_at ? 0 : 1));
  const label = (e: ChallengeEntry) => `${e.song?.title ?? "Song"} by @${e.entrant?.handle ?? "someone"}${e.shortlisted_at ? " (shortlist)" : ""}`;
  const review = () => {
    const err = winnersError(picked, entries.map((e) => e.id));
    setError(err);
    if (!err) setConfirming(true);
  };
  return (
    <div className="space-y-4">
      <h3 className="flex items-center gap-2 font-[750]">
        <Trophy className="h-4 w-4 text-accent-text" aria-hidden /> Pick the winners
      </h3>
      <p className="text-sm text-fg-muted">Pick 1 to 3 entries, in order. Picking winners closes the challenge, so it can't be changed after.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <FieldShell key={i} label={placeLabel(i + 1)} id={`winner-${i}`} optional={i > 0}>
            <select
              id={`winner-${i}`}
              className="input h-10 py-0"
              value={slots[i]}
              onChange={(e) => setSlots((s) => s.map((x, j) => (j === i ? e.target.value : x)))}
            >
              <option value="">{i === 0 ? "Pick an entry" : "No one"}</option>
              {options.map((e) => (
                <option key={e.id} value={e.id} disabled={slots.some((x, j) => j !== i && x === e.id)}>
                  {label(e)}
                </option>
              ))}
            </select>
          </FieldShell>
        ))}
      </div>
      <FormError message={error} />
      <Button onClick={review}>Review winners</Button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => save.mutate()}
        title="Pick these winners?"
        description={
          <ol className="mt-2 list-inside list-decimal space-y-1 text-sm">
            {picked.map((id) => {
              const e = entries.find((x) => x.id === id);
              return <li key={id}>{e ? label(e) : id}</li>;
            })}
          </ol>
        }
        confirmLabel="Pick winners and close"
        loading={save.isPending}
        error={error}
      />
    </div>
  );
}

function JudgePanel({ challenge, entries, isAdmin, isJudge }: { challenge: Challenge; entries: ChallengeEntry[]; isAdmin: boolean; isJudge: boolean }) {
  const toast = useToast();
  const refresh = useRefresh(challenge.id);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const phase = challengePhase(challenge);
  const status = useMutation({
    mutationFn: (s: "open" | "judging" | "closed") => setChallengeStatus(challenge.id, s),
    onSuccess: async (_c, s) => {
      setError(null);
      setClosing(false);
      toast.success(s === "open" ? "Challenge opened." : s === "judging" ? "Entries are closed. Time to judge." : "Challenge closed.");
      await refresh();
    },
    onError: (err) => setError(friendlyError(err)),
  });
  if (phase === "closed" || (!isJudge && !isAdmin)) return null;
  return (
    <section aria-labelledby="judge-h" className="card space-y-5 p-5 sm:p-6">
      <h2 id="judge-h" className="flex items-center gap-2 text-lg font-[750]">
        <Gavel className="h-5 w-5 text-accent-text" aria-hidden /> {isJudge ? "You judge this challenge" : "Admin tools"}
      </h2>
      {isJudge && phase !== "draft" && (
        <p className="text-sm text-fg-muted">Listen to the entries below and use Shortlist to keep track of your favorites. When entries close, pick up to 3 winners.</p>
      )}
      <div className="flex flex-wrap gap-2">
        {isAdmin && phase === "draft" && (
          <Button size="sm" onClick={() => status.mutate("open")} loading={status.isPending && status.variables === "open"}>
            Open it
          </Button>
        )}
        {isJudge && challenge.status === "open" && (phase === "open" || phase === "judging") && (
          <Button size="sm" variant="secondary" onClick={() => status.mutate("judging")} loading={status.isPending && status.variables === "judging"}>
            Close entries
          </Button>
        )}
        {isAdmin && (
          <Button size="sm" variant="danger" onClick={() => setClosing(true)}>
            Close without winners
          </Button>
        )}
      </div>
      <FormError message={error} />
      {isJudge && canPickWinners(challenge) && entries.length > 0 && <WinnersPicker challenge={challenge} entries={entries} />}
      {isJudge && canPickWinners(challenge) && entries.length === 0 && <p className="text-sm text-fg-muted">No one entered, so there are no winners to pick.</p>}
      <ConfirmDialog
        open={closing}
        onClose={() => setClosing(false)}
        onConfirm={() => status.mutate("closed")}
        title="Close this challenge without winners?"
        description="No one gets a badge. Entries stay listed. Use this only when a challenge can't go on."
        confirmLabel="Close it"
        danger
        loading={status.isPending && status.variables === "closed"}
        error={error}
      />
    </section>
  );
}

/* ------------------------------------------------------------------ entries */

function EntryCard({ entry, judge, canShortlist, challengeId }: { entry: ChallengeEntry; judge: boolean; canShortlist: boolean; challengeId: string }) {
  const toast = useToast();
  const refresh = useRefresh(challengeId);
  const toggle = useMutation({
    mutationFn: () => shortlistEntry(entry.id, !entry.shortlisted_at),
    onSuccess: async () => {
      await refresh();
    },
    onError: (err) => toast.error(friendlyError(err)),
  });
  return (
    <li className={cx("card min-w-0 p-4 sm:p-5", entry.winner_rank === 1 && "border-accent/60")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to={entry.entrant ? `/u/${entry.entrant.handle}` : "#"} className="min-w-0 rounded-md hover:opacity-90">
          <PersonLine profile={entry.entrant} suffix={entry.entrant ? `@${entry.entrant.handle}` : undefined} />
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {entry.winner_rank ? (
            <Badge tone="accent">
              <Trophy className="h-3.5 w-3.5" aria-hidden /> {placeLabel(entry.winner_rank)}
            </Badge>
          ) : entry.shortlisted_at && !(judge && canShortlist) ? (
            <Badge tone="success">
              <Star className="h-3.5 w-3.5" aria-hidden /> Shortlist
            </Badge>
          ) : null}
          {judge && canShortlist && (
            <Button size="sm" variant={entry.shortlisted_at ? "secondary" : "ghost"} onClick={() => toggle.mutate()} loading={toggle.isPending} aria-pressed={Boolean(entry.shortlisted_at)}>
              <ListChecks className="h-4 w-4" aria-hidden /> {entry.shortlisted_at ? "On shortlist" : "Shortlist"}
            </Button>
          )}
        </div>
      </div>
      {entry.song && (
        <>
          <Link to={`/songs/${entry.song.id}`} className="mt-3 block truncate font-display text-lg font-bold stretch-87 hover:text-accent-text">
            {entry.song.title}
          </Link>
          <MadeTags id={entry.song.id} song={entry.song} className="mt-1" />
          <SongMedia song={entry.song} className="mt-2" />
        </>
      )}
      {entry.note && <p className="mt-3 whitespace-pre-line break-words text-sm text-fg-soft">{entry.note}</p>}
    </li>
  );
}

/* ------------------------------------------------------------------ page */

export default function ChallengeDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const valid = UUID.test(id);
  const q = useQuery({ queryKey: challengeKeys.one(id), queryFn: () => fetchChallenge(id), enabled: valid });
  const entries = useQuery({ queryKey: challengeKeys.entries(id), queryFn: () => fetchEntries(id), enabled: valid && Boolean(q.data) });
  const judge = useQuery({ queryKey: [...challengeKeys.judge(id), user?.id ?? ""], queryFn: () => canJudge(id), enabled: valid && Boolean(user) && Boolean(q.data), retry: false });
  const admin = useQuery({ queryKey: streamKeys.admin(user?.id ?? ""), queryFn: fetchIsRadioAdmin, enabled: Boolean(user), staleTime: 300_000 });
  const c = q.data;
  useTitle(c?.title);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <BackLink />
        <ErrorState className="mt-6" error={q.error} onRetry={() => void q.refetch()} />
      </div>
    );
  if (!c) return <Missing />;

  const phase = challengePhase(c);
  const list = entries.data ?? [];
  const mine = user ? list.find((e) => e.entrant_id === user.id) ?? null : null;
  const isJudge = judge.data === true;
  const isAdmin = admin.data === true;
  // The requester and the creator judge, so they can't enter.
  const showEnter = !isTheirs(c, user?.id);
  const left = phase === "open" ? timeLeftText(c.ends_at) : phase === "upcoming" ? `Opens ${centralTimeText(c.starts_at)}` : null;
  const winners = list.filter((e) => e.winner_rank);

  return (
    <div className="container-onus py-10 sm:py-14">
      <BackLink current={c.title} />
      <header className="mt-6">
        <div className="flex flex-wrap items-center gap-2">
          <PhaseBadge challenge={c} />
          {left && <span className="font-mono text-xs text-fg-muted">{left}</span>}
        </div>
        <h1 className="normal-case mt-3 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{c.title}</h1>
        <p className="mt-3 flex items-center gap-2 text-sm text-fg-soft">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
          {centralRangeText(c.starts_at, c.ends_at)}
        </p>
        {c.request && (
          <p className="mt-2 text-sm">
            <Link to={`/requests/${c.request.id}`} className="link">
              From the request: {c.request.title}
            </Link>
          </p>
        )}
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-8">
          <section className="card p-5 sm:p-6">
            <h2 className="mb-2 label">The brief</h2>
            <p className="whitespace-pre-line break-words leading-relaxed text-fg-soft">{c.brief}</p>
          </section>

          {winners.length > 0 && (
            <section aria-labelledby="winners-h">
              <h2 id="winners-h" className="mb-4 flex items-center gap-2 text-xl font-[750]">
                <Trophy className="h-5 w-5 text-accent-text" aria-hidden /> Winners
              </h2>
              <ol className="space-y-4">
                {winners.map((e) => (
                  <EntryCard key={e.id} entry={e} judge={false} canShortlist={false} challengeId={c.id} />
                ))}
              </ol>
            </section>
          )}

          <section aria-labelledby="entries-h">
            <h2 id="entries-h" className="mb-4 text-xl font-[750]">
              {winners.length ? "All entries" : "Entries"} <span className="font-mono text-sm font-normal text-fg-muted">{list.length}</span>
            </h2>
            {entries.isLoading ? (
              <SkeletonCards count={2} className="lg:grid-cols-1" />
            ) : entries.isError ? (
              <ErrorState error={entries.error} onRetry={() => void entries.refetch()} />
            ) : list.length === 0 ? (
              <EmptyState
                title={phase === "upcoming" ? "Entries open soon" : phase === "open" ? "No entries yet" : "No one entered"}
                body={phase === "open" ? "Be the first. Enter with one of your songs." : undefined}
              />
            ) : (
              <ul className="space-y-4">
                {list
                  .filter((e) => !e.winner_rank)
                  .map((e) => (
                    <EntryCard key={e.id} entry={e} judge={isJudge} canShortlist={phase !== "closed"} challengeId={c.id} />
                  ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          {showEnter && <EnterPanel challenge={c} mine={mine} />}
          <JudgePanel challenge={c} entries={list} isAdmin={isAdmin} isJudge={isJudge} />
          <section className="card p-5">
            <h2 className="mb-2 flex items-center gap-2 label">
              <Trophy className="h-4 w-4" aria-hidden /> What winners get
            </h2>
            <p className="text-sm text-fg-soft">{CHALLENGE_PRIZE_LINE}</p>
            <p className="mt-2 text-sm text-fg-muted">
              {c.from_request_id ? (
                "The person who asked for the song picks the winners."
              ) : c.creator ? (
                <>
                  <Link to={`/u/${c.creator.handle}`} className="link">
                    {c.creator.display_name || `@${c.creator.handle}`}
                  </Link>{" "}
                  started this challenge and picks the winners.
                </>
              ) : (
                "The person who started this challenge picks the winners."
              )}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <BackLink />
      <EmptyState
        className="mt-6"
        icon={<Trophy className="h-5 w-5" aria-hidden />}
        title="Challenge not found"
        body="It may still be a draft, or the link is wrong."
        action={<ButtonLink to="/challenges">See challenges</ButtonLink>}
      />
    </div>
  );
}
