/**
 * A slim bar at the bottom of the screen that keeps ONUS Radio in reach on every page but
 * /radio itself. It shows once the listener has tuned in, stays while paused (so they can play again),
 * and goes away when they close it. A spacer the same height sits at the end of the page, so the bar
 * never covers the footer or the last thing on a page.
 */
import { Link, useLocation } from "react-router-dom";
import { Pause, Play, Radio as RadioIcon, X } from "lucide-react";
import { SongCoverPlate } from "../CoverPlate";
import { LogoMark } from "../Logo";
import { cx } from "../ui";
import { useEmbedPlayer } from "../../lib/embedPlayer";
import { useRadioPlayer } from "./RadioPlayerProvider";
import { VolumeControl } from "./VolumeControl";
import { showMiniPlayer } from "./radioNow";
import { MadeTags } from "../MadeTags";
import { Signal } from "../Signal";
import { SleepButton } from "../SleepTimer";
import { useSleep } from "../../lib/sleepTimer";

/** Bar height without the phone's safe area: 4.5rem on phones, 4rem from sm. */
const BAR_H = "h-[4.5rem] sm:h-16";

export function MiniPlayer() {
  const { pathname } = useLocation();
  const p = useRadioPlayer();
  const bar = useEmbedPlayer();
  const sleep = useSleep();
  const song = bar?.embed ?? bar?.file;
  // One bar at a time: a song has the place (EmbedPlayer.tsx).
  if (song || !showMiniPlayer(p.engaged, pathname)) return null;

  // What is on, with links when it is an ONUS song or member.
  let songId: string | null = null;
  let title: string;
  let handle: string | null = null;
  let credit: string | null = null;
  if (p.useStream) {
    songId = p.showing?.song_id ?? null;
    title = p.info.title ?? "The ONUS stream";
    handle = p.showing?.handle ?? null;
    credit = handle ? null : (p.showing?.artist ?? null);
  } else if (p.song) {
    songId = p.song.track.song_id ?? null;
    title = p.song.track.title;
    handle = p.song.track.handle ?? null;
  } else {
    title = p.channelName;
  }
  const offAir = !p.useStream && !(p.sync?.now.on_air && p.cur);
  const hostBreak = !p.useStream && p.cur?.kind === "host";
  const failed = !p.useStream && p.failedId !== null && p.failedId === p.cur?.id;
  const state = p.blocked
    ? "Press play to start the sound"
    : !p.tunedIn
      ? "Paused"
      : offAir
        ? "Off air"
        : failed
          ? "This song did not load"
          : hostBreak
            ? "On the mic, then this song"
            : p.useStream
              ? "Live stream"
              : "Live";
  const live = p.tunedIn && !offAir;
  const sleeping = p.tunedIn && sleep.on;
  const announce = p.tunedIn && songId ? `Now playing on ${p.channelName}: ${title}${handle ? ` by @${handle}` : ""}` : "";

  return (
    <>
      {/* Room at the end of the page for the bar, so nothing is hidden under it. */}
      <div aria-hidden className={cx(BAR_H, "box-content pb-[env(safe-area-inset-bottom)]")} />
      <section
        aria-label="Radio player"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-600 bg-ink-950/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(0_0_0/0.45)] backdrop-blur moving:animate-pop-in"
      >
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
        {p.measured && <Signal get={p.sound} hang line={2} pitch={5} className="pointer-events-none absolute inset-x-0 top-0 h-[7px]" />}
        <div className={cx("container-onus relative flex items-center gap-3", BAR_H)}>
          {songId ? (
            <SongCoverPlate song={{ id: songId, cover_url: p.cover }} title={title} className="w-11" />
          ) : (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-cut-sm bg-ink-850" aria-hidden>
              <LogoMark size={26} />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <p className={cx("flex items-center gap-1.5 font-mono text-[0.7rem] font-semibold uppercase tracking-wide", p.blocked || failed ? "text-warn" : live ? "text-flare-text" : "text-fg-muted")}>
              <span className={cx("inline-block h-2 w-2 shrink-0 rounded-full", live ? "bg-flare moving:animate-pulse" : "bg-ink-500")} aria-hidden />
              {/* A phone has no room for the moon here (it is on the Radio page), so the bar says when it stops. */}
              {sleeping && <span className="truncate text-accent-text sm:hidden">Stops {sleep.text}</span>}
              <span className={cx("truncate", sleeping && "hidden sm:inline")}>
                {state}
                <span className="text-fg-muted"> · {p.channelName}</span>
              </span>
            </p>
            <p className="truncate text-sm font-semibold leading-snug">
              {songId ? (
                <Link to={`/songs/${songId}`} className="hover:text-accent-text hover:underline">
                  {title}
                </Link>
              ) : (
                title
              )}
              {songId ? <MadeTags id={songId} className="ml-2 align-middle" /> : null}
            </p>
            {(handle || credit) && (
              <p className="truncate font-mono text-xs text-fg-muted">
                {handle ? (
                  <Link to={`/u/${handle}`} className="hover:text-fg hover:underline">
                    @{handle}
                  </Link>
                ) : (
                  credit
                )}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={p.tunedIn ? p.pause : p.resume}
            aria-label={p.tunedIn ? "Pause the radio" : "Play the radio"}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-accent-fg transition-colors hover:bg-riso-acid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
          >
            {p.tunedIn ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5 translate-x-px" aria-hidden />}
          </button>

          <VolumeControl value={p.volume} onChange={p.changeVolume} className="hidden lg:flex" sliderClassName="w-24" />

          <SleepButton className="hidden sm:inline-flex" />

          <Link
            to="/radio"
            className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-sm px-2 font-mono text-xs font-semibold uppercase text-fg-soft hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring sm:px-2.5"
          >
            <RadioIcon className="h-4 w-4" aria-hidden />
            <span className="sr-only sm:not-sr-only">Open radio</span>
          </Link>

          <button
            type="button"
            onClick={p.stop}
            aria-label="Stop the radio and close the player"
            className="-mr-1.5 inline-flex h-11 w-9 shrink-0 items-center justify-center rounded-sm text-fg-muted hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </section>
    </>
  );
}
