/**
 * /swap: review swaps. Put a song in line and three artists review it; review three songs for each one after the first.
 * ONUS hands out the songs (swap_next holds one for 30 minutes), so that is only ever asked for by a press.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, Check, Headphones, Lock, Send, SkipForward, ThumbsUp } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader, PersonLine } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { ConfirmDialog } from "../components/Dialog";
import { DraftNote, FormError, TextArea, TextField, focusFirstInvalid } from "../components/Field";
import { MadeTags } from "../components/MadeTags";
import { ReportButton } from "../components/ReportButton";
import { ShareButton } from "../components/ShareButton";
import { SongMedia } from "../components/SongMedia";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink, cx } from "../components/ui";
import { useDraft } from "../hooks/useDraft";
import { friendlyError } from "../lib/errors";
import {
  LISTEN_SECONDS,
  SWAP_ASK_MAX,
  SWAP_REVIEWS,
  SWAP_TEXT,
  addToSwap,
  boxesFull,
  closeSwap,
  fetchSwapMine,
  formatAt,
  listenLeft,
  markSwapHelpful,
  moreNeeded,
  nextSwap,
  parseAt,
  reportSwapReview,
  reviewErrors,
  reviewsWord,
  sendRefusal,
  sendSwapReview,
  standingLine,
  swapKeys,
  swapState,
  type ReviewText,
  type SwapEntry,
  type SwapMine,
  type SwapReview,
  type SwapTurn,
} from "../lib/features/swap";
import { displayName, timeAgo } from "../lib/format";

type Held = { turn: SwapTurn; gotAt: number };

/** Brings a part of the page up and moves focus to its heading, so nobody is left at the bottom of a form that closed. */
function goTo(id: string) {
  window.setTimeout(() => {
    const el = document.getElementById(id);
    el?.scrollIntoView({ block: "start" });
    el?.focus({ preventScroll: true });
  }, 0);
}
const REVIEW_H = "swap-review-h";
const YOURS_H = "yours";
const HEADING = "scroll-mt-28 text-xl font-[750] focus:outline-none";

/* ------------------------------------------------------------------ where you stand */

function Standing({ mine }: { mine: SwapMine }) {
  const full = boxesFull(mine.owed);
  return (
    <section aria-label="Where you stand" className="card flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex gap-2" role="img" aria-label={`${full} of ${SWAP_REVIEWS} boxes full`} data-testid="swap-boxes" data-full={full}>
          {Array.from({ length: SWAP_REVIEWS }, (_, i) => (
            <span
              key={i}
              className={cx(
                "flex h-12 w-12 items-center justify-center rounded-cut-sm border-2 font-display text-xl font-extrabold stretch-75",
                i < full ? "border-accent bg-accent text-accent-fg" : "border-dashed border-line text-fg-muted",
              )}
            >
              {i < full ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : i + 1}
            </span>
          ))}
        </div>
        <div className="min-w-0">
          <p role="status" className="text-base font-semibold text-fg">
            {standingLine(mine.owed, mine.songs.length)}
          </p>
          {mine.owed === 0 && mine.can_add.length > 0 && (
            <button type="button" onClick={() => goTo(YOURS_H)} className="link inline-flex !min-h-[44px] items-center text-sm font-semibold">
              Put a song in line
            </button>
          )}
        </div>
      </div>
      <dl className="flex shrink-0 gap-8">
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-fg-muted">{mine.given === 1 ? "review given" : "reviews given"}</dt>
          <dd className="font-display text-3xl font-extrabold tabular-nums leading-none stretch-75">{mine.given}</dd>
        </div>
        <div className="flex flex-col-reverse">
          <dt className="text-xs text-fg-muted">{mine.waiting === 1 ? "song waiting for you" : "songs waiting for you"}</dt>
          <dd className="font-display text-3xl font-extrabold tabular-nums leading-none stretch-75">{mine.waiting}</dd>
        </div>
      </dl>
    </section>
  );
}

/* ------------------------------------------------------------------ review a song */

/** Whole seconds until Send opens, counted down on screen. */
function useListenLeft({ turn, gotAt }: Held): number {
  const [now, setNow] = useState(() => Date.now());
  const left = listenLeft(turn.claimed_at, gotAt, now);
  const waiting = left > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [waiting]);
  return left;
}

const NO_REVIEW: ReviewText = { works: "", change: "", at: "" };

function ReviewForm({ held, busy, onSent, onSkip, onAgain }: { held: Held; busy: boolean; onSent: (mine: SwapMine | null) => void; onSkip: () => void; onAgain: () => void }) {
  const { turn } = held;
  const { song } = turn;
  const [r, setR, draft] = useDraft<ReviewText>(`swap:${turn.id}`, NO_REVIEW);
  const [errors, setErrors] = useState<ReturnType<typeof reviewErrors>>({});
  const [refused, setRefused] = useState<{ text: string; gone: boolean } | null>(null);
  // The same song handed out again: the form stays, with every word in it.
  useEffect(() => setRefused(null), [held.gotAt]);
  const left = useListenLeft(held);
  const set = (part: Partial<ReviewText>) => {
    setR((v) => ({ ...v, ...part }));
    setErrors((e) => (Object.keys(e).length ? {} : e));
  };
  const send = useMutation({
    mutationFn: () => {
      const at = parseAt(r.at);
      return sendSwapReview(turn.id, r.works, r.change, at === "bad" ? null : at);
    },
    onSuccess: (mine) => {
      draft.clear();
      onSent(mine);
    },
    onError: (err) => {
      const why = sendRefusal((err as { message?: string })?.message ?? "");
      if (why === "already") {
        // It went through and only the answer got lost.
        draft.clear();
        onSent(null);
        return;
      }
      setRefused(why === "gone" ? { text: "This song is no longer held for you. Your words are saved. Ask again, and if it still needs reviews you get it back.", gone: true } : { text: friendlyError(err), gone: false });
    },
  });
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (left > 0 || send.isPending) return;
    const next = reviewErrors(r);
    setErrors(next);
    setRefused(null);
    if (Object.keys(next).length) focusFirstInvalid(e.currentTarget);
    else send.mutate();
  };
  return (
    <article className="card space-y-5 p-5 sm:p-6" aria-labelledby="swap-song-h" data-testid="swap-turn">
      <div className="space-y-3">
        <h3 id="swap-song-h" className="font-display text-xl font-bold normal-case stretch-87 [overflow-wrap:anywhere]">
          {song.title}
        </h3>
        <MadeTags id={song.id} song={song} />
        <SongMedia song={song} />
        <Link to={`/songs/${song.id}`} className="link inline-flex !min-h-[44px] items-center text-sm font-semibold">
          Open the song page
        </Link>
      </div>
      {turn.ask && (
        <p className="whitespace-pre-line rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg [overflow-wrap:anywhere]">
          <span className="label mb-1 block">The artist asks</span>
          {turn.ask}
        </p>
      )}
      <form onSubmit={submit} noValidate className="space-y-5">
        <DraftNote draft={draft} />
        <TextArea label="What works" value={r.works} onChange={(e) => set({ works: e.target.value })} maxLength={SWAP_TEXT.max} showCount rows={3} hint={moreNeeded(r.works)} error={errors.works} />
        <TextArea label="What to change" value={r.change} onChange={(e) => set({ change: e.target.value })} maxLength={SWAP_TEXT.max} showCount rows={3} hint={moreNeeded(r.change)} error={errors.change} />
        <div className="max-w-[14rem]">
          <TextField label="At this moment" optional value={r.at} onChange={(e) => set({ at: e.target.value })} maxLength={5} placeholder="1:23" autoComplete="off" hint="Minutes and seconds in the song." error={errors.at} />
        </div>
        <p className="text-sm text-fg-muted">Be kind and be exact: talk about the song, not the person, and say what you would try. Only the artist reads it, with your name on it.</p>
        <FormError message={refused?.text} />
        <div className="flex flex-wrap items-center gap-2">
          {refused?.gone ? (
            <Button onClick={onAgain} loading={busy}>
              Ask again
            </Button>
          ) : (
            <Button type="submit" disabled={left > 0 || busy} loading={send.isPending}>
              {left > 0 ? (
                <>
                  <Headphones className="h-4 w-4" aria-hidden /> Listen first, {formatAt(left * 1000)}
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" aria-hidden /> Send review
                </>
              )}
            </Button>
          )}
          <Button variant="ghost" onClick={onSkip} disabled={send.isPending || busy}>
            <SkipForward className="h-4 w-4" aria-hidden /> Skip this song
          </Button>
        </div>
        <p role="status" className="sr-only">
          {left > 0 ? `Send opens after ${LISTEN_SECONDS} seconds of listening.` : "You can send your review now."}
        </p>
      </form>
    </article>
  );
}

function ReviewNext({ uid, mine, onMine }: { uid: string; mine: SwapMine; onMine: (m: SwapMine) => void }) {
  const qc = useQueryClient();
  // Kept with the other answers, so a look at the song's own page and back finds the same song still here.
  const held = useQuery<Held | null>({ queryKey: swapKeys.turn(uid), queryFn: () => null, enabled: false, staleTime: Infinity, gcTime: 30 * 60_000 }).data ?? null;
  const [skipped, setSkipped] = useState<string[]>([]);
  const [after, setAfter] = useState<"start" | "sent" | "none" | "rest">("start");
  const next = useMutation({
    mutationFn: (skip: string[]) => nextSwap(skip),
    onSuccess: (r) => {
      const got = typeof r === "string" ? null : r;
      qc.setQueryData<Held | null>(swapKeys.turn(uid), got && { turn: got, gotAt: Date.now() });
      if (typeof r === "string") setAfter(r);
      goTo(REVIEW_H);
    },
  });
  const ask = (skip = skipped) => {
    setSkipped(skip);
    next.mutate(skip);
  };
  const sent = (m: SwapMine | null) => {
    qc.setQueryData<Held | null>(swapKeys.turn(uid), null);
    if (m) onMine(m);
    else void qc.invalidateQueries({ queryKey: swapKeys.mine(uid) });
    setAfter("sent");
    goTo(REVIEW_H);
  };
  const more = (label: string) => (
    <Button onClick={() => ask()} loading={next.isPending}>
      <Headphones className="h-4 w-4" aria-hidden /> {label}
    </Button>
  );
  const canAdd = mine.owed === 0 && mine.can_add.length > 0;

  return (
    <section aria-labelledby={REVIEW_H} className="space-y-4">
      <h2 id={REVIEW_H} tabIndex={-1} className={HEADING}>
        Review a song
      </h2>
      {held ? (
        <ReviewForm key={held.turn.id} held={held} busy={next.isPending} onSent={sent} onAgain={() => ask()} onSkip={() => ask([...skipped, held.turn.id])} />
      ) : after === "none" ? (
        skipped.length ? (
          <EmptyState
            icon={<Headphones className="h-5 w-5" aria-hidden />}
            title="You skipped the rest"
            body="Start again to hear the songs you skipped."
            action={
              <Button variant="secondary" onClick={() => ask([])} loading={next.isPending}>
                Start again
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<Headphones className="h-5 w-5" aria-hidden />}
            title="Nothing waiting right now"
            body={canAdd ? "Every song in line has its reviewers. Put in one of yours, or share this page so more songs come in." : "Every song in line has its reviewers. Share this page so more songs come in, or look again later."}
            action={
              <div className="flex flex-wrap justify-center gap-2 [&_button]:!min-h-[44px]">
                {canAdd && <Button onClick={() => goTo(YOURS_H)}>Put a song in line</Button>}
                <ShareButton path="/swap" label="Copy the link" />
                <Button variant="ghost" onClick={() => ask()} loading={next.isPending}>
                  Look again
                </Button>
              </div>
            }
          />
        )
      ) : after === "rest" ? (
        <EmptyState icon={<Check className="h-5 w-5" aria-hidden />} title="That's 12 reviews in a day" body="It's the most ONUS takes from one person, so every review gets real ears. Come back tomorrow for more." />
      ) : after === "sent" ? (
        <div className="card flex flex-col items-start gap-4 border-accent/50 p-5 sm:p-6" data-testid="swap-sent">
          <div role="status">
            <p className="text-lg font-[750] text-fg">Sent. That helped someone.</p>
            <p className="mt-1 text-sm text-fg-soft">{standingLine(mine.owed, mine.songs.length)}</p>
          </div>
          {more("Review another song")}
        </div>
      ) : (
        <div className="card flex flex-col items-start gap-4 p-5 sm:p-6">
          <p className="max-w-prose text-fg-soft">You get one song at a time. Listen, then say what works and what you would change. It's yours for 30 minutes.</p>
          {more("Get a song")}
        </div>
      )}
      {next.isError && <FormError message={friendlyError(next.error)} />}
    </section>
  );
}

/* ------------------------------------------------------------------ your songs */

function ReviewCard({ review, songId, onHelpful, onReport }: { review: SwapReview; songId: string; onHelpful: (on: boolean) => void; onReport: (reason: string) => Promise<void> }) {
  return (
    <li className="border-t border-ink-600 pt-4" data-testid="swap-review">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <Link to={`/u/${review.handle}`} className="inline-flex !min-h-[44px] min-w-0 items-center rounded-md hover:opacity-90">
          <PersonLine profile={{ handle: review.handle, display_name: review.display_name, avatar_url: review.avatar_url }} suffix={timeAgo(review.sent_at)} />
        </Link>
        {review.at_ms !== null && (
          <Link to={`/songs/${songId}`} className="link inline-flex !min-h-[44px] items-center font-mono text-xs font-semibold">
            At {formatAt(review.at_ms)}
          </Link>
        )}
      </div>
      <dl className="mt-1 space-y-3 text-sm">
        <div>
          <dt className="label">What works</dt>
          <dd className="mt-1 whitespace-pre-line leading-relaxed text-fg [overflow-wrap:anywhere]">{review.works}</dd>
        </div>
        <div>
          <dt className="label">What to change</dt>
          <dd className="mt-1 whitespace-pre-line leading-relaxed text-fg [overflow-wrap:anywhere]">{review.change}</dd>
        </div>
      </dl>
      <div className="-ml-2.5 mt-1 flex flex-wrap items-center">
        <button type="button" aria-pressed={review.helpful} onClick={() => onHelpful(!review.helpful)} className={cx("btn-quiet !min-h-[44px]", review.helpful && "text-accent-text")}>
          <ThumbsUp className={cx("h-4 w-4", review.helpful && "fill-current")} aria-hidden /> Helpful
          <span className="sr-only">, thanks {displayName(review)}</span>
        </button>
        <ReportButton className="!min-h-[44px]" onSend={onReport} />
      </div>
    </li>
  );
}

function EntryCard({ entry, uid, onMine }: { entry: SwapEntry; uid: string; onMine: (m: SwapMine) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [taking, setTaking] = useState(false);
  const { open, label } = swapState(entry);
  const done = !open && entry.reviews.length >= entry.wanted;
  const take = useMutation({
    mutationFn: () => closeSwap(entry.id),
    onSuccess: (m) => {
      setTaking(false);
      onMine(m);
      toast.success("Out of line. The reviews you have stay here.");
    },
  });
  const mark = (id: string, on: boolean) =>
    qc.setQueryData<SwapMine>(swapKeys.mine(uid), (old) => old && { ...old, songs: old.songs.map((s) => ({ ...s, reviews: s.reviews.map((r) => (r.id === id ? { ...r, helpful: on } : r)) })) });
  const helpful = async (id: string, on: boolean) => {
    mark(id, on);
    try {
      await markSwapHelpful(id, on);
    } catch (err) {
      mark(id, !on);
      toast.error(friendlyError(err));
    }
  };
  const report = async (id: string, reason: string) => {
    onMine(await reportSwapReview(id, reason));
    // The review leaves the page with its report box, so the thanks is said here.
    toast.success("Thanks for the report. That review is hidden, and your song can get another one.");
    goTo(YOURS_H);
  };
  return (
    <li className="card space-y-4 p-4 sm:p-5" data-testid="swap-entry">
      <div className="flex min-w-0 gap-3">
        <Link to={`/songs/${entry.song.id}`} tabIndex={-1} aria-hidden className="shrink-0">
          <SongCoverPlate song={entry.song} title={entry.song.title} className="h-14 w-14" />
        </Link>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-bold normal-case leading-snug stretch-87">
            <Link to={`/songs/${entry.song.id}`} className="line-clamp-2 hover:text-accent-text [overflow-wrap:anywhere]">
              {entry.song.title}
            </Link>
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge tone={done ? "success" : open ? "accent" : "neutral"}>{label}</Badge>
            <MadeTags id={entry.song.id} song={entry.song} />
          </div>
        </div>
      </div>
      {entry.ask && (
        <p className="text-sm text-fg-soft [overflow-wrap:anywhere]">
          <span className="font-semibold text-fg">You asked:</span> {entry.ask}
        </p>
      )}
      {entry.reviews.length ? (
        <ul className="space-y-4" aria-label={`Reviews of ${entry.song.title}`}>
          {entry.reviews.map((r) => (
            <ReviewCard key={r.id} review={r} songId={entry.song.id} onHelpful={(on) => void helpful(r.id, on)} onReport={(reason) => report(r.id, reason)} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-fg-muted">{open ? "No reviews yet. You get a notification for each one." : "No reviews came in."}</p>
      )}
      {open && (
        <Button variant="ghost" size="sm" className="-ml-3 !min-h-[44px]" onClick={() => setTaking(true)}>
          Take out of line
        </Button>
      )}
      <ConfirmDialog
        open={taking}
        onClose={() => setTaking(false)}
        onConfirm={() => take.mutate()}
        title={`Take "${entry.song.title}" out of line?`}
        description="No new reviews come in, and the ones you have stay here. It still counts as a song sent, so the reviews you owe for your next one stay the same."
        confirmLabel="Take it out"
        danger
        loading={take.isPending}
        error={take.isError ? friendlyError(take.error) : null}
      />
    </li>
  );
}

function PutInLine({ mine, uid, asked, onMine }: { mine: SwapMine; uid: string; asked: string | null; onMine: (m: SwapMine) => void }) {
  const id = useId();
  const qc = useQueryClient();
  const toast = useToast();
  const [chosen, setChosen] = useState<string | null>(null);
  const [question, setQuestion, draft] = useDraft("swap-ask", "");
  const picked = mine.can_add.find((s) => s.id === (chosen ?? asked)) ?? null;
  const already = chosen === null && asked ? mine.songs.find((s) => s.song.id === asked && !s.closed_at) : undefined;
  const add = useMutation({
    mutationFn: (song: string) => addToSwap(song, question),
    onSuccess: (m) => {
      draft.clear();
      setChosen("");
      onMine(m);
      toast.success("In line. You get a notification for each review.");
    },
    // Another tab or phone may have changed what is owed: show where things really stand.
    onError: () => void qc.invalidateQueries({ queryKey: swapKeys.mine(uid) }),
  });
  if (!mine.can_add.length)
    return mine.songs.some((s) => !s.closed_at) ? (
      <p className="text-sm text-fg-muted">Every song you have is in line.</p>
    ) : (
      <div className="card flex flex-col items-start gap-4 p-5">
        <p className="text-sm text-fg-soft">You have no songs on ONUS yet. Add one, then put it in line here.</p>
        <ButtonLink to="/songs/new">Add a song</ButtonLink>
      </div>
    );
  return (
    <div className="card space-y-4 p-5">
      {already && (
        <p role="status" className="text-sm font-semibold text-accent-text [overflow-wrap:anywhere]">
          "{already.song.title}" is already in line.
        </p>
      )}
      <div>
        <label htmlFor={id} className="field-label">
          Your song
        </label>
        <select id={id} className="input h-11 py-0" value={picked?.id ?? ""} onChange={(e) => setChosen(e.target.value)}>
          <option value="">Pick a song</option>
          {mine.can_add.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
        {picked && <MadeTags id={picked.id} className="mt-2" />}
      </div>
      <TextArea label="One question for your reviewers" optional value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={SWAP_ASK_MAX} showCount rows={2} placeholder="Does the second chorus come too late?" />
      <FormError message={add.isError ? friendlyError(add.error) : null} />
      {mine.owed > 0 ? (
        <Button variant="secondary" className="w-full" onClick={() => goTo(REVIEW_H)}>
          Give {reviewsWord(mine.owed)} first
        </Button>
      ) : (
        <Button className="w-full" disabled={!picked} loading={add.isPending} onClick={() => picked && add.mutate(picked.id)}>
          <ArrowLeftRight className="h-4 w-4" aria-hidden /> Put it in line
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ the page */

function SignedOut({ next }: { next: string }) {
  const steps = [
    ["Put in a song", "Your first one goes in on trust. Add a question if there is something you want to know."],
    ["Get three reviews", "Three artists listen and write what works and what they would change. Only you read them."],
    ["Give three back", "Review three songs, then your next one can go in line."],
  ] as const;
  return (
    <section className="card p-5 sm:p-6" aria-label="How it works">
      <ol className="grid gap-6 sm:grid-cols-3">
        {steps.map(([title, body], i) => (
          <li key={title}>
            <span className="flex h-10 w-10 items-center justify-center rounded-cut-sm bg-accent font-display text-lg font-extrabold text-accent-fg stretch-75" aria-hidden>
              {i + 1}
            </span>
            <h2 className="mt-3 text-lg font-[750]">{title}</h2>
            <p className="mt-1 text-sm text-fg-soft">{body}</p>
          </li>
        ))}
      </ol>
      <ButtonLink to={`/auth?next=${encodeURIComponent(next)}`} className="mt-6">
        Sign in to start
      </ButtonLink>
    </section>
  );
}

function Desk({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const asked = params.get("song");
  const q = useQuery({ queryKey: swapKeys.mine(uid), queryFn: fetchSwapMine });
  const onMine = (m: SwapMine) => qc.setQueryData(swapKeys.mine(uid), m);
  // A link to your songs (a notification, or "Get three reviews" on a song) lands there once they are drawn.
  const ready = Boolean(q.data);
  const landed = useRef(false);
  useEffect(() => {
    if (!ready || landed.current || (!asked && hash !== `#${YOURS_H}`)) return;
    landed.current = true;
    const t = window.setTimeout(() => document.getElementById(YOURS_H)?.scrollIntoView({ block: "start" }), 60);
    return () => window.clearTimeout(t);
  }, [ready, asked, hash]);

  if (q.isLoading) return <SkeletonCards count={2} className="lg:grid-cols-2" />;
  if (q.isError || !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  const mine = q.data;
  return (
    <div className="space-y-8">
      <Standing mine={mine} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]">
        <div className="min-w-0">
          <ReviewNext uid={uid} mine={mine} onMine={onMine} />
        </div>
        <aside className="min-w-0">
          <section aria-labelledby={YOURS_H} className="space-y-4">
            <h2 id={YOURS_H} tabIndex={-1} className={HEADING}>
              Your songs in line
            </h2>
            <PutInLine mine={mine} uid={uid} asked={asked} onMine={onMine} />
            {mine.songs.length > 0 && (
              <ul className="space-y-4">
                {mine.songs.map((s) => (
                  <EntryCard key={s.id} entry={s} uid={uid} onMine={onMine} />
                ))}
              </ul>
            )}
            <p className="flex items-start gap-2 text-sm text-fg-muted">
              <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Reviews are private. Only you and the person who wrote it see one, and a moderator if you report it.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

export default function SwapPage() {
  const { user, loading } = useAuth();
  const { search } = useLocation();
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Review swap"
        title="Get three honest reviews"
        description="Put a song in line and three artists tell you what works and what they would change. Then you do the same for three others."
      />
      <div className="mt-10">{user ? <Desk uid={user.id} /> : loading ? <SkeletonCards count={2} className="lg:grid-cols-2" /> : <SignedOut next={`/swap${search}`} />}</div>
    </div>
  );
}
