/**
 * /guess: ONUS Guess, a blind listening game (a musical Turing test).
 * Hear a clip of 30 seconds or less that the artist picked, then guess its AI label (AI, AI+Human, Human+AI
 * or Human, the site's four labels by name only) and how sure you are. Nothing about the song (title, artist, cover, tags) shows until the
 * guess is in; the answer comes from the server (migration 20261222140000_onus_guess_game.sql).
 * Five clips a day for everyone, the same five all day; after that, more clips one at a time.
 * Without an account there is one open round a day, kept in the browser (migration 20261230210000_onus_first_visit.sql).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check, Copy, Pause, Play, Share2, Trophy } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, cx } from "../components/ui";
import { useTitle } from "../hooks/useDocumentTitle";
import { friendlyError } from "../lib/errors";
import { daysKeys, useMyDays } from "../lib/features/days";
import { aiLevelInfo, toolInfo } from "../lib/tools";
import { usePlaySource } from "../lib/usePlayLock";
import {
  clipUrl,
  fetchDaily,
  fetchLeaders,
  fetchMe,
  fetchNext,
  fetchOpenRound,
  guessKeys,
  sendGuess,
  sendOpenGuess,
  type GuessDaily,
  type GuessItem,
} from "../lib/features/guessGame";
import {
  CONFIDENCE,
  GUESS_CHOICES,
  CHOICES_TEXT,
  calibrationLine,
  choiceLabel,
  clock,
  foolRateLine,
  outcomeOf,
  percent,
  shareSquares,
  shareText,
  type Confidence,
  type GuessClass,
} from "../lib/features/guessLogic";

/* ------------------------------------------------------------------ the clip player */

function ClipPlayer({ item }: { item: GuessItem }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [error, setError] = useState(false);
  const lenS = item.clip_ms / 1000;
  const { claim, release } = usePlaySource("guess", () => audio.current?.pause());

  useEffect(() => {
    setPlaying(false);
    setAt(0);
    setError(false);
  }, [item.id]);

  const toggle = async () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    if (a.currentTime >= lenS - 0.05) a.currentTime = 0;
    claim();
    try {
      await a.play();
    } catch {
      setError(true);
    }
  };

  const pct = Math.min(100, (at / lenS) * 100);
  return (
    <div className="flex items-center gap-5">
      <audio
        ref={audio}
        src={clipUrl(item.id)}
        preload="auto"
        data-onus-radio="" /* it claims the play lock itself, so the site-wide lock leaves it alone */
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          release();
        }}
        onEnded={() => setPlaying(false)}
        onError={() => setError(true)}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          setAt(t);
          // the clip is cut on the server; this stops it right at the line too
          if (t >= lenS) e.currentTarget.pause();
        }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause the clip" : "Play the clip"}
        className="relative grid h-24 w-24 shrink-0 place-items-center rounded-full bg-accent text-accent-fg transition hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-4 focus-visible:ring-offset-ink-950 sm:h-28 sm:w-28"
      >
        <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 100 100" aria-hidden>
          <circle cx="50" cy="50" r="47" fill="none" stroke="rgb(14 13 11 / .25)" strokeWidth="4" />
          <circle
            cx="50"
            cy="50"
            r="47"
            fill="none"
            stroke="#0E0D0B"
            strokeWidth="4"
            strokeDasharray={`${(pct / 100) * 295.3} 295.3`}
            strokeLinecap="round"
          />
        </svg>
        {playing ? <Pause className="h-9 w-9" aria-hidden /> : <Play className="ml-1 h-9 w-9" aria-hidden />}
      </button>
      <div className="min-w-0">
        <p className="font-mono text-sm text-fg-soft" aria-live="off">
          {clock(at * 1000)} / {clock(item.clip_ms)}
        </p>
        <div className="mt-2 flex h-6 items-end gap-[3px]" aria-hidden>
          {Array.from({ length: 24 }, (_, i) => (
            <span
              key={i}
              className={cx("w-1.5 origin-bottom rounded-sm", i / 24 < pct / 100 ? "bg-accent" : "bg-ink-600", playing && "motion-safe:animate-[eq_0.6s_ease-in-out_infinite_alternate]")}
              style={{ height: `${30 + ((i * 37) % 70)}%`, animationDelay: `${(i % 6) * 90}ms` }}
            />
          ))}
        </div>
        <p className="mt-2 text-sm text-fg-muted">
          {error ? "This clip would not load. Skip it with a guess, or try again in a minute." : "Play it as often as you like. The artist picked this part."}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ one round */

function GuessCard({ item, label, onDone, check = sendGuess }: { item: GuessItem; label: string; onDone: (answered: GuessItem) => void; check?: typeof sendGuess }) {
  const toast = useToast();
  const [guess, setGuess] = useState<GuessClass | null>(null);
  const [conf, setConf] = useState<Confidence>(2);
  useEffect(() => {
    setGuess(null);
    setConf(2);
  }, [item.id]);
  const send = useMutation({
    mutationFn: () => check(item.id, guess!, conf),
    onSuccess: (answered) => onDone(answered),
    onError: (err) => toast.error(friendlyError(err, "ONUS could not check your guess just now. Try again.")),
  });

  return (
    <section className="card space-y-7 p-5 sm:p-8" aria-labelledby="clip-h">
      <div className="flex items-center justify-between gap-3">
        <h2 id="clip-h" className="label">
          {label}
        </h2>
        <span className="font-mono text-xs text-fg-subtle">Title, artist and tags stay hidden</span>
      </div>
      <ClipPlayer item={item} />

      <fieldset>
        <legend className="mb-1 text-lg font-[750]">How was it made?</legend>
        <p className="mb-3 text-sm text-fg-muted">The answer is how the artist labels their own song.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {GUESS_CHOICES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={guess === c.id}
              onClick={() => setGuess(c.id)}
              className={cx(
                "flex min-h-[72px] flex-col items-start justify-center rounded-card border-[1.5px] p-4 text-left transition",
                guess === c.id ? "border-accent bg-accent-soft" : "border-line hover:border-fg",
              )}
            >
              <span className="flex items-center gap-2 font-display text-xl font-[800] uppercase stretch-87">
                {guess === c.id ? <Check className="h-5 w-5 text-accent-text" aria-hidden /> : null}
                {c.label}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-3 text-sm font-semibold text-fg-soft">How sure are you?</legend>
        <div className="flex flex-wrap gap-2" role="radiogroup">
          {CONFIDENCE.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={conf === c.id}
              onClick={() => setConf(c.id)}
              className={cx(
                "inline-flex min-h-[40px] items-center gap-1.5 rounded border-[1.5px] px-3.5 text-sm font-semibold transition",
                conf === c.id ? "border-flare bg-flare-soft text-fg" : "border-line text-fg-soft hover:border-fg",
              )}
            >
              {conf === c.id ? <Check className="h-4 w-4" aria-hidden /> : null}
              {c.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-fg-muted">Being sure earns more when you're right and costs points when you're wrong.</p>
      </fieldset>

      <Button size="lg" disabled={!guess} loading={send.isPending} onClick={() => send.mutate()} className="w-full sm:w-auto">
        Lock in my guess
      </Button>
    </section>
  );
}

/* ------------------------------------------------------------------ the reveal */

const VERDICT: Record<"right" | "close" | "wrong", { word: string; tone: string; line: string }> = {
  right: { word: "Called it", tone: "text-accent-text", line: "You heard it the way the artist did." },
  close: { word: "So close", tone: "text-warn", line: "One step away from the artist's label." },
  wrong: { word: "Fooled", tone: "text-flare-text", line: "This one got past you." },
};

function Reveal({ item, onNext, nextLabel }: { item: GuessItem; onNext: () => void; nextLabel: string }) {
  if (!item.guess || !item.truth) return null;
  const o = outcomeOf(item.guess, item.truth);
  const v = VERDICT[o];
  const song = item.song;
  const level = aiLevelInfo(song?.ai_level);
  const fool = foolRateLine(item.song_guesses != null ? { guesses: item.song_guesses, fooled: item.song_fooled ?? 0 } : null);
  return (
    <section className="card motion-safe:animate-pop-in space-y-5 p-5 sm:p-8" aria-live="polite" aria-labelledby="reveal-h">
      <p className="label">The answer</p>
      <h2 id="reveal-h" className={cx("font-display text-display-l font-[900] uppercase stretch-87 motion-safe:animate-[misregister_0.7s_ease-out]", v.tone)}>
        {v.word}
      </h2>
      <p className="text-lg text-fg-soft">
        {v.line} You said <strong className="text-fg">{choiceLabel(item.guess)}</strong>, and the artist calls it <strong className="text-fg">{choiceLabel(item.truth)}</strong>.{" "}
        <span className={cx("font-mono", (item.points ?? 0) < 0 ? "text-danger" : "text-accent-text")}>
          {(item.points ?? 0) > 0 ? "+" : ""}
          {item.points ?? 0} points
        </span>
      </p>
      {song ? (
        <div className="rounded-card border border-line/60 bg-ink-900 p-4">
          <Link to={`/songs/${song.id}`} className="link text-lg font-[750]">
            {song.title}
          </Link>
          <p className="mt-0.5 text-sm text-fg-muted">
            by{" "}
            <Link to={`/u/${song.handle}`} className="link">
              {song.display_name || `@${song.handle}`}
            </Link>
          </p>
          <p className="mt-2 text-sm text-fg-soft">
            {level ? `The artist's label: ${level.label}.` : null}
            {song.made_with && !(song.made_with === "other" && song.ai_level === "no_ai")
              ? ` Made with ${toolInfo(song.made_with).label}${song.model_version ? ` ${song.model_version}` : ""}.`
              : null}
          </p>
          {song.credits ? <p className="mt-1 text-sm text-fg-soft">In the artist's words: {song.credits}</p> : null}
          {fool ? <p className="mt-2 font-mono text-xs text-fg-soft">{fool}</p> : null}
        </div>
      ) : null}
      <Button size="lg" onClick={onNext}>
        {nextLabel}
      </Button>
    </section>
  );
}

/* ------------------------------------------------------------------ results, days played and share */

function Summary({ daily, uid }: { daily: GuessDaily; uid: string }) {
  const toast = useToast();
  const me = useQuery({ queryKey: guessKeys.me(uid), queryFn: fetchMe, staleTime: 30_000 });
  const items = daily.items;
  const right = items.filter((i) => i.guess && i.guess === i.truth).length;
  const points = items.reduce((n, i) => n + (i.points ?? 0), 0);
  const days = useMyDays(uid).data?.guess_days;
  const text = shareText({ day: daily.day, items, days: days ?? 0, origin: typeof window === "undefined" ? "https://onus.social" : window.location.origin });
  const cal = me.data ? calibrationLine(me.data.by_confidence) : null;

  const share = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast.success("Your result is copied. Paste it anywhere.");
    } catch {
      /* closed the share sheet */
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Your result is copied. Paste it anywhere.");
    } catch {
      toast.error("Your browser would not copy just now.");
    }
  };

  return (
    <section className="card space-y-5 p-5 sm:p-8" aria-labelledby="sum-h">
      <p className="label">Today's five</p>
      <h2 id="sum-h" className="font-display text-display-l font-[900] uppercase stretch-87">
        {right}/{items.length}
      </h2>
      <p className="text-3xl tracking-[0.2em]" aria-label={`${right} right out of ${items.length}`}>
        {shareSquares(items)}
      </p>
      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="rounded-card border border-line/60 p-3">
          <dt className="label">Points</dt>
          <dd className="mt-1 font-mono text-2xl">{points}</dd>
        </div>
        <div className="rounded-card border border-line/60 p-3">
          <dt className="label">Days played</dt>
          <dd className="mt-1 inline-flex items-center gap-1 font-mono text-2xl">
            <CalendarCheck className="h-5 w-5 text-flare-text" aria-hidden />
            {days ?? "..."}
          </dd>
        </div>
        <div className="rounded-card border border-line/60 p-3">
          <dt className="label">All time</dt>
          <dd className="mt-1 font-mono text-2xl">{me.data ? `${percent(me.data.right, me.data.played)}%` : "..."}</dd>
        </div>
      </dl>
      {cal ? <p className="text-sm text-fg-soft">{cal}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button onClick={share}>
          <Share2 className="h-4 w-4" aria-hidden /> Share my result
        </Button>
        <Button variant="secondary" onClick={copy}>
          <Copy className="h-4 w-4" aria-hidden /> Copy
        </Button>
      </div>
      <p className="text-xs text-fg-muted">The share shows your score and squares only, never the songs. New clips arrive at midnight, Central time.</p>
    </section>
  );
}

function Leaders() {
  const q = useQuery({ queryKey: guessKeys.leaders, queryFn: fetchLeaders, staleTime: 60_000, retry: false });
  const list = q.data ?? [];
  if (q.isError || list.length === 0) return null;
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="lead-h">
      <h2 id="lead-h" className="mb-3 inline-flex items-center gap-2 text-lg font-[750]">
        <Trophy className="h-5 w-5 text-accent-text" aria-hidden /> Top ears this week
      </h2>
      <ol className="space-y-1.5">
        {list.map((p, i) => (
          <li key={p.handle} className="flex items-center justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">
              <span className="mr-2 font-mono text-fg-subtle">{i + 1}</span>
              <Link to={`/u/${p.handle}`} className="link">
                {p.display_name || `@${p.handle}`}
              </Link>
            </span>
            <span className="shrink-0 font-mono text-fg-soft">{p.points}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ more after the daily five */

function Endless({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const [on, setOn] = useState(false);
  const [answered, setAnswered] = useState<GuessItem | null>(null);
  const next = useQuery({ queryKey: ["guess", "next", uid], queryFn: fetchNext, enabled: on, staleTime: Infinity, retry: false });
  if (!on) {
    return (
      <section className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <p className="text-fg-soft">Want more? Keep going with clips you haven't heard yet.</p>
        <Button variant="secondary" onClick={() => setOn(true)}>
          Keep playing
        </Button>
      </section>
    );
  }
  if (next.isLoading) return <SkeletonCards count={1} />;
  if (next.isError) return <ErrorState error={next.error} onRetry={() => next.refetch()} />;
  const item = next.data?.item ?? null;
  const goNext = async () => {
    setAnswered(null);
    await qc.invalidateQueries({ queryKey: ["guess", "next", uid] });
    await qc.invalidateQueries({ queryKey: guessKeys.me(uid) });
  };
  if (answered) return <Reveal item={answered} onNext={goNext} nextLabel="Next clip" />;
  if (!item) {
    return (
      <EmptyState
        title={next.data?.reason === "limit" ? "That's 50 extra clips today" : "You've heard every clip for now"}
        body={next.data?.reason === "limit" ? "Come back tomorrow for a new five." : "New clips arrive as artists add songs. Come back tomorrow for a new five."}
      />
    );
  }
  return <GuessCard item={item} label="Extra clip" onDone={setAnswered} />;
}

/* ------------------------------------------------------------------ page */

function HowItWorks() {
  return (
    <ul className="grid gap-3 text-sm text-fg-soft">
      <li className="card p-4">
        <span className="stamp mb-2">1</span>
        <p>Hear a clip of 30 seconds or less. The artist picked it.</p>
      </li>
      <li className="card p-4">
        <span className="stamp mb-2">2</span>
        <p>Guess {CHOICES_TEXT}, and say how sure you are. The artist's own label is the answer.</p>
      </li>
      <li className="card p-4">
        <span className="stamp mb-2">3</span>
        <p>See the answer and the song. Five a day, the same five all day.</p>
      </li>
    </ul>
  );
}

function Progress({ items, current }: { items: GuessItem[]; current: string | undefined }) {
  const done = items.filter((i) => i.guess).length;
  return (
    <ol className="flex gap-2" aria-label={`Clip ${Math.min(done + 1, items.length)} of ${items.length}`}>
      {items.map((i) => {
        const o = i.guess && i.truth ? outcomeOf(i.guess, i.truth) : null;
        return (
          <li
            key={i.id}
            className={cx(
              "h-2.5 flex-1 rounded-sm",
              o === "right" ? "bg-accent" : o === "close" ? "bg-warn" : o === "wrong" ? "bg-flare" : i.id === current ? "bg-fg-soft" : "bg-ink-600",
            )}
          />
        );
      })}
    </ol>
  );
}

/* ------------------------------------------------------------------ a round without an account */

const OPEN_KEY = "onus:guess-open";

/** Today's answers from this browser, or none (another day, private window, or never played). */
function keptAnswers(day: string): GuessItem[] {
  try {
    const kept = JSON.parse(window.localStorage.getItem(OPEN_KEY) ?? "null") as { day?: string; items?: GuessItem[] } | null;
    return kept?.day === day && Array.isArray(kept.items) ? kept.items : [];
  } catch {
    return [];
  }
}

function OpenRound() {
  const q = useQuery({ queryKey: guessKeys.open, queryFn: fetchOpenRound, staleTime: 300_000 });
  const [answers, setAnswers] = useState<GuessItem[] | null>(null);
  const [reveal, setReveal] = useState<GuessItem | null>(null);
  const toast = useToast();
  const day = q.data?.day;
  useEffect(() => {
    if (day) setAnswers(keptAnswers(day));
  }, [day]);

  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data || !answers) return <SkeletonCards count={1} />;
  const join = (
    <ButtonLink to="/auth?mode=signup&next=%2Fguess" size="lg">
      Join free and keep playing
    </ButtonLink>
  );
  const items = q.data.items.map((i) => answers.find((a) => a.id === i.id) ?? i);
  if (items.length === 0) {
    return <EmptyState title="The game needs a few more songs" body="Songs join ONUS Guess when the artist adds a song file and an AI label." action={<ButtonLink to="/explore">Explore songs</ButtonLink>} />;
  }
  const current = items.find((i) => !i.guess);
  const answered = (a: GuessItem) => {
    const next = [...answers.filter((x) => x.id !== a.id), a];
    setAnswers(next);
    setReveal(a);
    try {
      window.localStorage.setItem(OPEN_KEY, JSON.stringify({ day: q.data.day, items: next }));
    } catch {
      /* Private window: the round still plays, it just starts over after a reload. */
    }
  };

  let body;
  if (reveal) body = <Reveal item={reveal} onNext={() => setReveal(null)} nextLabel={current ? "Next clip" : "See my score"} />;
  else if (current) body = <GuessCard item={current} label={`Clip ${items.indexOf(current) + 1} of ${items.length}`} onDone={answered} check={sendOpenGuess} />;
  else {
    const right = items.filter((i) => i.guess === i.truth).length;
    const text = shareText({ day: q.data.day, items, days: 0, origin: window.location.origin });
    const share = async () => {
      try {
        if (navigator.share) {
          await navigator.share({ text });
          return;
        }
        await navigator.clipboard.writeText(text);
        toast.success("Your result is copied. Paste it anywhere.");
      } catch {
        /* closed the share sheet */
      }
    };
    body = (
      <section className="card space-y-5 p-5 sm:p-8" aria-labelledby="open-h">
        <p className="label">Your score</p>
        <h2 id="open-h" className="font-display text-display-l font-[900] uppercase stretch-87">
          {right}/{items.length}
        </h2>
        <p className="text-3xl tracking-[0.2em]" aria-label={`${right} right out of ${items.length}`}>
          {shareSquares(items)}
        </p>
        <p className="text-fg-soft">A free account gets you five more clips today and a place on the weekly list. You can add your own songs too, with just a link.</p>
        <div className="flex flex-wrap gap-3">
          {join}
          <Button size="lg" variant="secondary" onClick={() => void share()}>
            <Share2 className="h-4 w-4" aria-hidden /> Share my score
          </Button>
        </div>
      </section>
    );
  }
  return (
    <div className="space-y-6">
      <Progress items={items} current={current?.id} />
      {body}
      <p className="text-sm text-fg-muted">
        No account needed for this round. Have one?{" "}
        <Link to="/auth?next=%2Fguess" className="link">
          Sign in
        </Link>
      </p>
    </div>
  );
}

function Daily({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: guessKeys.daily(uid), queryFn: fetchDaily, staleTime: 60_000 });
  const [answered, setAnswered] = useState<GuessItem | null>(null);
  const daily = q.data;
  const firstOpen = useMemo(() => daily?.items.find((i) => !i.guess) ?? null, [daily]);

  if (q.isLoading) return <SkeletonCards count={1} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!daily) return null;
  if (daily.items.length === 0) {
    return (
      <EmptyState
        title="The game needs a few more songs"
        body="Songs join ONUS Guess when the artist adds a song file and an AI label (Human counts too). Artists: open one of your songs to pick its clip."
        action={<ButtonLink to="/explore">Explore songs</ButtonLink>}
      />
    );
  }
  const done = daily.items.filter((i) => i.guess).length;
  const total = daily.items.length;

  const afterReveal = async () => {
    setAnswered(null);
    await qc.invalidateQueries({ queryKey: guessKeys.daily(uid) });
    await Promise.all([qc.invalidateQueries({ queryKey: guessKeys.me(uid) }), qc.invalidateQueries({ queryKey: daysKeys.mine(uid) })]);
  };

  return (
    <div className="space-y-6">
      <Progress items={daily.items} current={firstOpen?.id} />
      {answered ? (
        <Reveal item={answered} onNext={afterReveal} nextLabel={done >= total ? "See today's result" : "Next clip"} />
      ) : firstOpen ? (
        <GuessCard item={firstOpen} label={`Clip ${firstOpen.slot} of ${total}`} onDone={setAnswered} />
      ) : (
        <>
          <Summary daily={daily} uid={uid} />
          <Endless uid={uid} />
        </>
      )}
    </div>
  );
}

export default function Guess() {
  useTitle("ONUS Guess");
  const { user, loading } = useAuth();
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Play · ONUS Guess"
        title={`${CHOICES_TEXT}?`}
        description="A blind listening test, like the Turing test for music. Hear a short clip and call how it was made."
      />
      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {loading ? (
            <SkeletonCards count={1} />
          ) : user ? (
            <Daily uid={user.id} />
          ) : (
            <OpenRound />
          )}
        </div>
        <aside className="min-w-0 space-y-4">
          <HowItWorks />
          <Leaders />
          <section className="card p-5 text-sm text-fg-muted">
            <p>
              The answer is each artist's own label. Only the artist decides what counts, since songs are made in so many ways. Songs labeled Human are welcome in the game
              too.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
