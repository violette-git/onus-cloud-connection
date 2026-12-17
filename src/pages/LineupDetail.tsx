import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Crown, EyeOff, ListMusic, Trash2, Vote } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { useTitle } from "../hooks/useDocumentTitle";
import {
  ballotSeed,
  castVote,
  closeLineup,
  deleteLineup,
  fetchBallot,
  getLineup,
  getMyVote,
  getTallies,
  lineupKeys,
  listTakes,
  listVotes,
  withdrawVote,
} from "../lib/features/lineups";
import type { Lineup, LineupTally, LineupVote } from "../lib/types";
import { displayName } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { Avatar } from "../components/Avatar";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { CoverPlate } from "../components/CoverPlate";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { DraftNote, FormError, TextArea, Toggle } from "../components/Field";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink, Spinner, cx } from "../components/ui";
import { IDEAS_C_LIMITS as L, timeLeft, useNow, whenText } from "../components/ideasC/common";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Trail({ current }: { current?: string }) {
  return <Breadcrumbs trail={[{ to: "/play", label: "Play" }, { to: "/lineups", label: "Take Lineups" }]} current={current} />;
}

/**
 * A take's cover plate. Seeded from the take's own id only (never the creator, the label or the
 * position), and drawn without a title, so it looks the same before and after the reveal and says
 * nothing a listener did not already have. Decorative: the take's name is the heading next to it.
 */
function TakePlate({ takeId, className }: { takeId: string; className?: string }) {
  return <CoverPlate seed={takeId} className={className ?? "h-14 w-14"} />;
}

function HiddenNote() {
  return (
    <p className="flex items-start gap-2 rounded-lg border border-ink-600 bg-ink-900 px-3.5 py-2.5 text-sm text-fg-muted">
      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />
      <span>Take names are hidden and the order is shuffled for each listener, so everyone judges by ear. Names show after the lineup closes.</span>
    </p>
  );
}

/* ---------------- listener: vote ---------------- */
function Ballot({ lineup }: { lineup: Lineup }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const now = useNow();
  const viewer = user?.id ?? "guest";
  const ballot = useQuery({ queryKey: lineupKeys.ballot(lineup.id, viewer), queryFn: () => fetchBallot(lineup.id, user ? null : ballotSeed()) });
  const mine = useQuery({ queryKey: lineupKeys.myVote(lineup.id, user?.id), enabled: Boolean(user), queryFn: () => getMyVote(lineup.id, user!.id) });
  // The draft holds only unsaved changes; until the person edits, the form shows the saved vote.
  const [d, setD, draft] = useDraft(user ? `lineup-vote-${lineup.id}` : null, { touched: false, takeId: "", reason: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const saved = mine.data;
  const v = d.touched ? d : { takeId: saved?.take_id ?? "", reason: saved?.reason ?? "" };
  const setV = (patch: Partial<{ takeId: string; reason: string }>) => setD({ touched: true, takeId: v.takeId, reason: v.reason, ...patch });

  const votingEnded = Boolean(lineup.closes_at && !timeLeft(lineup.closes_at, now));
  const takes = ballot.data ?? [];
  const letterOf = (id: string) => takes.find((t) => t.take_id === id)?.letter;
  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: lineupKeys.ballot(lineup.id, viewer) }),
      qc.invalidateQueries({ queryKey: lineupKeys.myVote(lineup.id, user?.id) }),
      qc.invalidateQueries({ queryKey: lineupKeys.detail(lineup.id) }),
    ]);
  };

  const save = async () => {
    if (!user) return;
    if (!v.takeId) {
      setError("Pick one take first. Press the Pick button under the take you like best.");
      sectionRef.current?.querySelector<HTMLElement>("button[aria-pressed]")?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await castVote(user.id, lineup.id, v.takeId, v.reason);
      await refresh();
      draft.clear();
      toast.success(`Your vote for Take ${letterOf(v.takeId) ?? ""} is saved. You can change it until voting ends.`);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const withdraw = async () => {
    if (!user || !saved) return;
    const before = saved;
    setBusy(true);
    setError(null);
    try {
      await withdrawVote(user.id, lineup.id);
      setConfirmWithdraw(false);
      draft.clear();
      toast.success("Your vote was taken back.", {
        label: "Undo",
        onClick: () => {
          void castVote(user.id, lineup.id, before.take_id, before.reason).then(refresh, (err) => toast.error(friendlyError(err)));
        },
      });
      await refresh();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (ballot.isLoading) return <Spinner />;
  if (ballot.isError) return <ErrorState compact error={ballot.error} onRetry={() => ballot.refetch()} />;

  const dirty = saved ? saved.take_id !== v.takeId || (saved.reason ?? "") !== v.reason.trim() : Boolean(v.takeId);

  return (
    <section ref={sectionRef} aria-labelledby="ballot-h" className="space-y-6">
      <div>
        <h2 id="ballot-h" className="text-xl font-[750]">
          Listen, then pick the keeper
        </h2>
        <p className="mt-1 text-sm text-fg-muted">Play each take. Pick the one the creator should keep. You can say why if you like.</p>
      </div>
      <HiddenNote />
      <div className="grid gap-6">
        {takes.map((t) => {
          const picked = v.takeId === t.take_id;
          return (
            <div key={t.take_id} className={cx("card space-y-4 p-4 sm:p-5", picked && "border-accent ring-1 ring-accent")}>
              <div className="flex items-center gap-3">
                <TakePlate takeId={t.take_id} />
                <h3 className="min-w-0 flex-1 text-lg font-semibold">Take {t.letter}</h3>
                {saved?.take_id === t.take_id && <Badge tone="accent">Your saved vote</Badge>}
              </div>
              <SunoMedia url={t.suno_url} title={`Take ${t.letter}`} label={`Listen to Take ${t.letter} on Suno`} />
              {user && !votingEnded && (
                <Button variant={picked ? "primary" : "secondary"} aria-pressed={picked} onClick={() => setV({ takeId: t.take_id })}>
                  {picked ? `Take ${t.letter} picked` : `Pick Take ${t.letter}`}
                </Button>
              )}
            </div>
          );
        })}
      </div>

      {!user ? (
        <div className="card p-5">
          <p className="text-sm text-fg-muted">Sign in to vote. Anyone can listen.</p>
          <ButtonLink to={`/auth?next=${encodeURIComponent(`/lineups/${lineup.id}`)}`} size="sm" className="mt-3">
            Sign in to vote
          </ButtonLink>
        </div>
      ) : votingEnded ? (
        <div className="card p-5 text-sm text-fg-muted">
          Voting ended {lineup.closes_at ? whenText(lineup.closes_at) : ""}. The creator will close the lineup and pick the keeper soon.
          {saved ? ` You voted for Take ${letterOf(saved.take_id) ?? ""}.` : ""}
        </div>
      ) : (
        <div className="card space-y-4 p-5 sm:p-6">
          <DraftNote draft={draft} />
          <TextArea
            label="Why this take?"
            optional
            rows={3}
            value={v.reason}
            onChange={(e) => setV({ reason: e.target.value })}
            maxLength={L.reason.max}
            showCount
            hint="Everyone can read reasons after the lineup closes. Until then only you see yours."
          />
          <FormError message={error} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            {saved ? (
              <Button variant="ghost" onClick={() => setConfirmWithdraw(true)}>
                Take back my vote
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={() => void save()} loading={busy} disabled={!dirty}>
              <Vote className="h-4 w-4" aria-hidden /> {saved ? "Save my change" : "Save my vote"}
            </Button>
          </div>
          <p className="text-sm text-fg-muted">
            {saved ? "Your vote is saved. You can change it or take it back until voting ends." : "Nothing is sent until you press Save my vote."}
          </p>
        </div>
      )}
      <ConfirmDialog
        open={confirmWithdraw}
        onClose={() => setConfirmWithdraw(false)}
        onConfirm={() => void withdraw()}
        title="Take back your vote?"
        description="Your vote and your reason are removed. You can vote again while voting is open."
        confirmLabel="Take back my vote"
        cancelLabel="No, keep my vote"
        danger
        loading={busy}
        error={error}
      />
    </section>
  );
}

/* ---------------- creator: watch and close ---------------- */
function CreatorPanel({ lineup }: { lineup: Lineup }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const takes = useQuery({ queryKey: lineupKeys.takes(lineup.id), queryFn: () => listTakes(lineup.id) });
  const [closing, setClosing] = useState(false);
  const [mode, setMode] = useState<"votes" | "pick">(lineup.vote_count > 0 ? "votes" : "pick");
  const [pick, setPick] = useState("");
  const [attach, setAttach] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const close = async () => {
    if (mode === "pick" && !pick) {
      setError("Pick the take you want to keep.");
      document.querySelector<HTMLInputElement>('input[name="pick"]')?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await closeLineup(lineup.id, { winnerTakeId: mode === "pick" ? pick : null, attachSong: attach });
      setClosing(false);
      toast.success(attach ? "Lineup closed. The keeper is now in your songs." : "Lineup closed. Everyone can see the results now.");
      await qc.invalidateQueries({ queryKey: lineupKeys.all });
      await qc.invalidateQueries({ queryKey: ["my-songs"] });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await deleteLineup(lineup.id);
      toast.success("Lineup removed.");
      await qc.invalidateQueries({ queryKey: lineupKeys.all });
      navigate("/lineups");
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="creator-h" className="space-y-6">
      <div className="card space-y-3 p-5 sm:p-6">
        <h2 id="creator-h" className="text-xl font-[750]">
          Your lineup
        </h2>
        <p className="text-base text-fg-soft">
          <span className="text-2xl font-semibold tabular-nums text-fg">{lineup.vote_count}</span> {lineup.vote_count === 1 ? "person has" : "people have"} voted.
        </p>
        <p className="text-sm text-fg-muted">You can't vote on your own lineup. You see which take people picked only after you close it, so the count can't sway you.</p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            onClick={() => {
              setError(null);
              setClosing(true);
            }}
          >
            <Crown className="h-4 w-4" aria-hidden /> Close and pick the keeper
          </Button>
          <Button variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
            <Trash2 className="h-4 w-4" aria-hidden /> Remove lineup
          </Button>
        </div>
      </div>

      <div>
        <h3 className="text-lg font-semibold">Your takes, in your order</h3>
        <p className="mt-1 text-sm text-fg-muted">Listeners do not see these names or this order.</p>
      </div>
      {takes.isLoading ? (
        <Spinner />
      ) : takes.isError ? (
        <ErrorState compact error={takes.error} onRetry={() => takes.refetch()} />
      ) : (
        <div className="grid gap-6">
          {(takes.data ?? []).map((t) => (
            <div key={t.id} className="card space-y-3 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <TakePlate takeId={t.id} className="h-12 w-12" />
                <h4 className="min-w-0 flex-1 break-words font-semibold">
                  Take {t.position}
                  {t.label ? <span className="font-normal text-fg-muted">: {t.label}</span> : null}
                </h4>
              </div>
              <SunoMedia url={t.suno_url} title={`Take ${t.position}`} />
            </div>
          ))}
        </div>
      )}

      <Modal
        open={closing}
        onClose={() => setClosing(false)}
        title="Close the lineup?"
        description="Voting stops for everyone. Then everyone can see the votes, the reasons and the names of your takes. This can't be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setClosing(false)}>
              No, keep voting open
            </Button>
            <Button onClick={() => void close()} loading={busy}>
              Close and pick the keeper
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <fieldset className="space-y-2">
            <legend className="field-label">How should the keeper be chosen?</legend>
            <label className={cx("flex min-h-[24px] items-start gap-2 text-sm", lineup.vote_count === 0 && "opacity-60")}>
              <input type="radio" name="mode" className="mt-1" checked={mode === "votes"} disabled={lineup.vote_count === 0} onChange={() => setMode("votes")} />
              <span>
                The take with the most votes
                {lineup.vote_count === 0 && <span className="block text-fg-muted">Nobody has voted yet, so pick it yourself.</span>}
              </span>
            </label>
            <label className="flex min-h-[24px] items-start gap-2 text-sm">
              <input type="radio" name="mode" className="mt-1" checked={mode === "pick"} onChange={() => setMode("pick")} />
              <span>I'll pick the keeper myself</span>
            </label>
          </fieldset>
          {mode === "pick" && (
            <fieldset className="space-y-2">
              <legend className="field-label">Your keeper</legend>
              {(takes.data ?? []).map((t) => (
                <label key={t.id} className="flex min-h-[24px] items-center gap-2 text-sm">
                  <input type="radio" name="pick" checked={pick === t.id} onChange={() => setPick(t.id)} />
                  Take {t.position}
                  {t.label ? `: ${t.label}` : ""}
                </label>
              ))}
              {lineup.vote_count > 0 && (
                <p className="rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">
                  Heads up: this may not be the take with the most votes. Everyone will see the votes next to your pick.
                </p>
              )}
            </fieldset>
          )}
          <Toggle checked={attach} onChange={setAttach} label="Add the keeper to my songs" description="It gets its own song page with the lineup's title." />
          <FormError message={error} />
        </div>
      </Modal>
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => void remove()}
        title="Remove this lineup?"
        description="The lineup, its takes and all votes are removed from ONUS. Your songs stay on Suno."
        confirmLabel="Remove lineup"
        danger
        loading={busy}
        error={error}
      />
    </section>
  );
}

/* ---------------- after close: results ---------------- */
function Results({ lineup }: { lineup: Lineup }) {
  const { user } = useAuth();
  const viewer = user?.id ?? "guest";
  const tallies = useQuery({ queryKey: lineupKeys.tallies(lineup.id), queryFn: () => getTallies(lineup.id) });
  const votes = useQuery({ queryKey: lineupKeys.votes(lineup.id), queryFn: () => listVotes(lineup.id) });
  // The letters this listener heard, so "You heard this as Take B" makes sense.
  const ballot = useQuery({
    queryKey: lineupKeys.ballot(lineup.id, viewer),
    enabled: Boolean(user) && user?.id !== lineup.creator_id,
    queryFn: () => fetchBallot(lineup.id, null),
  });

  if (tallies.isLoading) return <Spinner />;
  if (tallies.isError) return <ErrorState compact error={tallies.error} onRetry={() => tallies.refetch()} />;
  const list = tallies.data ?? [];
  const total = list.reduce((s, t) => s + t.votes, 0);
  const top = Math.max(0, ...list.map((t) => t.votes));
  const winner = list.find((t) => t.is_winner) ?? list.find((t) => t.take_id === lineup.winner_take_id);
  const others = list.filter((t) => t !== winner);
  const letter = (id: string) => ballot.data?.find((b) => b.take_id === id)?.letter;
  const myVote = votes.data?.find((x) => x.voter_id === user?.id);
  const byTake = (id: string) => (votes.data ?? []).filter((x) => x.take_id === id);
  const name = (t: LineupTally) => `Take ${t.position}${t.label ? `: ${t.label}` : ""}`;

  return (
    <div className="space-y-10">
      {winner && (
        <section aria-labelledby="keeper-h" className="card space-y-4 border-accent/50 p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <TakePlate takeId={winner.take_id} className="h-20 w-20" />
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <Crown className="h-5 w-5 text-accent-text" aria-hidden />
              <h2 id="keeper-h" className="min-w-0 break-words text-xl font-[750]">
                The keeper: {name(winner)}
              </h2>
            </div>
          </div>
          <p className="text-sm text-fg-muted">
            {winner.votes} of {total} {total === 1 ? "vote" : "votes"}.
            {letter(winner.take_id) ? ` You heard this one as Take ${letter(winner.take_id)}.` : ""}
            {winner.votes < top ? " The creator picked this take even though another take got more votes." : ""}
          </p>
          <SunoMedia url={winner.suno_url} title={name(winner)} />
          {lineup.song_id ? (
            <Link to={`/songs/${lineup.song_id}`} className="link text-sm">
              Open the keeper's song page
            </Link>
          ) : user?.id === lineup.creator_id ? (
            <p className="text-sm text-fg-muted">
              Want it on your profile?{" "}
              <Link to="/songs/new" className="link">
                Add it as a song
              </Link>{" "}
              with its Suno link.
            </p>
          ) : null}
        </section>
      )}

      <section aria-labelledby="tally-h" className="space-y-4">
        <h2 id="tally-h" className="text-xl font-[750]">
          How people voted
        </h2>
        {myVote && <p className="text-sm text-fg-muted">You voted for {(() => { const t = list.find((x) => x.take_id === myVote.take_id); return t ? name(t) : "a take"; })()}.</p>}
        <ul className="space-y-3">
          {list.map((t) => {
            const pct = total ? Math.round((t.votes / total) * 100) : 0;
            return (
              <li key={t.take_id} className="card p-4">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <TakePlate takeId={t.take_id} className="h-9 w-9" />
                  <span className="min-w-0 flex-1 break-words font-medium text-fg">
                    {name(t)}
                    {t.is_winner && <span className="ml-2 text-accent-text">(keeper)</span>}
                  </span>
                  <span className="tabular-nums text-fg-muted">
                    {t.votes} {t.votes === 1 ? "vote" : "votes"} ({pct}%)
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-700" aria-hidden>
                  <div className={cx("h-full rounded-full", t.is_winner ? "bg-accent" : "bg-fg-subtle")} style={{ width: `${pct}%` }} />
                </div>
                <Reasons votes={byTake(t.take_id)} />
              </li>
            );
          })}
        </ul>
        {votes.isError && <p className="text-sm text-fg-muted">Reasons could not be loaded right now.</p>}
      </section>

      {others.length > 0 && (
        <section aria-labelledby="alt-h" className="space-y-4">
          <div>
            <h2 id="alt-h" className="text-xl font-[750]">
              Alternate takes
            </h2>
            <p className="mt-1 text-sm text-fg-muted">The takes that were not picked. They are still worth a listen.</p>
          </div>
          <div className="grid gap-6">
            {others.map((t) => (
              <div key={t.take_id} className="card space-y-3 p-4 sm:p-5">
                <div className="flex items-center gap-3">
                  <TakePlate takeId={t.take_id} className="h-12 w-12" />
                  <h3 className="min-w-0 flex-1 break-words font-semibold">{name(t)}</h3>
                </div>
                <SunoMedia url={t.suno_url} title={name(t)} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Reasons({ votes }: { votes: LineupVote[] }) {
  const withReason = votes.filter((v) => v.reason);
  if (withReason.length === 0) return null;
  return (
    <ul className="mt-3 space-y-2 border-t border-ink-600 pt-3">
      {withReason.map((v) => (
        <li key={v.voter_id} className="flex items-start gap-2 text-sm">
          <Avatar profile={v.voter} size="xs" />
          <span className="min-w-0">
            <span className="font-medium text-fg">{displayName(v.voter)}</span>
            <span className="text-fg-soft">: {v.reason}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function LineupDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const now = useNow();
  const valid = UUID.test(id);
  const q = useQuery({ queryKey: lineupKeys.detail(id), enabled: valid, queryFn: () => getLineup(id) });
  const lineup = q.data;
  useTitle(lineup?.title);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <Trail />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!lineup) return <Missing />;

  const isCreator = user?.id === lineup.creator_id;
  const left = lineup.closes_at ? timeLeft(lineup.closes_at, now) : null;

  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <Trail current={lineup.title} />
        <header className="mt-6">
          <p className="eyebrow mb-2">Take Lineup</p>
          <h1 className="normal-case break-words text-3xl font-extrabold leading-tight sm:text-4xl">{lineup.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {lineup.creator && (
              <Link to={`/u/${lineup.creator.handle}`} className="flex items-center gap-2 rounded-full border border-ink-600 bg-ink-900 py-1 pl-1 pr-3 hover:border-ink-500">
                <Avatar profile={lineup.creator} size="xs" />
                <span className="font-medium text-fg-soft">{displayName(lineup.creator)}</span>
              </Link>
            )}
            {lineup.status === "closed" ? (
              <Badge tone="success">Keeper picked</Badge>
            ) : left ? (
              <Badge tone="accent">Voting open · closes in {left}</Badge>
            ) : lineup.closes_at ? (
              <Badge tone="warn">Voting ended</Badge>
            ) : (
              <Badge tone="accent">Voting open</Badge>
            )}
            <span className="text-fg-subtle">
              {lineup.vote_count} {lineup.vote_count === 1 ? "vote" : "votes"}
            </span>
          </div>
        </header>

        <section className="card mt-8 p-5 sm:p-6">
          <h2 className="mb-2 label">The prompt behind every take</h2>
          <p className="whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{lineup.prompt}</p>
        </section>

        <div className="mt-10">{lineup.status === "closed" ? <Results lineup={lineup} /> : isCreator ? <CreatorPanel lineup={lineup} /> : <Ballot lineup={lineup} />}</div>
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <Trail />
      <EmptyState
        className="mt-6"
        icon={<ListMusic className="h-5 w-5" aria-hidden />}
        title="Lineup not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/lineups">See all lineups</ButtonLink>}
      />
    </div>
  );
}
