/** /year: one person's year on ONUS, and a card of it to share. */
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Download, Share2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { SongCoverPlate } from "../components/CoverPlate";
import { MadeTags } from "../components/MadeTags";
import { ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink } from "../components/ui";
import { useDisplayPrefs } from "../lib/displayPrefs";
import { fetchYear, type Year } from "../lib/features/year";
import { download, flyerFilename, shareOrDownload } from "../lib/flyer";
import { canKeepFiles, savedPlace } from "../lib/keepFiles";
import { renderYear } from "../lib/yearArt";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" });

export default function YearPage() {
  const { user, profile } = useAuth();
  const [params] = useSearchParams();
  const asked = Number(params.get("y"));
  const year = asked >= 2025 && asked <= 2100 ? asked : new Date().getFullYear();
  const q = useQuery({ queryKey: ["year", user?.id ?? "", year], queryFn: () => fetchYear(year), enabled: Boolean(user), staleTime: 5 * 60_000 });
  if (q.isLoading || !profile) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  return q.data ? <Mine y={q.data} handle={profile.handle} /> : null;
}

function Mine({ y, handle }: { y: Year; handle: string }) {
  const h = y.heard;
  const most = Math.max(1, ...(h?.months ?? []));
  const made = [
    [y.made.songs, y.made.songs === 1 ? "song put up" : "songs put up"],
    [y.made.likes, y.made.likes === 1 ? "like on your songs" : "likes on your songs"],
    [y.made.followers, y.made.followers === 1 ? "new follower" : "new followers"],
    [y.made.comments, y.made.comments === 1 ? "comment written" : "comments written"],
  ] as const;
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Only you can see this" title={`Your ${y.year} in ONUS`} description={h ? `What you heard since ${day(h.since)}, and what you made.` : "What you made, and what you heard once your listening history is on."} />
      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-12">
          {h ? (
            <>
              <section aria-label="What you heard">
                <p className="font-display text-6xl font-[850] leading-none tabular-nums text-accent-text sm:text-8xl" data-testid="year-minutes">
                  {h.minutes.toLocaleString()}
                </p>
                <p className="mt-2 text-xl font-[750]">minutes of music</p>
                <p className="mt-2 text-fg-soft">
                  {h.songs} {h.songs === 1 ? "song" : "songs"} by {h.artists} {h.artists === 1 ? "artist" : "artists"} on {h.days} {h.days === 1 ? "day" : "days"}.
                  {h.channel && ` ${h.channel} was your channel.`}
                  {h.best_day && ` ${day(h.best_day.day)} was your longest day, ${h.best_day.minutes} minutes.`}
                </p>
                <ol className="mt-6 flex h-28 items-end gap-1.5" aria-label="Minutes by month">
                  {h.months.map((n, i) => (
                    <li key={i} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1 text-center" aria-label={`${MONTHS[i]}: ${n} minutes`}>
                      <span className="block w-full rounded-t-sm bg-accent" style={{ height: `${Math.max(n ? 4 : 0, (n / most) * 100)}%` }} aria-hidden />
                      <span className="font-mono text-xs text-fg-muted" aria-hidden>
                        {MONTHS[i]}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
              {h.top_songs && (
                <section aria-labelledby="ts-h">
                  <h2 id="ts-h" className="text-xl font-[750]">
                    Most heard
                  </h2>
                  <ol className="mt-4 divide-y divide-ink-600 border-y border-ink-600">
                    {h.top_songs.map((s, i) => (
                      <li key={s.id} className="flex items-center gap-3 py-3">
                        <span className="w-6 shrink-0 text-center font-mono text-sm font-semibold text-fg-muted">{i + 1}</span>
                        <SongCoverPlate song={s} title={s.title} tags={false} className="w-12 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <Link to={`/songs/${s.id}`} className="block truncate font-semibold hover:underline">
                            {s.title}
                          </Link>
                          <Link to={`/u/${s.handle}`} className="block truncate font-mono text-xs text-fg-muted hover:underline">
                            @{s.handle}
                          </Link>
                          <MadeTags id={s.id} song={s} />
                        </div>
                        <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">{s.minutes} min</span>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {h.top_artists && (
                <section aria-labelledby="ta-h">
                  <h2 id="ta-h" className="text-xl font-[750]">
                    Your artists
                  </h2>
                  <ol className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
                    {h.top_artists.map((a) => (
                      <li key={a.handle}>
                        <Link to={`/u/${a.handle}`} className="font-display text-2xl font-[800] hover:underline">
                          {a.name}
                        </Link>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
            </>
          ) : (
            <section className="card p-6" aria-label="What you heard">
              <p className="text-lg font-[750]">{y.on_since ? "Nothing heard yet" : "ONUS doesn't know what you heard"}</p>
              <p className="mt-1 text-fg-soft">
                {y.on_since ? "Your listening history is on. Play something, and it shows up here." : "Turn on your listening history and next year's card has your songs, artists and minutes. Only you can see it, and you can delete it any time."}
              </p>
              <ButtonLink to={y.on_since ? "/radio" : "/settings#listening-history"} className="mt-4">
                {y.on_since ? "Tune in" : "Open the setting"}
              </ButtonLink>
            </section>
          )}
          <section aria-labelledby="made-h">
            <h2 id="made-h" className="text-xl font-[750]">
              What you made
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {made.map(([n, words]) => (
                <div key={words} className="card flex flex-col-reverse p-4">
                  <dt className="text-sm text-fg-muted">{words}</dt>
                  <dd className="font-display text-3xl font-[800] tabular-nums">{n.toLocaleString()}</dd>
                </div>
              ))}
            </dl>
            {y.made.top && (
              <p className="mt-4 text-fg-soft">
                <Link to={`/songs/${y.made.top.id}`} className="link">
                  {y.made.top.title}
                </Link>{" "}
                got the most likes, {y.made.top.likes}.
              </p>
            )}
          </section>
        </div>
        {(h || y.made.songs > 0) && <Card y={y} handle={handle} />}
      </div>
    </div>
  );
}

function Card({ y, handle }: { y: Year; handle: string }) {
  const [prefs] = useDisplayPrefs();
  const toast = useToast();
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let here = true;
    renderYear(y, handle, prefs.simple).then(
      (blob) => here && setCard({ blob, url: URL.createObjectURL(blob) }),
      () => here && setFailed(true),
    );
    return () => {
      here = false;
    };
  }, [y, handle, prefs.simple]);
  useEffect(() => () => void (card && URL.revokeObjectURL(card.url)), [card]);
  const name = flyerFilename(`${handle} ${y.year}`, "year");
  const hand = async (way: "save" | "share") => {
    if (!card || busy) return;
    setBusy(true);
    try {
      const how = way === "save" ? await Promise.resolve(download(card.blob, name)).then(() => "downloaded") : await shareOrDownload(card.blob, name, `My ${y.year} in ONUS`, "https://onus.social");
      if (how === "downloaded") toast.success(`Card saved. ${savedPlace()}`);
    } catch {
      toast.error("The card could not be saved. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="card-h" className="min-w-0">
      <h2 id="card-h" className="text-xl font-[750]">
        Your card
      </h2>
      {failed ? (
        <p className="mt-3 text-sm text-warn">The card could not be drawn here. Try another browser.</p>
      ) : card ? (
        <img src={card.url} alt={`Your ${y.year} in ONUS as a card`} width={1080} height={1350} className="mt-4 h-auto w-full max-w-sm border border-ink-600" data-testid="year-card" />
      ) : (
        <div className="skeleton mt-4 aspect-[4/5] w-full max-w-sm" aria-busy="true" />
      )}
      {canKeepFiles() ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button disabled={!card} loading={busy} onClick={() => void hand("share")}>
            <Share2 className="h-4 w-4" aria-hidden /> Share
          </Button>
          <Button variant="secondary" disabled={!card || busy} onClick={() => void hand("save")}>
            <Download className="h-4 w-4" aria-hidden /> Save
          </Button>
        </div>
      ) : (
        <p className="mt-4 text-sm text-fg-soft">This version of the app can't save pictures. Open this page in your phone's browser to share the card.</p>
      )}
    </section>
  );
}
