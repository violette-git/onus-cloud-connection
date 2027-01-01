/**
 * "Your listening history" in Settings: off until its owner turns it on, only they can see it, and one press deletes
 * it. While it is on, the last 30 days in short.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { friendlyError } from "../lib/errors";
import { HISTORY_DAYS, deleteHistory, fetchHistory, historyKeys, minutesText, turnHistory, type HistoryMine, type HistorySong } from "../lib/features/history";
import { SongCoverPlate } from "./CoverPlate";
import { ConfirmDialog } from "./Dialog";
import { FormError, Toggle } from "./Field";
import { MadeTags } from "./MadeTags";
import { useToast } from "./Toast";
import { Button } from "./ui";

const ANCHOR = "listening-history";

export function HistoryCard({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);
  const q = useQuery({ queryKey: historyKeys.mine(uid), queryFn: () => fetchHistory(uid), staleTime: 0, retry: false });
  const mine = q.data;
  const on = mine ? mine.on_since !== null : false;

  // A link to this card can land before the cards above it have their size.
  const box = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  const settled = !q.isLoading;
  useEffect(() => {
    if (hash === `#${ANCHOR}`) box.current?.scrollIntoView({ block: "start" });
  }, [hash, settled]);

  const change = async (next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const now = await turnHistory(uid, next);
      qc.setQueryData<HistoryMine>(historyKeys.mine(uid), (h) => h && { ...h, on_since: now ? new Date().toISOString() : null });
      toast.success(now ? "On. What you hear from now on is kept for you." : "Off. Nothing more is kept.");
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save that just now. Nothing changed. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const drop = async () => {
    setBusy(true);
    setDropError(null);
    try {
      await deleteHistory(uid);
      setAsk(false);
      toast.success("Your listening history is deleted.");
      await qc.invalidateQueries({ queryKey: historyKeys.mine(uid) });
    } catch (err) {
      setDropError(friendlyError(err, "ONUS could not delete it just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section ref={box} id={ANCHOR} className="card mt-8 scroll-mt-24 p-6 sm:p-8" aria-labelledby="history-h" data-testid="history-card">
      <h2 id="history-h" className="text-lg font-[750]">
        Your listening history
      </h2>
      <div className="mb-6 mt-1 space-y-2 text-sm text-fg-muted">
        <p>
          Which songs and stations you heard, and for how many minutes each day. Only you can see it. While it is off, nothing is kept, and you can delete it at any time.{" "}
          <Link to="/privacy#listening-history" className="link">
            How it works
          </Link>
        </p>
        <p>A recap of your year will be made from it, so the sooner it is on, the more there is to look back on.</p>
      </div>
      {q.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          <span>ONUS could not read your listening history just now.</span>
          <Button variant="secondary" size="sm" className="!min-h-[44px]" onClick={() => void q.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <div className="space-y-6" aria-busy={q.isLoading || busy}>
          <Toggle checked={on} onChange={(next) => void change(next)} disabled={busy || !mine} label="Keep my listening history" description={on ? "On for your account, on every device you sign in on." : "Off. Turn it on and it starts with the next song you hear."} />
          <FormError message={error} />
          {mine && on && <Summary mine={mine} />}
          {mine && !on && mine.kept && <p className="text-sm text-fg-soft">What was kept while it was on is still here until you delete it.</p>}
          {mine?.kept && (
            <Button
              variant="secondary"
              onClick={() => {
                setDropError(null);
                setAsk(true);
              }}
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Delete my history
            </Button>
          )}
        </div>
      )}
      <ConfirmDialog
        open={ask}
        onClose={() => setAsk(false)}
        onConfirm={() => void drop()}
        title="Delete your listening history?"
        description={on ? "Every song, station and minute kept so far goes, for good. It stays on and starts again from here." : "Every song, station and minute kept so far goes, for good."}
        confirmLabel="Delete it all"
        danger
        loading={busy}
        error={dropError}
      />
    </section>
  );
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function Summary({ mine }: { mine: HistoryMine }) {
  if (!mine.songs) return <p className="text-sm text-fg-soft">Nothing here yet. Play a song or tune in to the radio, and it shows up a few minutes later.</p>;
  return (
    <div data-testid="history-summary">
      <h3 className="label">Your last {HISTORY_DAYS} days</h3>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="display text-4xl leading-none">{minutesText(mine.minutes)}</span>
        <span className="text-sm text-fg-soft">
          {plural(mine.songs, "song")} on {plural(mine.days, "day")}
        </span>
      </p>
      {mine.top_songs.length > 0 && (
        <>
          <h3 className="label mt-6">Songs you heard most</h3>
          <ol className="mt-2 divide-y divide-ink-600 border-y border-ink-600">
            {mine.top_songs.map((s) => (
              <TopSong key={s.song_id} s={s} />
            ))}
          </ol>
        </>
      )}
      <p className="mt-6 text-sm">
        <Link to="/year" className="link">
          See your whole year
        </Link>
      </p>
      {mine.top_channels.length > 0 && (
        <>
          <h3 className="label mt-6">Stations you had on most</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {mine.top_channels.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-4">
                <Link to={`/radio?ch=${encodeURIComponent(c.id)}`} className="link inline-flex min-h-[44px] min-w-0 items-center font-semibold">
                  {c.name}
                </Link>
                <span className="shrink-0 font-mono text-xs text-fg-muted">{minutesText(c.minutes)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function TopSong({ s }: { s: HistorySong }) {
  return (
    <li className="flex items-center gap-3 py-3">
      <Link to={`/songs/${s.song_id}`} tabIndex={-1} aria-hidden className="shrink-0">
        <SongCoverPlate song={{ id: s.song_id, cover_url: s.cover_url }} title={s.title} tags={false} className="w-12" />
      </Link>
      <div className="min-w-0 flex-1">
        <Link to={`/songs/${s.song_id}`} className="line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere] hover:text-accent-text hover:underline">
          {s.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
          <MadeTags id={s.song_id} song={s} />
          {s.handle && <span className="min-w-0 truncate font-mono">@{s.handle}</span>}
        </div>
      </div>
      <p className="shrink-0 text-right font-mono text-xs leading-5 text-fg-muted">
        <span className="block text-fg-soft">{minutesText(s.minutes)}</span>
        {plural(s.plays, "play")}
      </p>
    </li>
  );
}
