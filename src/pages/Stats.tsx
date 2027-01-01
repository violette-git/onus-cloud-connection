/** /stats: an artist's own songs in numbers. Only they can open it, and small listening counts are never given as a number. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BarChart3 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { CoverPlate } from "../components/CoverPlate";
import { OnTrending } from "../components/OnTrending";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { ButtonLink, cx } from "../components/ui";
import { countText, dayBars, fetchStats, type Stats as Numbers } from "../lib/features/artistTools";
import { safeCoverUrl } from "../lib/cover";

const RANGES = [7, 30, 90] as const;

export default function StatsPage() {
  const { user } = useAuth();
  const [days, setDays] = useState<number>(30);
  const q = useQuery({ queryKey: ["my-stats", user?.id, days], enabled: Boolean(user), queryFn: () => fetchStats(days), staleTime: 60_000, placeholderData: (old) => old });
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Only you see this" title="Your numbers" description="How your songs are doing on ONUS." />
      <div role="group" aria-label="How far back" className="mt-8 inline-flex rounded border-[1.5px] border-line">
        {RANGES.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={cx("min-h-[44px] px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring", days === d ? "bg-paper text-ink-950" : "text-fg-soft hover:text-fg")}
          >
            {d} days
          </button>
        ))}
      </div>
      <div className="mt-8">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data ? (
          <SkeletonCards count={3} />
        ) : q.data.songs_total === 0 ? (
          <EmptyState icon={<BarChart3 className="h-5 w-5" aria-hidden />} title="Add a song first" body="Your numbers start with your first song." action={<ButtonLink to="/songs/new">Add a song</ButtonLink>} />
        ) : (
          <Board s={q.data} />
        )}
      </div>
    </div>
  );
}

function Board({ s }: { s: Numbers }) {
  const bars = dayBars(s.by_day);
  const tiles: Array<[string, number, string]> = [
    ["Plays", s.plays, "on ONUS and in the ONUS player on other websites"],
    ["Heard on the radio", s.radio, "listeners who were tuned in when a song of yours was on"],
    ["Spins on the radio", s.aired, s.days > 30 ? "in the last 30 days" : "times a station played you"],
    ["Likes", s.likes, ""],
    ["Comments", s.comments, "from other people"],
    ["Added to playlists", s.kept, "by other people"],
    ["New followers", s.followers, ""],
  ];
  const where = [
    ["On ONUS", s.where.onus],
    ["Other websites", s.where.sites],
    ["In Suno's player on ONUS", s.where.other],
  ] as const;
  return (
    <div className="space-y-10">
      <section className="card p-5 sm:p-6" aria-labelledby="plays-h">
        <h2 id="plays-h" className="text-lg font-[750]">
          Plays, last {s.days} days
        </h2>
        <p className="mt-1 text-4xl font-extrabold tabular-nums">{countText(s.plays)}</p>
        <ol className="mt-5 flex h-36 items-end gap-[3px]" data-testid="bars">
          {bars.map((b, i) => (
            <li key={i} className="flex h-full min-w-0 flex-1 items-end" title={`${b.label}: ${b.text}`}>
              <span className={cx("block w-full rounded-t-[2px]", b.height > 0 ? "bg-accent" : "bg-ink-600")} style={{ height: b.height > 0 ? `${Math.max(3, b.height * 100)}%` : "2px" }} aria-hidden />
              <span className="sr-only">
                {b.label}: {b.text}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-2 flex justify-between font-mono text-xs text-fg-subtle" aria-hidden>
          <span>{bars[0]?.label}</span>
          <span>{bars.length > 1 ? bars[bars.length - 1]?.label : ""}</span>
        </p>
      </section>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-ink-600 bg-ink-600 sm:grid-cols-3">
        {tiles.slice(1).map(([name, n, note]) => (
          <div key={name} className="flex flex-col bg-ink-900 p-4 sm:p-5">
            <dt className="text-sm font-semibold text-fg-soft">{name}</dt>
            <dd className="order-first text-2xl font-extrabold tabular-nums">{countText(n)}</dd>
            {note && <dd className="mt-1 text-xs text-fg-subtle">{note}</dd>}
          </div>
        ))}
      </dl>
      <OnTrending />
      <section aria-labelledby="where-h">
        <h2 id="where-h" className="text-lg font-[750]">
          Where they were played
        </h2>
        <ul className="mt-3 divide-y divide-ink-600 border-y border-ink-600">
          {where.map(([name, n]) => (
            <li key={name} className="flex justify-between gap-4 py-3 text-sm">
              <span>{name}</span>
              <span className="font-mono tabular-nums">{countText(n)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="songs-h">
        <h2 id="songs-h" className="text-lg font-[750]">
          Song by song
        </h2>
        {s.songs.length === 0 ? (
          <p className="mt-3 text-sm text-fg-muted">Nothing in these {s.days} days. Try 90 days, or share a song.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {s.songs.map((x) => (
              <li key={x.id} className="card flex items-center gap-4 p-3 sm:p-4">
                <CoverPlate seed={x.id} title={x.title} coverUrl={safeCoverUrl(x.cover_url)} className="h-12 w-12 shrink-0" />
                <div className="min-w-0 flex-1">
                  <Link to={`/songs/${x.id}`} className="block truncate font-semibold hover:underline">
                    {x.title}
                  </Link>
                  <p className="mt-0.5 text-sm text-fg-muted">
                    {[`${countText(x.plays)} ${x.plays === 1 ? "play" : "plays"}`, x.aired ? `${x.aired} radio ${x.aired === 1 ? "spin" : "spins"}` : "", x.likes ? `${x.likes} ${x.likes === 1 ? "like" : "likes"}` : "", x.comments ? `${x.comments} ${x.comments === 1 ? "comment" : "comments"}` : "", x.kept ? `on ${x.kept} ${x.kept === 1 ? "playlist" : "playlists"}` : ""].filter(Boolean).join(", ")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-sm text-fg-subtle">Between one and four listens show as "a few", so nobody's listening can be guessed. Plays by people who turned off usage counts are not in here.</p>
    </div>
  );
}
