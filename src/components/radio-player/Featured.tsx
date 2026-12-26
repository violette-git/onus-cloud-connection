/**
 * ONUS Featured: one song a month from each artist, picked by the artist.
 * FeaturedPanel sits on the Radio page while that station is chosen (or asked for and not open yet).
 * FeaturedSongPanel is the owner's box on their song's page.
 * The month is drawn as a calendar leaf with room for one cover: empty while the month is open, printed once it is used.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarHeart } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { friendlyError } from "../../lib/errors";
import {
  FEATURED_CHANNEL_ID,
  addToFeatured,
  featuredKeys,
  fetchFeaturedMine,
  monthLine,
  monthName,
  opensOn,
  takeOffFeatured,
  type FeaturedMine,
  type FeaturedSong,
} from "../../lib/features/featured";
import { radioKeys } from "../../lib/features/radio";
import { SongCoverPlate } from "../CoverPlate";
import { ConfirmDialog } from "../Dialog";
import { useToast } from "../Toast";
import { Button, ButtonLink } from "../ui";

/** Adding and taking off, each behind a question, for both boxes. */
function useFeatured() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const toast = useToast();
  const [ask, setAsk] = useState<{ what: "add" | "off"; song: FeaturedSong } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({ queryKey: featuredKeys.mine(uid), queryFn: fetchFeaturedMine, enabled: Boolean(user), retry: false, staleTime: 30_000 });
  const mine = q.data;
  const go = useMutation({
    mutationFn: (a: { what: "add" | "off"; song: FeaturedSong }) => (a.what === "add" ? addToFeatured : takeOffFeatured)(a.song.song_id),
    onSuccess: async (next, a) => {
      qc.setQueryData(featuredKeys.mine(uid), next);
      setAsk(null);
      toast.success(a.what === "add" ? "It's on ONUS Featured. It comes up after the songs already lined up." : "Taken off ONUS Featured.");
      await Promise.all([qc.invalidateQueries({ queryKey: radioKeys.lineup }), qc.invalidateQueries({ queryKey: radioKeys.now }), qc.invalidateQueries({ queryKey: radioKeys.channelNow(FEATURED_CHANNEL_ID) })]);
    },
    onError: (err) => {
      setError(friendlyError(err));
      // Another tab or phone may have used the month: show where things really stand.
      void q.refetch();
    },
  });
  const open = (what: "add" | "off", song: FeaturedSong) => {
    setError(null);
    setAsk({ what, song });
  };
  const month = mine ? monthName(mine.month) : "";
  const nextDay = mine ? opensOn(mine.next_month) : "";
  const thisMonths = ask?.what === "off" && mine?.this_month?.song_id === ask.song.song_id;
  const dialog = (
    <ConfirmDialog
      open={ask !== null}
      onClose={() => setAsk(null)}
      onConfirm={() => ask && go.mutate(ask)}
      title={ask?.what === "off" ? `Take "${ask.song.title}" off ONUS Featured?` : `Make "${ask?.song.title ?? ""}" your ${month} song?`}
      description={
        ask?.what === "off"
          ? thisMonths && mine?.used
            ? `It stays on ONUS and your other stations. It still counts as your ${month} song, so your next one opens ${nextDay}.`
            : "It stays on ONUS and your other stations. Adding it back would use a month's song."
          : `This is your one song for ${month}, and you can't swap it. Your next one opens ${nextDay}.`
      }
      confirmLabel={ask?.what === "off" ? "Take it off" : `Add my ${month} song`}
      danger={ask?.what === "off"}
      loading={go.isPending}
      error={error}
    />
  );
  return { user, q, mine, open, dialog, month, nextDay };
}

/** The calendar leaf: the month, and the one place on it. */
function Leaf({ mine, song }: { mine: FeaturedMine; song: FeaturedSong | null }) {
  return (
    <div className="featured-leaf" data-used={mine.used || undefined} aria-hidden>
      <span className="featured-leaf-month">{monthName(mine.month, "short")}</span>
      <span className="featured-leaf-slot" data-cover={song ? "" : undefined}>{song ? <SongCoverPlate song={{ id: song.song_id, cover_url: song.cover_url }} title={song.title} className="w-full" /> : mine.used ? "Used" : "1 song"}</span>
    </div>
  );
}

/** Pick one of your songs for this month, or see the one you picked. */
export function FeaturedPanel({ open, onSend }: { open: boolean; onSend: () => void }) {
  const f = useFeatured();
  const selectId = useId();
  const [picked, setPicked] = useState("");
  const { mine } = f;
  // A link to this box can arrive before the box does: the station list has to answer first.
  const heading = useRef<HTMLHeadingElement>(null);
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (hash === "#featured-h") heading.current?.scrollIntoView({ block: "start" });
  }, [hash]);
  const song = mine?.can_add.find((s) => s.song_id === picked) ?? null;
  const current = mine?.on_station.find((s) => s.song_id === mine.this_month?.song_id) ?? null;
  const earlier = mine?.on_station.filter((s) => s !== current) ?? [];

  let body: ReactNode;
  if (!f.user)
    body = (
      <>
        <p className="mt-1 max-w-prose text-fg-soft">Every artist gets one song a month here. Sign in to add yours.</p>
        <ButtonLink to={`/auth?next=${encodeURIComponent(`${pathname}?ch=${FEATURED_CHANNEL_ID}#featured-h`)}`} className="mt-4">
          Sign in to add a song
        </ButtonLink>
      </>
    );
  else if (f.q.isPending) body = <div className="skeleton mt-3 h-11 w-full max-w-sm" aria-busy="true" />;
  else if (!mine)
    body = (
      <>
        <p role="alert" className="mt-1 text-fg-soft">
          {friendlyError(f.q.error)}
        </p>
        <Button variant="secondary" size="sm" className="mt-3" onClick={() => void f.q.refetch()}>
          Try again
        </Button>
      </>
    );
  else if (mine.used)
    body = (
      <>
        <p className="mt-1 max-w-prose text-fg-soft [overflow-wrap:anywhere]">
          {monthLine(mine)} Your next one opens <strong className="text-fg">{f.nextDay}</strong>.
        </p>
        {current && !current.playing && <NotPlaying id={current.song_id} />}
        {current && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <ButtonLink to={`/songs/${current.song_id}`} variant="secondary" size="sm">
              Song page
            </ButtonLink>
            <Button variant="ghost" size="sm" onClick={() => f.open("off", current)}>
              Take it off
            </Button>
          </div>
        )}
      </>
    );
  else if (!mine.can_add.length)
    body = (
      <>
        <p className="mt-1 max-w-prose text-fg-soft">Your {f.month} song is open. It needs a song with its audio file on ONUS, so send one to the radio first.</p>
        <Button className="mt-4" onClick={onSend}>
          Send a song
        </Button>
      </>
    );
  else
    body = (
      <>
        <p className="mt-1 max-w-prose text-fg-soft">
          Pick the one you want everyone to hear. It plays here until you take it off, and your next one opens {f.nextDay}.
        </p>
        <div className="mt-4 flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <label htmlFor={selectId} className="field-label">
              Your {f.month} song
            </label>
            <select id={selectId} className="input h-11 w-full py-0" value={song ? picked : ""} onChange={(e) => setPicked(e.target.value)}>
              <option value="">Pick a song</option>
              {mine.can_add.map((s) => (
                <option key={s.song_id} value={s.song_id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
          <Button disabled={!song} onClick={() => song && f.open("add", song)}>
            Add my {f.month} song
          </Button>
        </div>
        <p className="mt-2 text-xs text-fg-muted">Only songs with an audio file on ONUS are listed.</p>
      </>
    );

  return (
    <section aria-labelledby="featured-h" data-testid="featured-panel" className="featured-panel mt-5 rounded-cut-sm border-[1.5px] border-paper/50 bg-ink-900 p-5 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7">
        {mine && <Leaf mine={mine} song={mine.used ? current : song} />}
        <div className="min-w-0 flex-1">
          <h2 ref={heading} id="featured-h" tabIndex={-1} className="scroll-mt-28 focus:outline-none text-xl font-[800] leading-tight">
            {!open ? "ONUS Featured opens with its first song" : mine?.used ? `You're in for ${f.month}` : "One song a month, and you choose it"}
          </h2>
          {body}
        </div>
      </div>
      {mine && earlier.length > 0 && (
        <div className="mt-5 border-t border-ink-600 pt-4">
          <h3 className="label">Your earlier months</h3>
          <ul className="mt-2 divide-y divide-ink-600">
            {earlier.map((s) => (
              <li key={s.song_id} className="flex items-center gap-3 py-2">
                <span className="w-10 shrink-0 font-mono text-xs uppercase text-fg-muted">{monthName(s.month, "short")}</span>
                <Link to={`/songs/${s.song_id}`} className="link line-clamp-2 min-w-0 flex-1 font-semibold">
                  {s.title}
                </Link>
                {!s.playing && <span className="text-xs text-warn">Not playing</span>}
                <Button variant="ghost" size="sm" onClick={() => f.open("off", s)} aria-label={`Take ${s.title} off ONUS Featured`}>
                  Take off
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {f.dialog}
    </section>
  );
}

function NotPlaying({ id }: { id: string }) {
  return (
    <p className="mt-2 text-sm text-warn">
      It isn't playing right now, because its audio file is off the radio.{" "}
      <Link to={`/songs/${id}#song-file`} className="link">
        Check its file
      </Link>
    </p>
  );
}

/** The owner's box on a song's page. Says nothing while it loads or when the station is not there. */
export function FeaturedSongPanel({ songId }: { songId: string }) {
  const f = useFeatured();
  const { mine } = f;
  if (!mine) return null;
  const on = mine.on_station.find((s) => s.song_id === songId);
  const song = mine.can_add.find((s) => s.song_id === songId);
  const station = (
    <Link to={`/radio?ch=${FEATURED_CHANNEL_ID}`} className="link">
      ONUS Featured
    </Link>
  );
  return (
    <section aria-labelledby="featured-song-h" data-testid="featured-song" className="card space-y-3 p-5 sm:p-6">
      <h2 id="featured-song-h" className="flex items-center gap-2 text-lg font-[750]">
        <CalendarHeart className="h-5 w-5 text-accent-text" aria-hidden /> Your song of the month
      </h2>
      {on ? (
        <>
          <p className="text-sm text-fg-soft">
            <strong className="text-fg">This is your {monthName(on.month)} song.</strong> It plays on {station} until you take it off.
          </p>
          {!on.playing && <NotPlaying id={songId} />}
          <Button variant="secondary" size="sm" onClick={() => f.open("off", on)}>
            Take it off
          </Button>
        </>
      ) : mine.used ? (
        <p className="text-sm text-fg-muted [overflow-wrap:anywhere]">
          {monthLine(mine)} Your next one on {station} opens {f.nextDay}.
        </p>
      ) : song ? (
        <>
          <p className="text-sm text-fg-muted">
            Every artist gets one song a month on {station}. Your {f.month} song is still open.
          </p>
          <Button size="sm" onClick={() => f.open("add", song)}>
            Make this my {f.month} song
          </Button>
        </>
      ) : (
        <p className="text-sm text-fg-muted">Your {f.month} song on {station} is still open. This one needs its audio file on the radio first, so add the file above.</p>
      )}
      {f.dialog}
    </section>
  );
}
