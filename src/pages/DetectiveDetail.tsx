import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Lock, Search, Trash2, Trophy } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { useTitle } from "../hooks/useDocumentTitle";
import {
  deleteCase,
  detectiveKeys,
  getCase,
  getCaseSecret,
  getMyGuess,
  isRevealDue,
  listScores,
  normalizeTags,
  revealCase,
  submitGuess,
  withdrawGuess,
} from "../lib/features/detective";
import type { DetectiveCase } from "../lib/types";
import { caseFlyer, caseSeed } from "../lib/caseFlyer";
import { displayName } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { Avatar } from "../components/Avatar";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { CoverPlate } from "../components/CoverPlate";
import { FlyerButton } from "../components/ShareButton";
import { ChipInput } from "../components/ChipInput";
import { ConfirmDialog } from "../components/Dialog";
import { DraftNote, FormError } from "../components/Field";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink, Spinner, cx } from "../components/ui";
import { IDEAS_C_LIMITS as L, STYLE_TAG_PRESETS, timeLeft, useNow, useProfiles, whenText } from "../components/ideasC/common";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCORING = "You get one point for each real style tag you match. Spelling and capitals do not matter, but the words must be the same.";

function Trail({ current }: { current?: string }) {
  return <Breadcrumbs trail={[{ to: "/play", label: "Play" }, { to: "/detective", label: "Prompt Detective" }]} current={current} />;
}

function TagList({ tags, hits }: { tags: string[]; hits?: string[] }) {
  const hit = new Set((hits ?? []).map((t) => t.toLowerCase()));
  return (
    <ul className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <li key={t} className={cx("rounded-md px-2 py-0.5 text-sm", hits && hit.has(t.toLowerCase()) ? "bg-success/15 font-medium text-success" : "bg-ink-700 text-fg-soft")}>
          {hits && hit.has(t.toLowerCase()) && <Check className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />}
          {t}
          {hits && hit.has(t.toLowerCase()) && <span className="sr-only"> (match)</span>}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- player: one guess, editable until reveal ---------------- */
function GuessForm({ c }: { c: DetectiveCase }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const mine = useQuery({ queryKey: detectiveKeys.myGuess(c.id, user?.id), enabled: Boolean(user), queryFn: () => getMyGuess(c.id, user!.id) });
  // The draft holds only unsaved changes; until the person edits, the form shows the saved guess.
  const [d, setD, draft] = useDraft(user ? `case-guess-${c.id}` : null, { touched: false, tags: [] as string[] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tagsError, setTagsError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const saved = mine.data;
  const tags = d.touched ? d.tags : saved?.tags ?? [];

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: detectiveKeys.myGuess(c.id, user?.id) });
    await qc.invalidateQueries({ queryKey: detectiveKeys.detail(c.id) });
  };
  const save = async () => {
    if (!user) return;
    if (tags.length === 0) {
      setTagsError("Add at least one tag you think was used.");
      window.setTimeout(() => sectionRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], input')?.focus(), 0);
      return;
    }
    setTagsError(null);
    setBusy(true);
    setError(null);
    try {
      await submitGuess(user.id, c.id, tags);
      await refresh();
      draft.clear();
      toast.success("Your guess is saved. You can change it until the reveal.");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  const withdraw = async () => {
    if (!user || !saved) return;
    const before = saved.tags;
    setBusy(true);
    try {
      await withdrawGuess(user.id, c.id);
      setConfirm(false);
      draft.clear();
      toast.success("Your guess was taken back.", {
        label: "Undo",
        onClick: () => void submitGuess(user.id, c.id, before).then(refresh, (err) => toast.error(friendlyError(err))),
      });
      await refresh();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (!user)
    return (
      <div className="card p-5">
        <p className="text-sm text-fg-muted">Sign in to make a guess. Anyone can listen.</p>
        <ButtonLink to={`/auth?next=${encodeURIComponent(`/detective/${c.id}`)}`} size="sm" className="mt-3">
          Sign in to guess
        </ButtonLink>
      </div>
    );
  if (mine.isLoading) return <Spinner />;
  const changed = JSON.stringify(normalizeTags(tags)) !== JSON.stringify(normalizeTags(saved?.tags ?? []));

  return (
    <section ref={sectionRef} aria-labelledby="guess-h" className="card space-y-4 p-5 sm:p-6">
      <div>
        <h2 id="guess-h" className="text-xl font-[750]">
          Your guess
        </h2>
        <p className="mt-1 text-sm text-fg-muted">{SCORING}</p>
      </div>
      <DraftNote draft={draft} />
      <ChipInput
        label="Style tags you think were used"
        value={tags}
        onChange={(next) => setD({ touched: true, tags: next })}
        presets={STYLE_TAG_PRESETS}
        max={L.tags.max}
        maxLength={L.tags.length}
        hint="Pick from the list or type your own and press Enter."
        error={tagsError}
      />
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        {saved ? (
          <Button variant="ghost" onClick={() => setConfirm(true)}>
            Take back my guess
          </Button>
        ) : (
          <span />
        )}
        <Button onClick={() => void save()} loading={busy} disabled={!changed}>
          {saved ? "Save my change" : "Save my guess"}
        </Button>
      </div>
      <p className="text-sm text-fg-muted">
        {saved ? `Your guess is saved (${saved.tags.length} ${saved.tags.length === 1 ? "tag" : "tags"}). You can change it until the reveal.` : "You get one guess. Nothing is sent until you press Save my guess."}
      </p>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => void withdraw()}
        title="Take back your guess?"
        description="Your guess is removed. You can guess again until the reveal."
        confirmLabel="Take back my guess"
        cancelLabel="No, keep my guess"
        danger
        loading={busy}
        error={error}
      />
    </section>
  );
}

/* ---------------- creator: see the secret, reveal ---------------- */
function CreatorPanel({ c, due }: { c: DetectiveCase; due: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const secret = useQuery({ queryKey: detectiveKeys.secret(c.id), queryFn: () => getCaseSecret(c.id) });
  const [revealing, setRevealing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reveal = async () => {
    setBusy(true);
    setError(null);
    try {
      await revealCase(c.id);
      setRevealing(false);
      toast.success("Revealed. Players can see the answer and their scores now.");
      await qc.invalidateQueries({ queryKey: detectiveKeys.all });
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
      await deleteCase(c.id);
      toast.success("Case removed.");
      await qc.invalidateQueries({ queryKey: detectiveKeys.all });
      navigate("/detective");
    } catch (err) {
      setError(friendlyError(err));
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="creator-h" className="card space-y-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="creator-h" className="flex items-center gap-2 text-xl font-[750]">
          <Lock className="h-4 w-4 text-accent-text" aria-hidden /> Your secret prompt
        </h2>
        {due && <Badge tone="warn">Ready to reveal</Badge>}
      </div>
      <p className="text-sm text-fg-muted">Only you can see this until the reveal. You can't guess on your own case.</p>
      {secret.isLoading ? (
        <Spinner />
      ) : secret.isError ? (
        <ErrorState compact error={secret.error} onRetry={() => secret.refetch()} />
      ) : secret.data ? (
        <>
          <TagList tags={secret.data.true_tags} />
          {secret.data.true_prompt && <p className="whitespace-pre-line break-words text-sm text-fg-soft">{secret.data.true_prompt}</p>}
        </>
      ) : null}
      <p className="text-sm text-fg-soft">
        <span className="font-semibold tabular-nums text-fg">{c.guess_count}</span> {c.guess_count === 1 ? "person has" : "people have"} guessed.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setRevealing(true)}>{due ? "Reveal now" : "Reveal early"}</Button>
        <Button variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
          <Trash2 className="h-4 w-4" aria-hidden /> Remove case
        </Button>
      </div>
      <ConfirmDialog
        open={revealing}
        onClose={() => setRevealing(false)}
        onConfirm={() => void reveal()}
        title={due ? "Reveal the answer?" : "Reveal early?"}
        description="Guessing stops for everyone. Everyone sees your prompt and the scores, and players get a notification. This can't be undone."
        confirmLabel="Reveal the answer"
        cancelLabel="No, keep it hidden"
        danger
        loading={busy}
        error={error}
      />
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => void remove()}
        title="Remove this case?"
        description="The case, your secret prompt and all guesses are removed. The song stays on Suno."
        confirmLabel="Remove case"
        danger
        loading={busy}
        error={error}
      />
    </section>
  );
}

/* ---------------- after the reveal ---------------- */
function Answer({ c }: { c: DetectiveCase }) {
  const { user } = useAuth();
  const secret = useQuery({ queryKey: detectiveKeys.secret(c.id), queryFn: () => getCaseSecret(c.id) });
  const scores = useQuery({ queryKey: detectiveKeys.scores(c.id), queryFn: () => listScores(c.id) });
  const people = useProfiles((scores.data ?? []).map((s) => s.guesser_id));
  const mine = scores.data?.find((s) => s.guesser_id === user?.id);
  const list = scores.data ?? [];
  // Only a case the server has flipped to revealed gets a flyer (caseFlyer checks the status too).
  const flyer = c.status === "revealed" && secret.data ? caseFlyer(c, secret.data, mine) : null;

  return (
    <div className="space-y-8">
      <section aria-labelledby="answer-h" className="card space-y-3 border-accent/50 p-5 sm:p-6">
        <h2 id="answer-h" className="text-xl font-[750]">
          The real prompt
        </h2>
        {secret.isLoading ? (
          <Spinner />
        ) : secret.isError ? (
          <ErrorState compact error={secret.error} onRetry={() => secret.refetch()} />
        ) : secret.data ? (
          <>
            <TagList tags={secret.data.true_tags} />
            {secret.data.true_prompt && <p className="whitespace-pre-line break-words text-base text-fg-soft">{secret.data.true_prompt}</p>}
          </>
        ) : (
          <p className="text-sm text-fg-muted">The answer is not available yet. Try again in a moment.</p>
        )}
        {flyer && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-ink-600 pt-4">
            <FlyerButton path={`/detective/${c.id}`} flyer={flyer} />
            <p className="text-sm text-fg-muted">{mine ? "A Case closed flyer with the real tags, how many guessed and your score." : "A Case closed flyer with the real tags and how many guessed."}</p>
          </div>
        )}
      </section>

      {mine && (
        <section aria-labelledby="mine-h" className="card space-y-3 p-5 sm:p-6">
          <h2 id="mine-h" className="text-lg font-[750]">
            Your score: {mine.score} of {mine.total_tags}
          </h2>
          <p className="text-sm text-fg-muted">Tags with a check mark are the ones you got right.</p>
          <TagList tags={mine.tags} hits={mine.hits} />
        </section>
      )}

      <section aria-labelledby="board-h" className="space-y-4">
        <h2 id="board-h" className="flex items-center gap-2 text-xl font-[750]">
          <Trophy className="h-5 w-5 text-accent-text" aria-hidden /> Top detectives
        </h2>
        {scores.isLoading ? (
          <Spinner />
        ) : scores.isError ? (
          <ErrorState compact error={scores.error} onRetry={() => scores.refetch()} />
        ) : list.length === 0 ? (
          <p className="text-sm text-fg-muted">Nobody guessed on this case.</p>
        ) : (
          <ol className="space-y-2">
            {list.map((s, i) => {
              const p = people.data?.get(s.guesser_id);
              return (
                <li key={s.guesser_id} className={cx("card flex items-center gap-3 p-3 sm:p-4", s.guesser_id === user?.id && "border-accent/50")}>
                  <span className="w-6 text-right font-semibold tabular-nums text-fg-muted">{i + 1}.</span>
                  <Avatar profile={p} size="sm" />
                  <span className="min-w-0 flex-1">
                    {p ? (
                      <Link to={`/u/${p.handle}`} className="font-medium underline decoration-fg-subtle/40 underline-offset-4 hover:decoration-fg">
                        {displayName(p)}
                      </Link>
                    ) : (
                      <span className="font-medium">A player</span>
                    )}
                    <span className="block truncate text-xs text-fg-subtle">Matched: {s.hits.length ? s.hits.join(", ") : "none"}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    {s.score} {s.score === 1 ? "point" : "points"}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

/** Time is up but nobody has flipped the case yet: anyone signed in can, which sends the notifications. */
function DueBanner({ c }: { c: DetectiveCase }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user || c.status === "revealed") return null;
  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await revealCase(c.id);
      toast.success("Revealed. Everyone who guessed gets a notification.");
      await qc.invalidateQueries({ queryKey: detectiveKeys.all });
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="card space-y-3 border-warn/40 p-5">
      <p className="text-sm text-fg-soft">Time is up, so guessing has stopped. Press Reveal to show the answer to everyone and tell the players.</p>
      <FormError message={error} />
      <Button size="sm" onClick={() => void go()} loading={busy}>
        Reveal
      </Button>
    </div>
  );
}

export default function DetectiveDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const now = useNow();
  const valid = UUID.test(id);
  const q = useQuery({ queryKey: detectiveKeys.detail(id), enabled: valid, queryFn: () => getCase(id) });
  const c = q.data;
  useTitle(c?.title);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <Trail />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!c) return <Missing />;

  const isCreator = user?.id === c.creator_id;
  const due = isRevealDue(c, now);
  const left = timeLeft(c.reveal_at, now);

  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <Trail current={c.title} />
        <header className="mt-6 flex items-start gap-5">
          <CoverPlate seed={caseSeed(c)} title={c.title} className="hidden w-24 sm:block" />
          <div className="min-w-0 flex-1">
          <p className="eyebrow mb-2">Prompt Detective</p>
          <h1 className="normal-case break-words text-3xl font-extrabold leading-tight sm:text-4xl">{c.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            {c.creator && (
              <Link to={`/u/${c.creator.handle}`} className="flex items-center gap-2 rounded-full border border-ink-600 bg-ink-900 py-1 pl-1 pr-3 hover:border-ink-500">
                <Avatar profile={c.creator} size="xs" />
                <span className="font-medium text-fg-soft">{displayName(c.creator)}</span>
              </Link>
            )}
            {c.status === "revealed" ? (
              <Badge tone="success">Revealed</Badge>
            ) : due ? (
              <Badge tone="warn">Ready to reveal</Badge>
            ) : (
              <Badge tone="accent">Reveals in {left}</Badge>
            )}
            <span className="text-fg-subtle">
              {c.guess_count} {c.guess_count === 1 ? "guess" : "guesses"}
            </span>
            {c.status === "open" && !due && <span className="text-fg-subtle">Answer shows {whenText(c.reveal_at)}</span>}
          </div>
          </div>
        </header>

        <div className="mt-8 space-y-8">
          <SunoMedia url={c.suno_url} title={c.title} />
          {c.song_id && (
            <p className="text-sm">
              <Link to={`/songs/${c.song_id}`} className="link">
                Open the song page
              </Link>
            </p>
          )}
          {c.status === "open" && !due && <p className="text-sm text-fg-muted">Listen closely. Which style tags do you think made this sound?</p>}
          {due && <DueBanner c={c} />}
          {due ? <Answer c={c} /> : isCreator ? <CreatorPanel c={c} due={due} /> : <GuessForm c={c} />}
        </div>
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
        icon={<Search className="h-5 w-5" aria-hidden />}
        title="Case not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/detective">See all cases</ButtonLink>}
      />
    </div>
  );
}
