/** /radio-hours: an artist books the first play of a new song, or an hour of songs they pick. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Search, X } from "lucide-react";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { ConfirmDialog } from "../components/Dialog";
import { FormError } from "../components/Field";
import { bookingTitle } from "../components/radio-player/Specials";
import { ErrorState, SkeletonCards } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Chip, cx } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { HOUR, KIND_LABEL, book, byDay, fetchBooth, findSongs, hourLength, hourProblem, hoursKeys, timeText, unbook, whenText, type Booking, type Booth, type HourSong } from "../lib/features/radioHours";
import { GuideLink } from "../components/GuideLink";

export default function RadioHoursPage() {
  const q = useQuery({ queryKey: hoursKeys.booth, queryFn: fetchBooth, staleTime: 30_000 });
  const [kind, setKind] = useState<"first_play" | "takeover">("first_play");
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="ONUS Radio" title="Book the radio" description="Pick the hour your new song plays for the first time, or fill an hour with songs you choose. Everyone hears it on the main station." />
      {q.isLoading ? (
        <div className="mt-10">
          <SkeletonCards count={2} />
        </div>
      ) : q.isError || !q.data ? (
        <ErrorState className="mt-10" error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section aria-label="Book">
            <div className="flex flex-wrap gap-2" role="group" aria-label="What to book">
              <Chip selected={kind === "first_play"} onClick={() => setKind("first_play")}>
                First play
              </Chip>
              <Chip selected={kind === "takeover"} onClick={() => setKind("takeover")}>
                An hour of your picks
              </Chip>
            </div>
            <div className="mt-6">{kind === "first_play" ? <FirstPlay booth={q.data} /> : <Takeover booth={q.data} />}</div>
          </section>
          <section aria-labelledby="mine-h">
            <h2 id="mine-h" className="text-xl font-[750]">
              Your bookings
            </h2>
            {q.data.mine.length === 0 ? <p className="mt-3 text-sm text-fg-muted">Nothing booked yet.</p> : <Mine list={q.data.mine} />}
            <div className="card mt-8 p-5">
              <h3 className="font-semibold">Song battles</h3>
              <p className="mt-1 text-sm text-fg-soft">Every evening two songs can meet on the radio, and listeners pick the winner.</p>
              <ButtonLink to="/battles" variant="secondary" size="sm" className="mt-4">
                Send a song into battle
              </ButtonLink>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function useBook(kind: "first_play" | "takeover") {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const go = async (songs: string[], at: string | null): Promise<boolean> => {
    if (!at) {
      setError("Pick an hour.");
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await book(kind, songs, at);
      toast.show(`Booked: ${whenText(at, Date.now())}`);
      return true;
    } catch (err) {
      setError(friendlyError(err));
      return false;
    } finally {
      await qc.invalidateQueries({ queryKey: hoursKeys.all });
      setBusy(false);
    }
  };
  return { busy, error, setError, go };
}

function FirstPlay({ booth }: { booth: Booth }) {
  const [song, setSong] = useState<string | null>(null);
  const [at, setAt] = useState<string | null>(null);
  const b = useBook("first_play");
  const booked = booth.mine.some((x) => x.kind === "first_play" && new Date(x.at).getTime() > Date.now());
  if (booked) return <p className="card p-5 text-fg-soft">You have a first play booked. You can book the next one after it.</p>;
  if (booth.fresh.length === 0)
    return (
      <div className="card p-5">
        <p className="text-fg-soft">A first play is for a song that has never been on ONUS Radio. Add a new song with its audio file, then book it here right away: songs join the radio within minutes.</p>
        <ButtonLink to="/songs/new" className="mt-4">
          Add a song
        </ButtonLink>
        <div className="mt-3">
          <GuideLink to="song-on-the-radio">How a song gets on the radio</GuideLink>
        </div>
      </div>
    );
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="font-semibold">Which song?</legend>
        <ul className="mt-3 divide-y divide-ink-600 border-y border-ink-600">
          {booth.fresh.map((s) => (
            <li key={s.id}>
              <label className="flex cursor-pointer items-center gap-3 py-3">
                <input type="radio" name="song" checked={song === s.id} onChange={() => setSong(s.id)} className="h-5 w-5 accent-current" />
                <SongCoverPlate song={s} title={s.title} tags={false} className="w-12 shrink-0" />
                <span className="min-w-0 break-words font-semibold">{s.title}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <HourPicker hours={booth.hours} value={at} onChange={setAt} />
      <p className="text-sm text-fg-muted">The station keeps the song off the air until then. It starts within a few minutes of the hour, after the song that is playing.</p>
      <FormError message={b.error} />
      <Button loading={b.busy} onClick={() => (song ? void b.go([song], at) : b.setError("Pick a song."))}>
        Book the first play
      </Button>
    </div>
  );
}

function Takeover({ booth }: { booth: Booth }) {
  const [picked, setPicked] = useState<HourSong[]>([]);
  const [text, setText] = useState("");
  const [at, setAt] = useState<string | null>(null);
  const b = useBook("takeover");
  const found = useQuery({ queryKey: [...hoursKeys.all, "find", text.trim()], queryFn: () => findSongs(text.trim()), staleTime: 60_000, placeholderData: (was) => was });
  if (booth.songs.length === 0)
    return (
      <div className="card p-5">
        <p className="text-fg-soft">You need one song of your own on ONUS Radio first.</p>
        <ButtonLink to="/radio#send-h" className="mt-4">
          Send a song to the radio
        </ButtonLink>
      </div>
    );
  if (booth.takeover_from && new Date(booth.takeover_from).getTime() > new Date(booth.hours[booth.hours.length - 1] ?? 0).getTime())
    return <p className="card p-5 text-fg-soft">Each artist gets one hour every two weeks. You can book your next one for {whenText(booth.takeover_from, Date.now())} or later.</p>;
  const hours = booth.takeover_from ? booth.hours.filter((h) => h >= booth.takeover_from!) : booth.hours;
  const min = Math.round(hourLength(picked) / 60_000);
  const problem = hourProblem(picked);
  const move = (i: number, by: number) =>
    setPicked((l) => {
      const n = [...l];
      const [x] = n.splice(i, 1);
      n.splice(i + by, 0, x!);
      return n;
    });
  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-semibold">Your hour</h3>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-ink-700" role="progressbar" aria-label="How full the hour is" aria-valuemin={0} aria-valuemax={64} aria-valuenow={min}>
          <div className={cx("h-full", hourLength(picked) > HOUR.maxMs ? "bg-danger" : "bg-accent")} style={{ width: `${Math.min(100, (min / 64) * 100)}%` }} />
        </div>
        <p className="mt-2 text-sm text-fg-muted">
          {picked.length} {picked.length === 1 ? "song" : "songs"}, {min} {min === 1 ? "minute" : "minutes"} with the host in between. {problem ?? "Ready to book."}
        </p>
        {picked.length > 0 && (
          <ol className="mt-3 divide-y divide-ink-600 border-y border-ink-600" data-testid="picked">
            {picked.map((s, i) => (
              <li key={s.id} className="flex items-center gap-2 py-2">
                <span className="w-6 shrink-0 font-mono text-sm text-fg-muted">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.title}</span>
                  <span className="block truncate text-sm text-fg-muted">@{s.handle}</span>
                </span>
                <IconKey label={`Move ${s.title} up`} disabled={i === 0} onClick={() => move(i, -1)} icon={<ArrowUp className="h-4 w-4" aria-hidden />} />
                <IconKey label={`Move ${s.title} down`} disabled={i === picked.length - 1} onClick={() => move(i, 1)} icon={<ArrowDown className="h-4 w-4" aria-hidden />} />
                <IconKey label={`Take ${s.title} out`} onClick={() => setPicked((l) => l.filter((x) => x.id !== s.id))} icon={<X className="h-4 w-4" aria-hidden />} />
              </li>
            ))}
          </ol>
        )}
      </div>
      <div>
        <label htmlFor="find" className="font-semibold">
          Add songs, yours or anyone's
        </label>
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-muted" aria-hidden />
          <input id="find" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Song or artist" className="h-12 w-full rounded border-[1.5px] border-line bg-ink-900 pl-11 pr-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" />
        </div>
        <ul className="mt-3 max-h-80 divide-y divide-ink-600 overflow-y-auto border-y border-ink-600">
          {(found.data ?? [])
            .filter((s) => !picked.some((p) => p.id === s.id))
            .map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-2 pr-1">
                <SongCoverPlate song={s} title={s.title} tags={false} className="w-11 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.title}</span>
                  <span className="block truncate text-sm text-fg-muted">@{s.handle}</span>
                </span>
                <IconKey label={`Add ${s.title}`} disabled={picked.length >= HOUR.maxSongs} onClick={() => setPicked((l) => [...l, s])} icon={<Plus className="h-4 w-4" aria-hidden />} />
              </li>
            ))}
          {found.data?.length === 0 && <li className="py-4 text-sm text-fg-muted">No song by that name on the radio.</li>}
        </ul>
      </div>
      <HourPicker hours={hours} value={at} onChange={setAt} />
      <FormError message={b.error} />
      <Button loading={b.busy} onClick={() => (problem ? b.setError(problem) : void b.go(picked.map((s) => s.id), at).then((ok) => ok && setPicked([])))}>
        Book the hour
      </Button>
    </div>
  );
}

const IconKey = ({ label, icon, onClick, disabled }: { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean }) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded border-[1.5px] border-line hover:border-fg disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
    {icon}
  </button>
);

function HourPicker({ hours, value, onChange }: { hours: string[]; value: string | null; onChange: (at: string) => void }) {
  const days = byDay(hours, Date.now());
  const [day, setDay] = useState(0);
  const shown = days[Math.min(day, days.length - 1)];
  if (!shown) return <p className="text-sm text-fg-muted">Every hour is taken for now. Look again tomorrow.</p>;
  return (
    <fieldset>
      <legend className="font-semibold">When? Your own time.</legend>
      <label className="mt-2 block text-sm">
        <span className="sr-only">Day</span>
        <select value={day} onChange={(e) => setDay(Number(e.target.value))} className="h-12 w-full max-w-xs rounded border-[1.5px] border-line bg-ink-900 px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
          {days.map((d, i) => (
            <option key={d.day} value={i}>
              {d.day}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Hour">
        {shown.hours.map((h) => (
          <Chip key={h} selected={value === h} onClick={() => onChange(h)}>
            {timeText(h)}
          </Chip>
        ))}
      </div>
    </fieldset>
  );
}

function Mine({ list }: { list: Booking[] }) {
  const qc = useQueryClient();
  const [ask, setAsk] = useState<Booking | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = async () => {
    if (!ask) return;
    setBusy(true);
    setError(null);
    try {
      await unbook(ask.id);
      setAsk(null);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      await qc.invalidateQueries({ queryKey: hoursKeys.all });
      setBusy(false);
    }
  };
  return (
    <>
      <ul className="mt-3 space-y-3">
        {list.map((b) => (
          <li key={b.id} className="card p-4">
            <p className="font-mono text-xs font-semibold uppercase text-fg-muted">
              {KIND_LABEL[b.kind]} · {whenText(b.at, Date.now())}
            </p>
            <p className="mt-1 break-words font-semibold">{b.kind === "takeover" ? `${b.count} songs of your choice` : bookingTitle(b)}</p>
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <Link to="/radio" className="link text-sm">
                See it on the radio page
              </Link>
              {new Date(b.at).getTime() > Date.now() && (
                <button type="button" className="btn-quiet" onClick={() => setAsk(b)}>
                  Cancel
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <ConfirmDialog open={ask !== null} onClose={() => setAsk(null)} onConfirm={() => void cancel()} title="Cancel this booking?" description="The hour is free for someone else again." confirmLabel="Cancel it" cancelLabel="Keep it" danger loading={busy} error={error} />
    </>
  );
}
