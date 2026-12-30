/** Your numbers, the trending part: where your songs stand and what brings them their points. Only you see it, and only in totals. */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { fetchMyChart } from "../lib/features/artistTools";
import { liftLine, partWord, standLine, type MyChartSong } from "../lib/trending";
import { safeCoverUrl } from "../lib/cover";
import { CoverPlate } from "./CoverPlate";
import { GuideLink } from "./GuideLink";
import { TrendTags } from "./TrendTags";

export function OnTrending() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ["my-chart", user?.id], enabled: Boolean(user), queryFn: fetchMyChart, staleTime: 60_000, retry: 1 });
  if (!q.data) return null;
  return (
    <section aria-labelledby="trend-h">
      <h2 id="trend-h" className="text-lg font-[750]">
        On trending, and why
      </h2>
      {q.data.songs.length === 0 ? (
        <p className="mt-2 max-w-prose text-sm text-fg-muted">None of your songs has points right now. Any song can still get there, however old it is.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {q.data.songs.map((s) => (
            <SongRow key={s.id} s={s} need={q.data.need} />
          ))}
        </ul>
      )}
      <p className="mt-3 max-w-prose text-sm text-fg-subtle">Shares are rounded, and nobody is named, so you can't tell who listened.</p>
      <GuideLink to="how-trending-works" className="mt-1">
        How trending works
      </GuideLink>
    </section>
  );
}

function SongRow({ s, need }: { s: MyChartSong; need: number }) {
  const up = s.parts.filter((p) => p.share > 0 && partWord(p.k));
  const down = s.parts.some((p) => p.share < 0);
  const lifts = liftLine(s.lifts);
  return (
    <li className="card p-3 sm:p-4">
      <div className="flex items-start gap-3 sm:gap-4">
        <CoverPlate seed={s.id} title={s.title} coverUrl={safeCoverUrl(s.cover_url)} className="h-12 w-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <Link to={`/songs/${s.id}`} className="block truncate font-semibold hover:underline">
            {s.title}
          </Link>
          <p className="mt-0.5 text-sm text-fg-muted">
            {standLine(s, need)}
            {s.crew.length > 0 && ` With ${s.crew.map((h) => `@${h}`).join(" and ")}.`}
          </p>
          <TrendTags tags={s.tags} host={s.host} className="mt-1.5" />
        </div>
        {s.rank !== null && (
          <span className="shrink-0 font-display text-3xl font-extrabold leading-none stretch-62 tabular-nums">
            <span className="sr-only">Number </span>
            {s.rank}
          </span>
        )}
      </div>
      {s.by_day.length > 1 && <Places days={s.by_day} />}
      {up.length > 0 && (
        <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          {up.map((p) => (
            <li key={p.k}>
              <span className="flex justify-between gap-3">
                <span className="min-w-0 text-fg-soft">{partWord(p.k)}</span>
                <span className="font-mono tabular-nums">{p.share}%</span>
              </span>
              <span className="mt-1 block h-[3px] bg-ink-700" aria-hidden>
                <span className="block h-full bg-accent" style={{ width: `${Math.min(100, p.share)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {(lifts || down) && <p className="mt-3 text-sm text-fg-muted">{[down ? "Dislikes took some off." : "", lifts].filter(Boolean).join(" ")}</p>}
    </li>
  );
}

/** The song's place on each day it charted in the last month, highest on top. */
function Places({ days }: { days: MyChartSong["by_day"] }) {
  const worst = Math.max(...days.map((d) => d.rank), 5);
  return (
    <ol className="mt-3 flex h-12 items-end gap-[3px]" aria-label="Its place on each day">
      {days.map((d) => (
        <li key={d.d} className="flex h-full min-w-0 max-w-5 flex-1 items-end" title={`${d.d}: number ${d.rank}`}>
          <span className="block w-full rounded-t-[2px] bg-accent/70" style={{ height: `${Math.max(6, (1 - (d.rank - 1) / worst) * 100)}%` }} aria-hidden />
          <span className="sr-only">
            {d.d}: number {d.rank}
          </span>
        </li>
      ))}
    </ol>
  );
}
