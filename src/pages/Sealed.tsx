/** The recipient's page for a sealed song. Works signed out; only the private link opens it. */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useParams } from "react-router-dom";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Gift, Lock, Music2, Quote, Send } from "lucide-react";
import { openSeal, reactToSeal, sealKeys } from "../lib/features/seals";
import type { SealStage, SealView } from "../lib/types";
import { friendlyError } from "../lib/errors";
import { useDisplayPrefs } from "../lib/displayPrefs";
import { useTitle } from "../hooks/useDocumentTitle";
import { FormError, TextField } from "../components/Field";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { Button, Chip } from "../components/ui";
import { Seal } from "../components/Seal";
import { cyrb53 } from "../lib/hash";
import { SEAL_EMOJI, SEAL_LIMITS, longDate } from "../components/Seals";

/** Asks search engines to skip this page while it is open (the link is private). */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

/** True when the person asked for less motion, in ONUS or on their device. */
function useReduceMotion(): boolean {
  const [prefs] = useDisplayPrefs();
  const [system, setSystem] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setSystem(mq.matches);
    const on = () => setSystem(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return prefs.reduceMotion || system;
}

function creatorName(v: SealView): string {
  return v.creator_display_name?.trim() || `@${v.creator_handle}`;
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-xl">{children}</div>
    </div>
  );
}

/* ---------- before the unlock date ---------- */

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

function Countdown({ unlockAt, onDone }: { unlockAt: string; onDone: () => void }) {
  const reduce = useReduceMotion();
  const [now, setNow] = useState(() => Date.now());
  const target = new Date(unlockAt).getTime();
  useEffect(() => {
    // With less motion the numbers change once a minute instead of every second.
    const t = window.setInterval(() => setNow(Date.now()), reduce ? 60000 : 1000);
    return () => window.clearInterval(t);
  }, [reduce]);
  const left = target - now;
  if (left <= 0)
    return (
      <div className="mt-8">
        <p className="text-fg-soft">The day is here.</p>
        <Button size="lg" className="mt-4" onClick={onDone}>
          <Gift className="h-4 w-4" aria-hidden /> Open it now
        </Button>
      </div>
    );
  const p = parts(left);
  const cells: Array<[number, string]> = [
    [p.days, p.days === 1 ? "day" : "days"],
    [p.hours, p.hours === 1 ? "hour" : "hours"],
    [p.minutes, p.minutes === 1 ? "minute" : "minutes"],
  ];
  if (!reduce) cells.push([p.seconds, p.seconds === 1 ? "second" : "seconds"]);
  return (
    <div className="mt-8">
      <p className="text-sm text-fg-muted">Time left</p>
      {/* Not a live region: a ticking clock read aloud every second would be noise. */}
      <dl className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {cells.map(([n, label]) => (
          <div key={label} className="rounded-card border border-ink-600 bg-ink-900 px-3 py-3 text-center">
            <dt className="sr-only">{label}</dt>
            <dd>
              <span className="block font-display text-2xl font-semibold tabular-nums text-fg">{n}</span>
              <span className="block text-xs text-fg-subtle" aria-hidden>
                {label}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LockedPage({ view, onDone }: { view: SealView; onDone: () => void }) {
  return (
    <Shell>
      <div className="card p-6 text-center sm:p-10">
        <Seal label="Sealed" className="w-28 sm:w-32" />
        <span className="mx-auto hidden h-12 w-12 items-center justify-center rounded-full bg-flare-soft text-flare-text simple:flex">
          <Lock className="h-5 w-5" aria-hidden />
        </span>
        <p className="mt-5 text-sm text-fg-muted">
          A song for {view.recipient_name}, from {creatorName(view)}
        </p>
        <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">This song opens on {view.unlock_at ? longDate(view.unlock_at) : "a later day"}</h1>
        <p className="mt-3 text-fg-soft">It is sealed until then. Keep this link and come back on that day. Nothing about the song shows before it opens.</p>
        {view.unlock_at && <Countdown unlockAt={view.unlock_at} onDone={onDone} />}
      </div>
    </Shell>
  );
}

/* ---------- the reaction ---------- */

function ReactionForm({ token, view, onSent }: { token: string; view: SealView; onSent: () => void }) {
  const [emoji, setEmoji] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [fromName, setFromName] = useState("");
  const [allow, setAllow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const groupRef = useRef<HTMLDivElement>(null);
  const name = creatorName(view);
  const existing = sent ?? view.reaction;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!emoji) {
      setError("Pick one of the faces first.");
      groupRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    setServerError(null);
    const text = note.trim() ? `${emoji} ${note.trim()}` : emoji;
    try {
      await reactToSeal(token, text, { fromName, showOnProfile: allow });
      setSent(text);
      setChanging(false);
      onSent();
    } catch (err) {
      setServerError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (existing && !changing)
    return (
      <section aria-labelledby="react-h" className="card p-6">
        <h2 id="react-h" className="text-lg font-[750]">
          Your reaction was sent
        </h2>
        <p className="mt-3 break-words text-2xl">{existing}</p>
        <p className="mt-2 text-sm text-fg-muted">{name} can see it. You can change it any time from this page.</p>
        <Button variant="secondary" size="sm" className="mt-4" onClick={() => setChanging(true)}>
          Change my reaction
        </Button>
      </section>
    );

  return (
    <form onSubmit={submit} noValidate aria-labelledby="react-h" className="card space-y-5 p-6">
      <div>
        <h2 id="react-h" className="text-lg font-[750]">
          Tell {name} how it landed
        </h2>
        <p className="mt-1 text-sm text-fg-muted">One tap is enough. The note and your name are up to you.</p>
      </div>
      <div>
        <p id="react-faces" className="text-sm font-medium text-fg">
          Pick one
        </p>
        <div ref={groupRef} role="group" aria-labelledby="react-faces" aria-describedby={error ? "react-faces-err" : undefined} className="mt-2 flex flex-wrap gap-2">
          {SEAL_EMOJI.map((e) => (
            <Chip key={e.name} selected={emoji === e.emoji} onClick={() => setEmoji(emoji === e.emoji ? null : e.emoji)} className="h-11 px-4 text-lg">
              <span aria-hidden>{e.emoji}</span>
              <span className="sr-only">{e.name}</span>
            </Chip>
          ))}
        </div>
        {emoji && <p className="mt-2 text-sm text-fg-muted">Picked: {SEAL_EMOJI.find((x) => x.emoji === emoji)?.name}</p>}
        {error && (
          <p id="react-faces-err" role="alert" className="field-error flex items-start gap-1.5">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>{error}</span>
          </p>
        )}
      </div>
      <TextField label="A short note" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={SEAL_LIMITS.note} showCount placeholder="I played it three times" />
      <TextField label="Your name" optional value={fromName} onChange={(e) => setFromName(e.target.value)} maxLength={SEAL_LIMITS.fromName} hint={`So ${name} knows who it is from.`} />
      <label className="flex min-h-[28px] cursor-pointer items-start gap-3 text-sm text-fg-soft">
        <input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]" />
        <span>
          The creator may show this on their profile
          <span className="block text-xs text-fg-subtle">Leave it unticked to keep it just between you two. They can hide it later, but never show it without your say.</span>
        </span>
      </label>
      <FormError message={serverError} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          <Send className="h-4 w-4" aria-hidden /> Send reaction
        </Button>
        {changing && (
          <Button variant="ghost" onClick={() => setChanging(false)}>
            Keep my first reaction
          </Button>
        )}
      </div>
    </form>
  );
}

/* ---------- the unwrap ---------- */

type UiStage = 0 | SealStage;

function StageHeading({ id, children, focus }: { id: string; children: ReactNode; focus: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) ref.current?.focus();
  }, [focus]);
  return (
    <h2 id={id} ref={ref} tabIndex={-1} className="label focus:outline-none">
      {children}
    </h2>
  );
}

function NextStep({ what, label, onClick }: { what: string; label: string; onClick: () => void }) {
  return (
    <div className="mt-6 border-t border-ink-600 pt-5">
      <p className="text-sm text-fg-muted">{what}</p>
      <Button size="lg" className="mt-3 w-full sm:w-auto" onClick={onClick}>
        {label}
      </Button>
    </div>
  );
}

/** Remembers on this device that the seal was opened, so it does not split again after a reload. Stores a hash, never the link. */
function useSealSeen(token: string): [boolean, () => void] {
  const key = `onus:seal-opened:${cyrb53(token).toString(36)}`;
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    try {
      setSeen(window.localStorage.getItem(key) === "1");
    } catch {
      /* Private mode: it will split again next time, which is harmless. */
    }
  }, [key]);
  const mark = () => {
    setSeen(true);
    try {
      window.localStorage.setItem(key, "1");
    } catch {
      /* ignore */
    }
  };
  return [seen, mark];
}

/** How long the seal takes to split before the first step rises in (the whole reveal stays under 700ms). */
const SPLIT_MS = 420;

function Unwrap({ token, first }: { token: string; first: SealView }) {
  const qc = useQueryClient();
  const reduce = useReduceMotion();
  const [prefs] = useDisplayPrefs();
  const [stage, setStage] = useState<UiStage>(0);
  const [moved, setMoved] = useState(false);
  const [seen, markSeen] = useSealSeen(token);
  const [opening, setOpening] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const [announce, setAnnounce] = useState("");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const fetchStage = (stage === 0 ? 1 : stage) as SealStage;
  const q = useQuery({
    queryKey: sealKeys.open(token, fetchStage),
    queryFn: () => openSeal(token, fetchStage),
    enabled: stage > 1,
    placeholderData: keepPreviousData,
  });
  const view = stage > 1 && q.data ? q.data : first;
  const ready = stage <= 1 || (q.data?.stage ?? 0) >= stage;
  const go = (s: SealStage) => {
    setMoved(true);
    setStage(s);
  };
  // The first press splits the seal, then the first step rises in. Instant under reduced motion,
  // in Simpler look, and once this device has opened it before.
  const unseal = (s: SealStage) => {
    if (opening) return;
    const instant = reduce || prefs.simple || seen;
    const finish = () => {
      setOpening(false);
      setJustOpened(!instant);
      setAnnounce("Song unsealed");
      markSeen();
      go(s);
    };
    if (instant) return finish();
    setOpening(true);
    timer.current = window.setTimeout(finish, SPLIT_MS);
  };
  const fade = "moving:animate-pop-in";
  const live = (
    <p key="seal-live" className="sr-only" aria-live="polite">
      {announce}
    </p>
  );
  const name = creatorName(view);

  if (stage === 0)
    return (
      <Shell>
        {live}
        <div className="card p-6 text-center sm:p-10">
          <Seal open={opening || seen} label={opening || seen ? "Opened" : "Sealed"} stamp={opening} className="w-44 sm:w-56" />
          <span className="mx-auto hidden h-12 w-12 items-center justify-center rounded-full bg-flare-soft text-flare-text simple:flex">
            <Gift className="h-5 w-5" aria-hidden />
          </span>
          <h1 className="normal-case mt-5 text-2xl font-extrabold sm:text-3xl">A song for {view.recipient_name}</h1>
          <p className="mt-3 text-fg-soft">{name} made you a song.</p>
          <p className="mt-4 text-sm text-fg-muted">
            It opens in three steps, one button each: first the title and a message, then one line from the song, then the song itself.
          </p>
          <div className="mt-8 flex flex-col items-center gap-3">
            <Button size="lg" className="w-full sm:w-auto" onClick={() => unseal(1)} aria-disabled={opening || undefined}>
              Open it
            </Button>
            <Button variant="ghost" onClick={() => unseal(3)} aria-disabled={opening || undefined}>
              Show everything now
            </Button>
          </div>
        </div>
      </Shell>
    );

  return (
    <Shell>
      {live}
      <Seal open label="Opened" stamp={justOpened} className="mb-8 w-24 sm:w-28" />
      <h1 className="normal-case text-sm font-normal text-fg-muted">
        A song for {view.recipient_name}, from {name}
      </h1>
      <p className="mt-1 text-xs text-fg-subtle" aria-live="polite">
        Step {stage} of 3
      </p>

      <section aria-labelledby="stage-1-h" className={`card mt-4 p-6 sm:p-8 ${fade}`}>
        <StageHeading id="stage-1-h" focus={moved && stage === 1}>
          The title
        </StageHeading>
        <p className="mt-2 break-words text-2xl font-semibold sm:text-3xl">{view.title}</p>
        {view.message && <p className="mt-5 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{view.message}</p>}
        {stage === 1 && <NextStep what="Next: one line from the song, on its own." label="Show a line from the song" onClick={() => go(2)} />}
      </section>

      {stage >= 2 && (
        <section aria-labelledby="stage-2-h" className={`card mt-4 p-6 sm:p-8 ${fade}`} aria-busy={!ready || undefined}>
          <StageHeading id="stage-2-h" focus={moved && stage === 2 && ready}>
            A line from the song
          </StageHeading>
          {!ready ? (
            <div className="skeleton mt-3 h-6 w-3/4" />
          ) : q.isError ? (
            <ErrorState compact className="mt-3" error={q.error} onRetry={() => q.refetch()} />
          ) : view.lyric_line ? (
            <blockquote className="mt-3 flex gap-3 text-xl leading-relaxed text-fg">
              <Quote className="mt-1 h-5 w-5 shrink-0 text-accent-text" aria-hidden />
              <span className="break-words">{view.lyric_line}</span>
            </blockquote>
          ) : (
            <p className="mt-3 text-fg-soft">{name} kept the words a surprise. Go on to the song.</p>
          )}
          {stage === 2 && ready && <NextStep what="Next: the song plays right here." label="Play the song" onClick={() => go(3)} />}
        </section>
      )}

      {stage === 3 && (
        <section aria-labelledby="stage-3-h" className={`mt-4 ${fade}`} aria-busy={!ready || undefined}>
          <div className="card p-6 sm:p-8">
            <StageHeading id="stage-3-h" focus={moved && ready}>
              The song
            </StageHeading>
            {!ready ? (
              <div className="skeleton mt-3 h-48 w-full" />
            ) : q.isError ? (
              <ErrorState compact className="mt-3" error={q.error} onRetry={() => q.refetch()} />
            ) : view.suno_url ? (
              <div className="mt-3">
                <SunoMedia url={view.suno_url} title={view.title ?? undefined} label="Listen on Suno" />
                <p className="mt-3 text-sm text-fg-muted">Press play in the player. When you are done, you can send {name} a reaction below.</p>
              </div>
            ) : (
              <p className="mt-3 text-fg-soft">The song link is missing. Ask {name} for it.</p>
            )}
          </div>
          {ready && view.suno_url && (
            <div className="mt-4">
              <ReactionForm token={token} view={view} onSent={() => void qc.invalidateQueries({ queryKey: ["seals", "open", token] })} />
            </div>
          )}
        </section>
      )}
    </Shell>
  );
}

export default function SealedPage() {
  const { token = "" } = useParams();
  useNoIndex();
  useTitle("A sealed song");
  const valid = token.length >= 32 && token.length <= 64;
  const q = useQuery({ queryKey: sealKeys.open(token, 1), enabled: valid, queryFn: () => openSeal(token, 1) });

  if (valid && q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <Shell>
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </Shell>
    );
  const view = q.data;
  if (!valid || !view)
    return (
      <Shell>
        <EmptyState
          icon={<Music2 className="h-5 w-5" aria-hidden />}
          title="This link does not work"
          body="It may be cut short or mistyped, or the person who sent it made a new link. Ask them to send it again."
        />
      </Shell>
    );
  if (view.locked) return <LockedPage view={view} onDone={() => void q.refetch()} />;
  return <Unwrap token={token} first={view} />;
}
