/** /battles: two songs meet on the radio at 8 PM station time, and listeners vote for a day. */
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Swords, Trophy } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { FormError } from "../components/Field";
import { MadeTags } from "../components/MadeTags";
import { PlayKey } from "../components/radio-player/PlayKey";
import { RemindButton } from "../components/radio-player/Specials";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink, cx } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { enterBattle, fetchBattles, fetchBooth, hoursKeys, leaveBattle, voteBattle, voteEnds, whenText, type Battle } from "../lib/features/radioHours";
import { GuideLink } from "../components/GuideLink";

export default function BattlesPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: [...hoursKeys.battles, user?.id ?? ""], queryFn: fetchBattles, staleTime: 30_000 });
  const list = q.data ?? [];
  const open = list.filter((b) => b.state === "open");
  const soon = list.filter((b) => b.state === "soon").reverse();
  const over = list.filter((b) => b.state === "over");
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="ONUS Radio" title="Song battles" description="Two songs play back to back on the radio. Hear both and vote for one. Voting stays open for a day." />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-10">
          {q.isLoading ? (
            <SkeletonCards count={2} />
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState icon={<Swords className="h-5 w-5" aria-hidden />} title="No battle yet" body="The first one starts when two artists send a song." />
          ) : (
            <>
              {open.length > 0 && <Group title="Vote now" list={open} />}
              {soon.length > 0 && <Group title="Coming up" list={soon} />}
              {over.length > 0 && <Group title="Results" list={over} />}
            </>
          )}
        </div>
        <section aria-labelledby="enter-h">
          <h2 id="enter-h" className="text-xl font-[750]">
            Send a song
          </h2>
          {user ? (
            <Enter />
          ) : (
            <div className="mt-4">
              <p className="text-sm text-fg-muted">Your song meets one by another artist, closest in genre.</p>
              <ButtonLink to="/auth?next=%2Fbattles" className="mt-4">
                Sign in to send one
              </ButtonLink>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

const Group = ({ title, list }: { title: string; list: Battle[] }) => (
  <section aria-label={title}>
    <h2 className="text-xl font-[750]">{title}</h2>
    <ul className="mt-4 space-y-5">
      {list.map((b) => (
        <li key={b.id}>
          <BattleCard b={b} />
        </li>
      ))}
    </ul>
  </section>
);

function BattleCard({ b }: { b: Battle }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const here = useLocation().pathname;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const vote = async (song: string) => {
    if (!user) return navigate(`/auth?next=${encodeURIComponent(here)}`);
    setBusy(song);
    setError(null);
    try {
      await voteBattle(b.id, song);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      await qc.invalidateQueries({ queryKey: hoursKeys.battles });
      setBusy(null);
    }
  };
  const names = b.songs.map((s) => s.title).join(" or ");
  return (
    <article className="card p-4 sm:p-5" aria-label={names}>
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-xs font-semibold uppercase text-fg-muted">{b.state === "soon" ? whenText(b.at, Date.now()) : b.state === "open" ? voteEnds(b.ends_at, Date.now()) : whenText(b.at, Date.now())}</p>
        {b.state === "soon" && <RemindButton id={b.id} on={b.reminded} title={names} />}
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {b.songs.map((s, i) => {
          const won = b.winner === s.id;
          const share = b.shares?.[i];
          return (
            <div key={s.id} className={cx("flex min-w-0 flex-col rounded border-[1.5px] p-3", b.pick === s.id || won ? "border-fg" : "border-ink-600")}>
              <div className="flex items-center gap-3">
                <SongCoverPlate song={s} title={s.title} tags={false} className="w-16 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Link to={`/songs/${s.id}`} className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere] hover:underline">
                    {s.title}
                  </Link>
                  <Link to={`/u/${s.handle}`} className="block truncate font-mono text-xs text-fg-muted hover:underline">
                    @{s.handle}
                  </Link>
                </div>
                <PlayKey song={s} />
              </div>
              <div className="mt-2">
                <MadeTags id={s.id} song={s} />
              </div>
              {share !== undefined && (
                <div className="mt-3" data-testid="share">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-ink-700" aria-hidden>
                    <div className="h-full bg-accent" style={{ width: `${share}%` }} />
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    {share}%{won && <Trophy className="ml-2 inline h-4 w-4 align-[-2px]" aria-label="Winner" />}
                  </p>
                </div>
              )}
              {b.state === "open" && !b.mine && !b.pick && (
                <Button className="mt-3 w-full" variant="secondary" loading={busy === s.id} disabled={busy !== null} onClick={() => void vote(s.id)} aria-label={`Vote for ${s.title}`}>
                  Vote for this one
                </Button>
              )}
              {b.pick === s.id && <p className="mt-3 text-sm font-semibold">Your vote</p>}
            </div>
          );
        })}
      </div>
      <FormError message={error} />
      <Said b={b} />
    </article>
  );
}

function Said({ b }: { b: Battle }) {
  const t =
    b.state === "soon"
      ? "Voting opens when the first song is on the air."
      : b.state === "open"
        ? b.mine
          ? "One of these is yours, so this vote belongs to everyone else."
          : b.pick && !b.shares
            ? "Thanks. The shares show once five people have voted."
            : null
        : b.shares
          ? b.winner
            ? null
            : "A tie."
          : "Not enough votes for a winner.";
  return t ? <p className="mt-3 text-sm text-fg-muted">{t}</p> : null;
}

function Enter() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: hoursKeys.booth, queryFn: fetchBooth, staleTime: 30_000 });
  const [song, setSong] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setSong("");
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      await qc.invalidateQueries({ queryKey: hoursKeys.all });
      setBusy(false);
    }
  };
  if (!q.data) return <p className="mt-4 text-sm text-fg-muted">{q.isError ? friendlyError(q.error) : "One moment."}</p>;
  if (q.data.waiting)
    return (
      <div className="card mt-4 p-5">
        <p className="font-semibold">{q.data.waiting.song?.title ?? "Your song"} is waiting</p>
        <p className="mt-1 text-sm text-fg-soft">It gets its evening as soon as another artist sends one. You get a notification then.</p>
        <FormError message={error} />
        <Button variant="secondary" size="sm" className="mt-4" loading={busy} onClick={() => void run(leaveBattle)}>
          Take it back
        </Button>
      </div>
    );
  if (q.data.songs.length === 0)
    return (
      <div className="card mt-4 p-5">
        <p className="text-sm text-fg-soft">You need a song on ONUS Radio first.</p>
        <ButtonLink to="/radio#send-h" variant="secondary" size="sm" className="mt-4">
          Send a song to the radio
        </ButtonLink>
        <div className="mt-3">
          <GuideLink to="song-on-the-radio">How a song gets on the radio</GuideLink>
        </div>
      </div>
    );
  return (
    <form
      className="card mt-4 space-y-4 p-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (song) void run(() => enterBattle(song));
        else setError("Pick a song.");
      }}
    >
      <label className="block text-sm font-semibold">
        Your song
        <select value={song} onChange={(e) => setSong(e.target.value)} className="mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
          <option value="">Pick a song</option>
          {q.data.songs.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-fg-muted">It meets a song by another artist, closest in genre. Everyone can see the result.</p>
      <FormError message={error} />
      <Button type="submit" loading={busy}>
        Send it into battle
      </Button>
    </form>
  );
}
