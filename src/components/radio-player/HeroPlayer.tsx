/**
 * The live radio card at the top of the home page. A view onto the site-wide player (RadioPlayerProvider),
 * like the Radio page and the mini player: no audio of its own. While it is on screen it asks the player
 * to load and tick (watch), so it shows what is on air before anyone presses play.
 *
 * Before the station answers (and on the server) it shows the station name and a working Tune in
 * button, so the card is never stuck loading.
 */
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Pause, Play } from "lucide-react";
import { CoverPlate, SongCoverPlate } from "../CoverPlate";
import { ListeningTape } from "../OnAir";
import { PrintCover, Signal } from "../Signal";
import { cx } from "../ui";
import { useRadioPlayer } from "./RadioPlayerProvider";
import { VolumeControl } from "./VolumeControl";
import { heroOffAir, heroStatus } from "./heroStatus";
import { MadeTags } from "../MadeTags";

export function HeroPlayer({ className }: { className?: string }) {
  const p = useRadioPlayer();
  const { watch } = p;
  useEffect(() => watch(), [watch]);

  // What is on, the same way the mini player reads it.
  let songId: string | null = null;
  let title: string | null = null;
  let handle: string | null = null;
  let credit: string | null = null;
  if (p.useStream) {
    songId = p.showing?.song_id ?? null;
    title = p.info.title ?? null;
    handle = p.showing?.handle ?? null;
    credit = handle ? null : (p.showing?.artist ?? null);
  } else if (p.song) {
    songId = p.song.track.song_id ?? null;
    title = p.song.track.title;
    handle = p.song.track.handle ?? null;
  }
  const where = {
    useStream: p.useStream,
    clockAnswered: p.nowQuery.isSuccess,
    clockOnAir: Boolean(p.sync?.now.on_air && p.cur),
    hostBreak: p.cur?.kind === "host",
  };
  const status = heroStatus(where);
  const offAir = heroOffAir(where);
  const live = p.tunedIn && !offAir;
  const block = p.block?.name ?? null;

  return (
    <section aria-labelledby="hero-radio-h" className={cx("relative rounded-cut border border-ink-600 bg-ink-900 p-4 sm:p-6", className)}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-label font-semibold uppercase">
        <span className={cx("inline-block h-2 w-2 shrink-0 rounded-full", offAir ? "bg-ink-500" : "bg-flare moving:animate-pulse")} aria-hidden />
        <span className={offAir ? "text-fg-muted" : "text-flare-text"}>{status}</span>
        <span className="text-fg-muted">
          / {p.channelName}
          {block && block !== p.channelName ? ` / ${block}` : ""}
        </span>
      </p>

      <div className="mt-4 flex items-center gap-4 sm:gap-5">
        {songId ? (
          <PrintCover get={p.sound} className="w-24 sm:w-32">
            <SongCoverPlate song={{ id: songId, cover_url: p.cover }} title={title ?? undefined} className="w-full">
              {live && <ListeningTape className="absolute -left-2 -top-3 z-10" />}
            </SongCoverPlate>
          </PrintCover>
        ) : (
          <CoverPlate seed="onus-radio" className="w-24 sm:w-32" />
        )}
        <div className="min-w-0 flex-1">
          <h2 id="hero-radio-h" className="text-xl font-extrabold normal-case leading-tight [overflow-wrap:anywhere] sm:text-2xl">
            {songId && title ? (
              <Link to={`/songs/${songId}`} className="hover:text-accent-text hover:underline">
                {title}
              </Link>
            ) : offAir ? (
              `${p.channelName} is quiet right now`
            ) : (
              (title ?? "ONUS Radio")
            )}
          </h2>
          {songId ? <MadeTags id={songId} className="sr-only" /> : null}
          {handle ? (
            <p className="mt-1 truncate font-mono text-sm text-fg-muted">
              by{" "}
              <Link to={`/u/${handle}`} className="link text-fg-soft">
                @{handle}
              </Link>
            </p>
          ) : credit ? (
            <p className="mt-1 truncate font-mono text-sm text-fg-muted">{credit}</p>
          ) : (
            <p className="mt-1 text-sm text-fg-muted">{offAir ? "Send a song and it goes on the air for everyone." : "Songs sent in by the people who made them."}</p>
          )}
        </div>
      </div>
      {p.measured && <Signal get={p.sound} line={3} className="mt-4 h-[33px]" />}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={p.tunedIn ? p.pause : p.resume}
          className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-cut-sm bg-paper px-6 text-base font-bold text-accent-fg transition-colors hover:bg-riso-acid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-900 sm:flex-none"
        >
          {p.tunedIn ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5 translate-x-px" aria-hidden />}
          {p.tunedIn ? "Pause" : "Tune in"}
        </button>
        <VolumeControl value={p.volume} onChange={p.changeVolume} className="hidden sm:flex" sliderClassName="w-28" />
        <Link to="/radio" className="ml-auto inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
          Channels and schedule <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      {p.blocked && (
        <p role="status" className="mt-3 text-sm text-warn">
          Your browser stopped the sound before it started. Press Tune in again.
        </p>
      )}
    </section>
  );
}
