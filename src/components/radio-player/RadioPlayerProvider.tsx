/**
 * The Late Night Radio player for the whole site. Mounted once in Layout, above the routes, so the
 * station keeps playing when the listener leaves /radio. The Radio page and the mini player are
 * only views onto it.
 *
 * Two ways to hear the station, the same as before:
 * - The shared clock: the database keeps one schedule and every listener seeks to the same second of
 *   it. Between songs the host, Vesper, says a line (spoken by the browser's own voice when Host voice
 *   is on). Re-synced at every song, when the plan runs short, every minute while tuned in, and when
 *   the tab comes back. Drift over DRIFT_S seconds is corrected.
 * - The server stream (HLS), when the Tape Deck stream answers fresh. The title follows the program
 *   time of what the listener actually hears.
 *
 * Browsers only start sound after a tap, so nothing plays until Tune in. Pausing and tuning in again
 * jumps back to the live moment. Nothing is fetched until someone opens /radio or tunes in.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import {
  audioUrl,
  fetchRadioNow,
  hushHost,
  itemAt,
  offsetSeconds,
  playKey,
  radioKeys,
  readVoicePref,
  readVolume,
  saveVoicePref,
  saveVolume,
  speakHost,
  unlockSpeech,
  type RadioItem,
  type RadioSync,
} from "../../lib/features/radio";
import { STREAM_POLL_MS, fetchStreamNow, streamAllowed, streamKeys, streamShowing, type StreamNow, type StreamShowing } from "../../lib/features/radioStream";
import { useSongCover } from "../../lib/cover";
import { StreamPlayer } from "../StreamPlayer";
import { useResolvedShowing } from "./resolveStreamSong";
import { hasNativePlayer, nativePlayer, type NativePlayerState } from "../../native/onusPlayer";
import { NOTHING_ON, clockNowInfo, isRadioPath, sameNow, streamFallbackTitle, streamNowInfo, type RadioNowInfo } from "./radioNow";

/** After the stream fails, stay on the shared clock this long before trying the stream again (ms). */
const STREAM_RETRY_MS = 60_000;

/** Re-seek when the player drifts this far from the live moment (seconds). */
const DRIFT_S = 2.5;

/** The station clock ticks while `running`; it holds still (and costs nothing) otherwise. */
function useStationClock(skewMs: number, running: boolean) {
  const [clientNow, setClientNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setClientNow(Date.now());
    const id = window.setInterval(() => setClientNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [running]);
  return clientNow + skewMs;
}

export interface RadioPlayer {
  /**
   * True inside the ONUS Android app. There the phone's own player plays the radio (screen off,
   * lock screen, Android Auto), choosing the stream or the shared clock the same way this page does,
   * and the page's own audio stays silent.
   */
  native: boolean;
  /** What the phone's player says it is playing (Android app only). */
  nativeState: NativePlayerState | null;
  /** True on /radio itself. */
  onRadioRoute: boolean;
  /** The listener tuned in during this visit and has not closed the mini player. */
  engaged: boolean;
  tunedIn: boolean;
  /** The browser stopped the sound before it started (autoplay rules). */
  blocked: boolean;
  /** The clock item whose song file failed to load. */
  failedId: number | null;
  /** 0 to 100, saved on this device. */
  volume: number;
  /** Host voice on or off, saved on this device. */
  voice: boolean;

  /* the shared clock */
  nowQuery: UseQueryResult<RadioSync>;
  sync: RadioSync | undefined;
  /** Station time (ms), ticking every 500 ms while the player is in use. */
  t: number;
  items: RadioItem[];
  at: { item: RadioItem; index: number; started: boolean } | null;
  cur: RadioItem | null;
  /** The song on air, or the one the host is introducing during a break. */
  song: RadioItem | null;
  /** A clock song is sounding right now (not a host break, not a failed file). */
  songPlaying: boolean;

  /* the server stream */
  streamQuery: UseQueryResult<StreamNow>;
  useStream: boolean;
  /** What the stream player is actually playing, following its program time. */
  showing: StreamShowing | null;

  /** Plain now playing fields (the same as useRadioNow). */
  info: RadioNowInfo;
  /** Cover image for what is on air, when there is one. */
  cover: string | null;

  tuneIn: () => void;
  tuneInStream: () => void;
  /** Tune in on whichever source is on: the stream or the shared clock. */
  resume: () => void;
  pause: () => void;
  /** Pause and close the mini player. */
  stop: () => void;
  changeVolume: (v: number) => void;
  changeVoice: (on: boolean) => void;
  resync: () => void;
}

const PlayerContext = createContext<RadioPlayer | null>(null);
const NowContext = createContext<RadioNowInfo>(NOTHING_ON);

/** The whole player: state and controls. Ticks twice a second while in use, so read it only where needed. */
export function useRadioPlayer(): RadioPlayer {
  const v = useContext(PlayerContext);
  if (!v) throw new Error("useRadioPlayer needs RadioPlayerProvider (it is mounted in Layout).");
  return v;
}

/** What is on the radio right now. Changes only when one of these four fields changes. */
export function useRadioNow(): { songId: string | null; title: string | null; artist: string | null; playing: boolean } {
  return useContext(NowContext);
}

export function RadioPlayerProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const onRadioRoute = isRadioPath(pathname);

  const [tunedIn, setTunedIn] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const native = useMemo(() => hasNativePlayer(), []);
  const [nativeState, setNativeState] = useState<NativePlayerState | null>(null);
  // Follow the phone's player, so starting or stopping the radio from the car, the lock screen or
  // the notification shows here too.
  useEffect(() => {
    if (!native) return;
    let stop: (() => void) | undefined;
    let gone = false;
    const apply = (st: NativePlayerState | null) => {
      if (gone || !st) return;
      setNativeState(st);
      if (st.radio) {
        setTunedIn(st.playing);
        if (st.playing) setEngaged(true);
      } else if (st.currentId !== null || !st.playing) {
        setTunedIn(false);
      }
    };
    void nativePlayer.getState().then(apply);
    void nativePlayer.onState(apply).then((fn) => {
      if (gone) fn();
      else stop = fn;
    });
    return () => {
      gone = true;
      stop?.();
    };
  }, [native]);
  // The web players sound only outside the Android app.
  const webOn = tunedIn && !native;
  // Fetch and tick only while someone is looking at the radio or listening to it.
  const active = onRadioRoute || tunedIn || engaged;

  const now = useQuery({ queryKey: radioKeys.now, queryFn: fetchRadioNow, staleTime: 10_000, refetchOnWindowFocus: false, retry: 1, enabled: active });

  const sync = now.data;
  const skew = sync?.skewMs ?? 0;
  const skewRef = useRef(skew);
  skewRef.current = skew;
  const t = useStationClock(skew, active);
  const items = useMemo(() => sync?.now.items ?? [], [sync]);
  const at = itemAt(items, t);
  const cur = at?.item ?? null;

  /* ---------------- server stream or shared clock ---------------- */
  // Ask the stream what is on every 10 s while the radio is in use. Only a fresh answer switches over.
  const streamNow = useQuery({
    queryKey: streamKeys.now,
    queryFn: ({ signal }) => fetchStreamNow(signal),
    refetchInterval: STREAM_POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: 0,
    staleTime: 0,
    enabled: active,
  });
  const [streamFailedAt, setStreamFailedAt] = useState<number | null>(null);
  const streamCoolingDown = streamFailedAt !== null && Date.now() - streamFailedAt < STREAM_RETRY_MS;
  const useStream = streamAllowed(streamNow.data, streamNow.isError) && !streamCoolingDown;
  // Program time of what the stream player is playing, so the title follows the audio, not /now.
  const [streamPdt, setStreamPdt] = useState<number | null>(null);
  const rawShowing = streamNow.data ? streamShowing(streamNow.data, streamPdt) : null;
  const showing = useResolvedShowing(rawShowing, active);

  /* ---------------- player state ---------------- */
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedFor = useRef<number | null>(null);
  const spokenFor = useRef<number | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [failedId, setFailedId] = useState<number | null>(null);
  const [volume, setVolume] = useState(80);
  const [voice, setVoice] = useState(true);
  useEffect(() => {
    setVolume(readVolume());
    setVoice(readVoicePref());
  }, []);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100;
  }, [volume]);

  const resync = useCallback(() => void qc.invalidateQueries({ queryKey: radioKeys.now }), [qc]);

  /** Loads a song and seeks to the live moment. Safe to call inside the Tune in tap. */
  const startSong = useCallback((it: RadioItem) => {
    const audio = audioRef.current;
    if (!audio) return;
    const live = () => offsetSeconds(it, Date.now() + skewRef.current);
    if (loadedFor.current !== it.id) {
      loadedFor.current = it.id;
      audio.src = audioUrl(playKey(it.track));
      try {
        audio.currentTime = live();
      } catch {
        /* some browsers only allow seeking once the length is known */
      }
      audio.addEventListener(
        "loadedmetadata",
        () => {
          if (loadedFor.current === it.id) audio.currentTime = Math.min(live(), Math.max(0, audio.duration - 0.25));
        },
        { once: true },
      );
    } else if (Math.abs(audio.currentTime - live()) > DRIFT_S) {
      audio.currentTime = live();
    }
    if (audio.paused) {
      audio.play().catch((err: unknown) => {
        if ((err as { name?: string })?.name === "NotAllowedError") {
          setTunedIn(false);
          setBlocked(true);
        }
      });
    }
  }, []);

  // What the speaker does: play the song on air, or stay quiet through a host break.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (useStream || !webOn || !cur || !at?.started || cur.kind !== "song" || failedId === cur.id) {
      if (!audio.paused) audio.pause();
      if (useStream) loadedFor.current = null;
      return;
    }
    startSong(cur);
  }, [useStream, webOn, cur, at?.started, failedId, startSong]);
  // The clock's host voice never talks over the stream.
  useEffect(() => {
    if (useStream) hushHost();
  }, [useStream]);

  // Drift check while a song plays.
  useEffect(() => {
    const audio = audioRef.current;
    if (!webOn || !audio || !cur || cur.kind !== "song" || audio.paused || loadedFor.current !== cur.id) return;
    const expect = offsetSeconds(cur, t);
    if (audio.readyState >= 1 && Math.abs(audio.currentTime - expect) > DRIFT_S && expect < cur.track.duration_ms / 1000 - 1) audio.currentTime = expect;
  }, [t, webOn, cur]);

  // The host speaks each break once, if the listener wants the voice and there is time left to say it.
  useEffect(() => {
    // In the Android app the phone's player speaks Vesper itself.
    if (useStream || !webOn || !voice || !cur || cur.kind !== "host" || !at?.started || !cur.line) return;
    if (spokenFor.current === cur.id) return;
    spokenFor.current = cur.id;
    if (cur.ends_ms - t > 2500) speakHost(cur.line, volume);
  }, [useStream, webOn, voice, cur, at?.started, t, volume]);

  // Re-sync at every new item that is a song, when the plan runs short, and when the tab comes back.
  const curId = cur?.id ?? null;
  const curKind = cur?.kind ?? null;
  useEffect(() => {
    if (curKind === "song") resync();
  }, [curId, curKind, resync]);
  const remaining = at ? items.length - at.index : 0;
  useEffect(() => {
    if (sync?.now.on_air && remaining < 3 && !now.isFetching) resync();
  }, [remaining, sync, now.isFetching, resync]);
  useEffect(() => {
    if (!active) return;
    const onVis = () => {
      if (document.visibilityState === "visible") resync();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [active, resync]);
  // While tuned in, a light check every minute catches songs taken off the air.
  useEffect(() => {
    if (!tunedIn) return;
    const id = window.setInterval(resync, 60_000);
    return () => window.clearInterval(id);
  }, [tunedIn, resync]);

  // Stop the sound and the voice if the whole app goes away.
  useEffect(
    () => () => {
      audioRef.current?.pause();
      hushHost();
    },
    [],
  );

  /** Android app: the phone's player tunes in (it picks the stream or the clock on its own). */
  const tuneInNative = () => {
    setBlocked(false);
    setFailedId(null);
    void nativePlayer.startRadio().catch(() => {
      setTunedIn(false);
      setBlocked(true);
    });
    setTunedIn(true);
    setEngaged(true);
    resync();
  };
  const tuneIn = () => {
    if (native) return tuneInNative();
    setBlocked(false);
    setFailedId(null);
    unlockSpeech();
    const audio = audioRef.current;
    if (audio && cur && at?.started && cur.kind === "song") {
      loadedFor.current = null;
      startSong(cur);
    } else if (audio) {
      // A host break is on: start (and stop) the player inside this tap so the song after it may play.
      const next = items.find((x) => x.kind === "song");
      if (next) {
        loadedFor.current = null;
        audio.src = audioUrl(playKey(next.track));
        audio.muted = true;
        audio
          .play()
          .then(() => {
            audio.pause();
            audio.muted = false;
          })
          .catch(() => {
            audio.muted = false;
          });
      }
    }
    spokenFor.current = null;
    setTunedIn(true);
    setEngaged(true);
    resync();
  };
  const tuneInStream = () => {
    if (native) return tuneInNative();
    setBlocked(false);
    setTunedIn(true);
    setEngaged(true);
  };
  const resume = () => (useStream ? tuneInStream() : tuneIn());
  const pause = () => {
    setTunedIn(false);
    if (native) void nativePlayer.stopRadio();
    audioRef.current?.pause();
    loadedFor.current = null;
    hushHost();
  };
  const stop = () => {
    pause();
    setBlocked(false);
    setEngaged(false);
  };
  const changeVoice = (on: boolean) => {
    setVoice(on);
    saveVoicePref(on);
    if (!on) hushHost();
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    saveVolume(v);
  };

  /* ---------------- what is on ---------------- */
  const song = cur ? (cur.kind === "song" ? cur : (items.slice(at!.index + 1).find((x) => x.kind === "song" && x.track.id === cur.track.id) ?? null)) : null;
  const songPlaying = tunedIn && cur?.kind === "song" && Boolean(at?.started) && failedId !== cur?.id;
  const clockOnAir = Boolean(sync?.now.on_air && cur);
  const rawInfo: RadioNowInfo = !active ? NOTHING_ON : useStream ? streamNowInfo(showing, tunedIn) : clockNowInfo(song, tunedIn, clockOnAir);
  // Keep the same object while the four fields stay the same, so useRadioNow readers do not redraw every tick.
  const infoRef = useRef<RadioNowInfo>(NOTHING_ON);
  if (!sameNow(infoRef.current, rawInfo)) infoRef.current = rawInfo;
  const info = infoRef.current;

  const coverSong = useStream ? (showing?.song_id ? { id: showing.song_id, cover_url: null } : null) : song?.track.song_id ? { id: song.track.song_id, cover_url: song.track.cover_url ?? null } : null;
  const cover = useSongCover(active ? coverSong : null);

  /* ---------------- other players on the page ---------------- */
  // When the listener starts another song on the site (a song file player), the radio steps aside.
  const tunedRef = useRef(tunedIn);
  tunedRef.current = tunedIn;
  const pauseRef = useRef(pause);
  pauseRef.current = pause;
  useEffect(() => {
    const onPlay = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLMediaElement) || el === audioRef.current || el.hasAttribute("data-onus-radio")) return;
      if (tunedRef.current) pauseRef.current();
    };
    document.addEventListener("play", onPlay, true);
    return () => document.removeEventListener("play", onPlay, true);
  }, []);

  /* ---------------- lock screen and car display (Media Session) ---------------- */
  const resumeRef = useRef(resume);
  resumeRef.current = resume;
  const msTitle = engaged ? (info.title ?? (useStream ? (showing ? streamFallbackTitle(showing.kind) : "The ONUS stream") : "ONUS Late Night Radio")) : null;
  const msArtist = info.artist ?? "ONUS Radio";
  useEffect(() => {
    if (native || typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    if (!msTitle) {
      navigator.mediaSession.metadata = null;
      return;
    }
    const art = cover ?? `${window.location.origin}/apple-touch-icon.png`;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: msTitle,
      artist: msArtist,
      album: "ONUS Radio",
      artwork: [{ src: art, sizes: cover ? "512x512" : "180x180" }],
    });
  }, [msTitle, msArtist, cover]);
  useEffect(() => {
    if (native || typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        /* this browser does not know that action */
      }
    };
    if (!engaged) {
      set("play", null);
      set("pause", null);
      set("stop", null);
      return;
    }
    set("play", () => resumeRef.current());
    set("pause", () => pauseRef.current());
    set("stop", () => pauseRef.current());
    // Live radio: no scrubbing and no skipping.
    for (const a of ["seekto", "seekbackward", "seekforward", "previoustrack", "nexttrack"] as MediaSessionAction[]) set(a, null);
    try {
      ms.setPositionState?.();
    } catch {
      /* not supported */
    }
  }, [engaged]);
  useEffect(() => {
    if (native || typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    navigator.mediaSession.playbackState = !engaged ? "none" : tunedIn ? "playing" : "paused";
  }, [engaged, tunedIn]);

  const value: RadioPlayer = {
    native,
    nativeState,
    onRadioRoute,
    engaged,
    tunedIn,
    blocked,
    failedId,
    volume,
    voice,
    nowQuery: now,
    sync,
    t,
    items,
    at,
    cur,
    song,
    songPlaying,
    streamQuery: streamNow,
    useStream,
    showing,
    info,
    cover,
    tuneIn,
    tuneInStream,
    resume,
    pause,
    stop,
    changeVolume,
    changeVoice,
    resync,
  };

  return (
    <PlayerContext.Provider value={value}>
      <NowContext.Provider value={info}>
        <audio
          ref={audioRef}
          preload="none"
          data-onus-radio=""
          onError={() => {
            if (tunedIn && cur?.kind === "song") setFailedId(cur.id);
          }}
          className="hidden"
        />
        <StreamPlayer
          playing={useStream && webOn}
          volume={volume}
          onFail={() => setStreamFailedAt(Date.now())}
          onProgramTime={setStreamPdt}
          onBlocked={() => {
            setTunedIn(false);
            setBlocked(true);
          }}
        />
        {children}
      </NowContext.Provider>
    </PlayerContext.Provider>
  );
}
