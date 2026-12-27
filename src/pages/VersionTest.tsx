/** /versions/:id: hear both versions with no names, switch between them at the same second, and pick one. */
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pause, Play } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { SongCoverPlate } from "../components/CoverPlate";
import { ConfirmDialog } from "../components/Dialog";
import { FormError } from "../components/Field";
import { ShareButton } from "../components/ShareButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { Button, ButtonLink, cx } from "../components/ui";
import { useSignInRedirect } from "../hooks/useSocial";
import { friendlyError } from "../lib/errors";
import { WHY, closeVersion, endsText, fetchVersion, pickVersion, shares, verdict, type Side, type VersionTest as Test } from "../lib/features/artistTools";
import { clock } from "../lib/features/guessLogic";
import { audioUrl } from "../lib/features/radioClock";
import { displayName } from "../lib/format";
import { usePlaySource } from "../lib/usePlayLock";

/** Seconds of each version before a pick counts for something. */
const LISTEN_S = 15;
const NAMES = ["Version 1", "Version 2"] as const;

export default function VersionTestPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const key = ["version", id, user?.id ?? ""];
  const q = useQuery({ queryKey: key, queryFn: () => fetchVersion(id), staleTime: 30_000 });
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!q.data)
    return (
      <div className="container-onus py-16">
        <EmptyState title="These versions are gone" body="The artist took one of them down, or the link is wrong." action={<ButtonLink to="/versions">See others</ButtonLink>} />
      </div>
    );
  return <Listen key={id} test={q.data} queryKey={key} />;
}

function Listen({ test, queryKey }: { test: Test; queryKey: unknown[] }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const qc = useQueryClient();
  const audio = useRef<Array<HTMLAudioElement | null>>([null, null]);
  const [on, setOn] = useState<number | null>(null);
  const [last, setLast] = useState(0);
  const [at, setAt] = useState(0);
  const [heard, setHeard] = useState<[number, number]>([0, 0]);
  const [choice, setChoice] = useState<Side | null>(null);
  const [why, setWhy] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const stop = () => {
    audio.current.forEach((a) => a?.pause());
    setOn(null);
  };
  const { claim, release } = usePlaySource("versions", stop);
  useEffect(() => () => release(), [release]);
  // This page speaks to the lock for both files (data-onus-radio keeps them from claiming it one by one).
  // Counts what is really heard, a second at a time.
  useEffect(() => {
    if (on === null) return;
    const t = window.setInterval(() => {
      const a = audio.current[on];
      if (!a || a.paused || a.readyState < 3) return;
      setAt(a.currentTime);
      setHeard((h) => (on === 0 ? [h[0] + 0.25, h[1]] : [h[0], h[1] + 0.25]));
    }, 250);
    return () => window.clearInterval(t);
  }, [on]);

  const play = async (i: number) => {
    const a = audio.current[i];
    if (!a) return;
    if (on === i) return stop();
    setError(null);
    claim();
    const from = on === null ? null : audio.current[on];
    from?.pause();
    // The same place in the other version, so the two are easy to compare.
    const start = from ? from.currentTime : Math.abs(a.currentTime - at) > 1 ? at : a.currentTime;
    const place = () => {
      a.currentTime = Number.isFinite(a.duration) ? Math.min(start, Math.max(0, a.duration - 1)) : start;
    };
    // A phone may not have looked at the file yet.
    if (a.readyState >= 1) place();
    else a.addEventListener("loadedmetadata", place, { once: true });
    setLast(i);
    setOn(i);
    try {
      await a.play();
    } catch {
      setOn(null);
      setError("That version did not start. Try again.");
    }
  };
  const seek = (v: number) => {
    setAt(v);
    const a = audio.current[on ?? last];
    if (a) a.currentTime = v;
  };
  const done = test.pick !== null || test.mine || !test.open;
  const ready = heard[0] >= LISTEN_S && heard[1] >= LISTEN_S;
  const left = NAMES.filter((_, i) => heard[i]! < LISTEN_S);
  const length = Math.max(1, (test.sides[on ?? last]?.file?.duration_ms ?? 0) / 1000);
  const send = async () => {
    if (!user) return toSignIn();
    if (!choice) return;
    setBusy(true);
    setError(null);
    try {
      qc.setQueryData(queryKey, await pickVersion(test.id, choice, why));
      void qc.invalidateQueries({ queryKey: ["versions"] });
      stop();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  const close = async () => {
    setBusy(true);
    try {
      qc.setQueryData(queryKey, await closeVersion(test.id));
      void qc.invalidateQueries({ queryKey: ["versions"] });
      setClosing(false);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <p className="eyebrow mb-2">
          <Link to="/versions" className="hover:text-fg">
            Two versions
          </Link>
        </p>
        <h1 className="text-4xl font-extrabold leading-none sm:text-5xl">{test.mine ? "Your two versions" : test.pick ? "Here is what you picked" : "Which one is better?"}</h1>
        <p className="mt-3 text-fg-soft">
          By{" "}
          <Link to={`/u/${test.artist.handle}`} className="link">
            {displayName(test.artist)}
          </Link>
          . {test.open ? `${endsText(test.closes_at, Date.now())}.` : "This one is over."}
        </p>

        <ul className="mt-8 grid grid-cols-2 gap-3 sm:gap-4">
          {test.sides.map((s, i) => {
            const share = test.result ? shares(test.result.a, test.result.b)[s.side] : null;
            return (
              <li key={s.side} className={cx("card flex min-w-0 flex-col p-3 sm:p-5", (choice === s.side || test.pick === s.side) && "!border-accent")}>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-[750] sm:text-lg">{NAMES[i]}</h2>
                  {test.pick === s.side && <span className="rounded-sm bg-accent px-1.5 py-0.5 text-xs font-bold text-accent-fg">Yours</span>}
                </div>
                {s.song ? <SongCoverPlate song={s.song} title={s.song.title} className="mt-3 w-full" /> : <span className="mt-3 flex aspect-square w-full items-center justify-center rounded-cut bg-ink-800 text-7xl font-extrabold text-fg-subtle sm:text-9xl" aria-hidden>{i + 1}</span>}
                {s.file ? (
                  <Button variant={on === i ? "primary" : "secondary"} className="mt-3 w-full" onClick={() => void play(i)} aria-label={`${on === i ? "Pause" : "Play"} ${NAMES[i]}`}>
                    {on === i ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />} {on === i ? "Pause" : "Play"}
                  </Button>
                ) : (
                  <p className="mt-3 text-sm text-fg-muted">Its audio file is gone.</p>
                )}
                {s.file && <audio ref={(el) => void (audio.current[i] = el)} src={audioUrl(s.file.key)} preload="metadata" data-onus-radio="" onEnded={() => setOn(null)} />}
                {s.song && (
                  <Link to={`/songs/${s.song.id}`} className="mt-3 block break-words font-semibold hover:underline">
                    {s.song.title}
                  </Link>
                )}
                {share !== null && (
                  <div className="mt-3">
                    <p className="text-3xl font-extrabold tabular-nums">{share}%</p>
                    <div className="mt-1 h-2 bg-ink-700" aria-hidden>
                      <div className="h-full bg-accent" style={{ width: `${share}%` }} />
                    </div>
                  </div>
                )}
                {test.why && <Reasons why={test.why} side={s.side} />}
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex items-center gap-3">
          <span className="w-11 font-mono text-xs tabular-nums text-fg-muted">{clock(at * 1000)}</span>
          <input type="range" min={0} max={Math.floor(length)} step={1} value={Math.min(at, length)} onChange={(e) => seek(Number(e.target.value))} aria-label="Place in the song" aria-valuetext={clock(at * 1000)} className="h-11 min-w-0 flex-1 accent-accent" />
          <span className="w-11 text-right font-mono text-xs tabular-nums text-fg-muted">{clock(length * 1000)}</span>
        </div>

        {!done && (
          <section aria-labelledby="pick-h" className="mt-8 border-t border-ink-600 pt-6">
            <h2 id="pick-h" className="text-xl font-[750]">
              Your pick
            </h2>
            <p role="status" className="mt-1 text-sm text-fg-muted">
              {ready ? "You see which was which right after. A pick can't be changed." : `Listen to ${left.join(" and ")} for ${LISTEN_S} seconds first.`}
            </p>
            <div role="group" aria-labelledby="pick-h" className="mt-4 grid grid-cols-2 gap-3">
              {test.sides.map((s, i) => (
                <button
                  key={s.side}
                  type="button"
                  disabled={!ready}
                  aria-pressed={choice === s.side}
                  onClick={() => setChoice(s.side)}
                  className={cx("min-h-[56px] rounded border-[1.5px] text-lg font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-40", choice === s.side ? "border-accent bg-accent-soft text-accent-text" : "border-line hover:border-fg")}
                >
                  {NAMES[i]}
                </button>
              ))}
            </div>
            {choice && (
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold">
                  What won you over? <span className="font-normal text-fg-muted">(up to three, or none)</span>
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {WHY.map((w) => {
                    const picked = why.includes(w.id);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        aria-pressed={picked}
                        disabled={!picked && why.length >= 3}
                        onClick={() => setWhy(picked ? why.filter((x) => x !== w.id) : [...why, w.id])}
                        className={cx("min-h-[44px] rounded-full border-[1.5px] px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-40", picked ? "border-accent bg-accent-soft text-accent-text" : "border-line hover:border-fg")}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            <Button size="lg" className="mt-6" disabled={!choice || !ready} loading={busy} onClick={() => void send()}>
              {user ? "Send my pick" : "Sign in to pick"}
            </Button>
          </section>
        )}
        <FormError message={error} />
        {test.pick && !test.result && <p className="mt-6 text-fg-soft">Thanks. The score shows once five people have picked.</p>}
        {test.mine && (
          <section className="mt-8 border-t border-ink-600 pt-6">
            <p className="text-lg font-semibold">
              {test.votes} {test.votes === 1 ? "pick" : "picks"}. <span className="font-normal text-fg-soft">{test.result && verdict(test.result.a, test.result.b)}</span>
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {test.open && <ShareButton path={`/versions/${test.id}`} />}
              {test.open && (
                <Button variant="secondary" size="sm" onClick={() => setClosing(true)}>
                  Close it now
                </Button>
              )}
            </div>
          </section>
        )}
      </div>
      <ConfirmDialog open={closing} onClose={() => setClosing(false)} onConfirm={() => void close()} title="Close this now?" description="Nobody can pick after that. The result stays." confirmLabel="Close it" loading={busy} />
    </div>
  );
}

function Reasons({ why, side }: { why: Record<string, number>; side: Side }) {
  const list = WHY.map((w) => ({ ...w, n: why[`${side}:${w.id}`] ?? 0 }))
    .filter((w) => w.n > 0)
    .sort((a, b) => b.n - a.n);
  if (!list.length) return null;
  return (
    <ul className="mt-3 space-y-1 text-sm text-fg-soft" aria-label="Why people picked it">
      {list.map((w) => (
        <li key={w.id} className="flex justify-between gap-2">
          <span>{w.label}</span>
          <span className="font-mono tabular-nums">{w.n}</span>
        </li>
      ))}
    </ul>
  );
}
