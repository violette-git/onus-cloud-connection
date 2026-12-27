/**
 * Plays songs from one press, in a bar at the bottom that stays from page to page: a song's own file in ONUS's
 * player, or a song without one in its site's own player (Suno's, mostly). It sits above the pages on purpose:
 * a frame that leaves the page goes silent, and one that is moved starts over. The radio's bar gives its place
 * to this one while it is open.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, useLocation } from "react-router-dom";
import { Music2, Pause, Play, X } from "lucide-react";
import { safeCoverUrl } from "../lib/cover";
import { Blender } from "../lib/blend/blender";
import type { EmbedPlay } from "../lib/embedPlay";
import { EmbedPlayerContext, useEmbedPlayer, type EmbedPlayer, type FilePlay } from "../lib/embedPlayer";
import { clockText } from "../lib/features/radio";
import { heardFrom } from "../lib/history";
import { RADIO_MEDIA_ATTR, playLock } from "../lib/playLock";
import { registerSleepTarget } from "../lib/sleepTimer";
import { noteProgress, track } from "../lib/track";
import { useLevels, type Sound } from "../lib/levels/levels";
import { SongCoverPlate } from "./CoverPlate";
import { MadeTags } from "./MadeTags";
import { MomentPeek, MomentTicks, useMomentMarks } from "./MomentMarks";
import { Signal } from "./Signal";
import { SleepButton } from "./SleepTimer";
import { useToast } from "./Toast";

const LOCK_ID = "embed-bar";
const BAR_ID = "song-bar";
const AudioRef = createContext<RefObject<HTMLAudioElement | null> | null>(null);

/** What is heard of a song's own file while the bar plays it, for the visualizer. Null for any other song. */
export function useFileSound(songId: string): (() => Sound | null) | null {
  const audio = useContext(AudioRef);
  const here = useEmbedPlayer()?.file?.songId === songId;
  const levels = useLevels(here ? songId : null);
  // A song that stops to load and comes back is news too.
  const [, look] = useState(0);
  useEffect(() => {
    const a = audio?.current;
    if (!a || !here) return;
    const news = () => look((n) => n + 1);
    a.addEventListener("playing", news);
    return () => a.removeEventListener("playing", news);
  }, [audio, here]);
  const get = useCallback((): Sound | null => {
    const a = audio?.current;
    if (!a || !levels) return null;
    return { levels, t: a.currentTime, p: a.currentTime / (Number.isFinite(a.duration) && a.duration > 0 ? a.duration : levels.seconds), on: !a.paused && a.readyState > 2 };
  }, [audio, levels]);
  return here && levels ? get : null;
}

export function EmbedPlayerProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [embed, setEmbed] = useState<EmbedPlay | null>(null);
  const [file, setFile] = useState<FilePlay | null>(null);
  const [playing, setPlaying] = useState(false);
  const now = useRef<{ embed: EmbedPlay | null; file: FilePlay | null }>({ embed: null, file: null });
  const audio = useRef<HTMLAudioElement | null>(null);
  /** Where to start once the song has opened (seconds). */
  const startAt = useRef(0);
  /** What plays after this one, when a whole list was started. */
  const rest = useRef<FilePlay[]>([]);

  const put = useCallback((e: EmbedPlay | null, f: FilePlay | null) => {
    now.current = { embed: e, file: f };
    setEmbed(e);
    setFile(f);
  }, []);
  // Lets one song of a list run into the next.
  const blender = useRef<Blender | null>(null);
  blender.current ??= new Blender({
    audio: () => audio.current,
    now: () => (now.current.file ? { id: now.current.file.songId, src: now.current.file.audio } : null),
    next: () => (rest.current[0] ? { id: rest.current[0].songId, src: rest.current[0].audio } : null),
    moved: () => {
      const f = rest.current.shift();
      if (!f) return;
      startAt.current = 0;
      put(null, f);
      track("song_play", { song_id: f.songId, props: { player: "file" } });
    },
  });

  const stop = useCallback(() => {
    blender.current?.stop();
    rest.current = [];
    if (!now.current.embed && !now.current.file) return;
    const a = audio.current;
    startAt.current = 0;
    if (now.current.file && a) {
      a.pause();
      a.removeAttribute("src");
      a.load();
    }
    put(null, null);
    setPlaying(false);
    playLock.release(LOCK_ID);
  }, [put]);
  // Another site's player can't be paused from the page, so when anything else starts it goes away. A song's own
  // file goes away for another player here, and only pauses when it is another tab that started.
  useEffect(
    () =>
      playLock.register(LOCK_ID, () => {
        const other = playLock.owner();
        if (now.current.file && (!other || other === LOCK_ID)) audio.current?.pause();
        else stop();
      }),
    [stop],
  );

  // The sleep timer. Another site's player takes no pause and no volume, so that one goes away at the end.
  useEffect(
    () =>
      registerSleepTarget(LOCK_ID, {
        playing: () => Boolean(now.current.embed || (now.current.file && audio.current && !audio.current.paused)),
        song: () => {
          const a = audio.current;
          if (!now.current.file || !a) return null;
          return { key: now.current.file.songId, leftMs: Number.isFinite(a.duration) && a.duration > 0 ? (a.duration - a.currentTime) * 1000 : null };
        },
        level: (v) => {
          if (audio.current) audio.current.volume = v;
        },
        pause: () => (now.current.file ? audio.current?.pause() : stop()),
      }),
    [stop],
  );

  const go = useCallback(() => {
    const a = audio.current;
    if (!a) return;
    playLock.claim(LOCK_ID);
    // Refused by the browser, or no connection: the button goes back to Play, because that is what is true.
    a.play().catch((e: unknown) => {
      setPlaying(false);
      if (now.current.file && (e as Error)?.name === "NotSupportedError") toast.error("That song did not load. Try it again.");
    });
  }, [toast]);
  const play = useCallback(
    (e: EmbedPlay) => {
      if (now.current.embed?.key === e.key) return;
      stop();
      put(e, null);
      playLock.claim(LOCK_ID);
      if (e.songId) track("song_play", { song_id: e.songId, props: { player: e.site === "Suno" ? "suno" : "link" } });
    },
    [put, stop],
  );
  const playFile = useCallback(
    (f: FilePlay, from?: number) => {
      const a = audio.current;
      if (now.current.file?.songId === f.songId) {
        if (from !== undefined && a?.readyState) a.currentTime = from;
        else if (from !== undefined) startAt.current = from;
        return go();
      }
      stop();
      put(null, f);
      startAt.current = from ?? 0;
      if (audio.current) audio.current.src = f.audio;
      go();
      track("song_play", { song_id: f.songId, props: { player: "file" } });
    },
    [go, put, stop],
  );
  const playAll = useCallback(
    ([first, ...more]: FilePlay[]) => {
      if (!first) return;
      playFile(first);
      rest.current = more;
    },
    [playFile],
  );
  // For the listening history: the song in the bar, while it really sounds.
  useEffect(
    () =>
      heardFrom("bar", () => {
        const a = audio.current;
        const f = now.current.file;
        return f && a && !a.paused && a.readyState > 2 && !a.muted && a.volume > 0 ? { song: f.songId, channel: "" } : null;
      }),
    [],
  );
  const toggle = useCallback(() => {
    if (!now.current.file) return;
    if (audio.current?.paused) go();
    else audio.current?.pause();
  }, [go]);
  const where = useCallback(() => {
    const a = audio.current;
    return { at: startAt.current || (a?.currentTime ?? 0), length: a && Number.isFinite(a.duration) ? a.duration : 0 };
  }, []);
  const show = useCallback(() => {
    const bar = document.getElementById(BAR_ID);
    if (!bar) return;
    bar.focus({ preventScroll: true });
    bar.dataset.shown = "";
    window.setTimeout(() => delete bar.dataset.shown, 1600);
  }, []);

  // The lock screen and a headset's button: the same pause, on the same song.
  useEffect(() => {
    if (!file || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    const ms = navigator.mediaSession;
    const cover = safeCoverUrl(file.cover_url);
    ms.metadata = new MediaMetadata({ title: file.title, artist: file.handle ? `@${file.handle}` : "ONUS", artwork: [{ src: cover ?? `${window.location.origin}/icons/icon-512.png`, sizes: "512x512" }] });
    ms.setActionHandler("play", go);
    ms.setActionHandler("pause", () => audio.current?.pause());
    ms.setActionHandler("stop", stop);
    return () => {
      ms.metadata = null;
      for (const a of ["play", "pause", "stop"] as const) ms.setActionHandler(a, null);
    };
  }, [file, go, stop]);
  useEffect(() => {
    if (file && "mediaSession" in navigator) navigator.mediaSession.playbackState = playing ? "playing" : "paused";
  }, [file, playing]);

  const value = useMemo<EmbedPlayer>(() => ({ embed, file, playing, play, playFile, playAll, where, toggle, stop, show }), [embed, file, playing, play, playFile, playAll, where, toggle, stop, show]);
  // Every button reads what this element says about itself, never what a press was meant to do.
  const mark = { [RADIO_MEDIA_ATTR]: "" };
  return (
    <EmbedPlayerContext.Provider value={value}>
      <AudioRef.Provider value={audio}>{children}</AudioRef.Provider>
      <audio
        ref={audio}
        preload="none"
        className="hidden"
        {...mark}
        onLoadedMetadata={(e) => {
          if (startAt.current > 0) e.currentTarget.currentTime = startAt.current;
          startAt.current = 0;
        }}
        onPlay={() => setPlaying(true)}
        onPause={(e) => {
          // A song that is being moved on is no pause.
          if (blender.current?.busy && !e.currentTarget.readyState) return;
          blender.current?.stop();
          setPlaying(false);
        }}
        onEnded={() => {
          blender.current?.stop();
          setPlaying(false);
          playAll(rest.current);
        }}
        onError={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          if (now.current.file) noteProgress(now.current.file.songId, e.currentTarget.currentTime, e.currentTarget.duration);
          blender.current?.tick();
        }}
      />
    </EmbedPlayerContext.Provider>
  );
}

const KEY = "inline-flex h-11 items-center justify-center gap-1.5 rounded-sm px-2.5 font-mono text-xs font-semibold uppercase text-fg-soft hover:bg-ink-800 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

export function EmbedBar() {
  const player = useEmbedPlayer();
  if (player?.file) return <FileBar player={player} song={player.file} />;
  if (player?.embed) return <FrameBar player={player} e={player.embed} />;
  return null;
}

/** The bar itself. `show` in the provider gives it the focus, and data-shown lights it up for a moment. */
function Bar({ label, room, children }: { label: string; room: number; children: ReactNode }) {
  return (
    <>
      {/* Room at the end of the page for the bar, so nothing is hidden under it. */}
      <div aria-hidden className="box-content pb-[env(safe-area-inset-bottom)]" style={{ height: room }} />
      <section
        id={BAR_ID}
        tabIndex={-1}
        aria-label={label}
        className="song-bar fixed inset-x-0 bottom-0 z-40 border-t border-ink-600 bg-ink-950 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgb(0_0_0/0.45)] outline-none"
      >
        {children}
      </section>
    </>
  );
}

function FrameBar({ player, e }: { player: EmbedPlayer; e: EmbedPlay }) {
  return (
    <Bar label={`${e.site}'s player: ${e.title}`} room={e.height + 17}>
      <div className="mx-auto flex max-w-6xl items-center gap-1 p-2 sm:gap-2 sm:px-6">
        <div className="relative min-w-0 flex-1 overflow-hidden rounded-card bg-ink-850" style={{ height: e.height }}>
          {/* Seen through the frame until the player has drawn itself. */}
          <p role="status" className="absolute inset-y-0 left-4 flex items-center text-sm font-medium text-fg-soft">
            Opening {e.site}'s player
          </p>
          <iframe
            key={e.key}
            src={e.src}
            title={`${e.title} on ${e.site}`}
            className="relative block h-full w-full border-0"
            allow="autoplay; encrypted-media; clipboard-write; picture-in-picture; fullscreen"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox={e.sandbox ? "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation" : undefined}
          />
        </div>
        <div className="flex shrink-0 flex-col">
          <button type="button" onClick={player.stop} aria-label={`Stop ${e.title} and close its player`} className={KEY}>
            <X className="h-5 w-5" aria-hidden /> <span className="hidden sm:inline">Close</span>
          </button>
          {e.songId && (
            <Link to={`/songs/${e.songId}`} aria-label={`Song page: ${e.title}`} className={KEY}>
              <Music2 className="h-5 w-5" aria-hidden /> <span className="hidden sm:inline">Song page</span>
            </Link>
          )}
        </div>
      </div>
    </Bar>
  );
}

function FileBar({ player, song }: { player: EmbedPlayer; song: FilePlay }) {
  const audio = useContext(AudioRef);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  useEffect(() => {
    const a = audio?.current;
    if (!a) return;
    const read = () => {
      setAt(a.currentTime);
      setLength(Number.isFinite(a.duration) ? a.duration : 0);
    };
    read();
    const on = ["timeupdate", "durationchange", "seeked", "emptied"];
    on.forEach((t) => a.addEventListener(t, read));
    return () => on.forEach((t) => a.removeEventListener(t, read));
  }, [audio, song.songId]);
  const sound = useFileSound(song.songId);
  // Comments stand on the bar while the song's own page is open.
  const marks = useMomentMarks(song.songId, useLocation().pathname === `/songs/${song.songId}`);
  const seek = (v: number) => {
    if (audio?.current) audio.current.currentTime = v;
    setAt(v);
  };
  return (
    <Bar label={`Song player: ${song.title}`} room={81}>
      {sound && <Signal get={sound} hang line={2} pitch={5} className="pointer-events-none absolute inset-x-0 top-0 h-[17px]" />}
      {/* Above the bar, so it never lies on a control of the player. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-full">
        <MomentPeek marks={marks} at={at} playing={player.playing} className="container-onus pb-1.5" />
      </div>
      <div className="container-onus relative flex h-20 items-center gap-3">
        <button
          type="button"
          onClick={player.toggle}
          aria-label={`${player.playing ? "Pause" : "Play"} ${song.title}`}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950"
        >
          {player.playing ? <Pause className="h-5 w-5 fill-current" aria-hidden /> : <Play className="h-5 w-5 translate-x-px fill-current" aria-hidden />}
        </button>
        <Link to={`/songs/${song.songId}`} tabIndex={-1} aria-hidden className="hidden shrink-0 sm:block">
          <SongCoverPlate song={{ id: song.songId, cover_url: song.cover_url }} title={song.title} tags={false} className="w-12" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-2 text-sm font-semibold leading-snug">
            <Link to={`/songs/${song.songId}`} className="truncate hover:text-accent-text hover:underline">
              {song.title}
            </Link>
            <MadeTags id={song.songId} className="shrink-0" />
          </p>
          <label className="flex items-center gap-2 font-mono text-xs tabular-nums text-fg-muted">
            <span aria-hidden>{clockText(at)}</span>
            <span className="sr-only">Place in the song</span>
            <span className="relative flex min-w-0 flex-1">
              <input type="range" min={0} max={Math.max(1, Math.floor(length))} step={1} value={Math.floor(at)} disabled={!length} onChange={(e) => seek(Number(e.target.value))} aria-valuetext={`${clockText(at)} of ${clockText(length)}`} className="radio-volume !min-h-8 min-w-0 flex-1" />
              <MomentTicks marks={marks} length={length} className="inset-x-2 bottom-0.5 h-1.5" />
            </span>
            <span aria-hidden>{clockText(length)}</span>
          </label>
        </div>
        <SleepButton />
        <button type="button" onClick={player.stop} aria-label={`Stop ${song.title} and close its player`} className={KEY}>
          <X className="h-5 w-5" aria-hidden /> <span className="hidden sm:inline">Close</span>
        </button>
      </div>
    </Bar>
  );
}
