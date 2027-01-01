/**
 * The ONUS Radio player for the whole site. Mounted once in Layout, above the routes, so the
 * station keeps playing when the listener leaves /radio. The Radio page and the mini player are
 * only views onto it.
 *
 * Channels (radioChannels.ts): radio_lineup() lists the station's channels. The listener's choice is
 * kept on this device and can come from /radio?ch=<id>. Only the live channel (the flagship) can play
 * the Tape Deck stream; every other channel always plays its own shared clock (radio_channel_now()).
 * Switching channel while playing stops the old audio and tunes the new channel at its live moment.
 * If the lineup is missing or fails, the site is one station on radio_now(), exactly as before.
 *
 * Two ways to hear a channel:
 * - The shared clock: the database keeps one schedule and every listener seeks to the same second of
 *   it. Between songs the channel's host says a line, and a second one sometimes adds a few words as the next
 *   song starts (AI voices, hostBreak.ts), when the owner has them on and the listener keeps Hosts on.
 *   Re-synced at every song, when the plan runs short, every minute while tuned in, and when the tab
 *   comes back. A song is never moved for a few seconds (TOO_FAR_S): a jump is worse than being a little late.
 *   The next song is loaded during the break before it, so it starts on its first note.
 *   It fades in under the host's last words, so a break is as long as what the host says. That, and tuning in
 *   during a break (the next song starts at once), puts a listener a few seconds off the station's clock (`ahead`);
 *   the breaks after it are a little longer or shorter until both are on the same second again.
 * - The server stream (HLS), when the Tape Deck stream answers fresh. The title follows the program
 *   time of what the listener actually hears.
 *
 * Browsers only start sound after a tap, so nothing plays until Tune in; the start of the song on air is
 * fetched before it, so the tap is answered quickly. Pausing and tuning in again jumps back to the live moment. Nothing is fetched until someone opens /radio or tunes in.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import {
  TOO_FAR_S,
  audioUrl,
  fetchChannelNow,
  fetchLineup,
  fetchRadioNow,
  fetchRadioStatus,
  itemAt,
  offsetSeconds,
  playKey,
  radioKeys,
  readChannelPref,
  readVolume,
  saveChannelPref,
  saveVolume,
  startSecond,
  type RadioItem,
  type RadioSync,
} from "../../lib/features/radio";
import {
  FLAGSHIP_CHANNEL,
  STATION_NAME,
  STATION_TZ,
  currentBlock,
  nextBlockAfter,
  normalizeChannelId,
  resolveChannelId,
  type RadioBlockRef,
  type RadioChannel,
  type RadioLineup,
} from "../../lib/features/radioChannels";
import { STREAM_POLL_MS, fetchStreamNow, streamAllowed, streamKeys, streamShowing, type StreamNow, type StreamShowing } from "../../lib/features/radioStream";
import type { HeardNow } from "../../lib/features/new/heard";
import { useSongCover } from "../../lib/cover";
import { installMediaLock, playLock } from "../../lib/playLock";
import { registerSleepTarget } from "../../lib/sleepTimer";
import { StreamPlayer } from "../StreamPlayer";
import { useResolvedShowing } from "./resolveStreamSong";
import { hasNativePlayer, nativePlayer, songLoaded, type NativePlayerState } from "../../native/onusPlayer";
import { breath, canTurnDown, fetchHost, hostBreakUrl, HostSpeaker, lineToFetch, planHandover, readHostsPref, saveHostsPref, tagFits } from "./hostBreak";
import { useFlag } from "../../lib/flags";
import { heardFrom } from "../../lib/history";
import { RadioPlaceContext, type AskRadioPlace } from "../../lib/radioPlace";
import { useRadioVisit } from "../../lib/radioVisits";
import { track } from "../../lib/track";
import { Levels, useLevels, type Sound } from "../../lib/levels/levels";
import { RATE, measure } from "../../lib/levels/measure.mjs";
import { NOTHING_ON, clockNowInfo, isRadioPath, sameNow, streamFallbackTitle, streamNowInfo, type RadioNowInfo } from "./radioNow";

/** The radio's id in the play lock. */
const RADIO_LOCK_ID = "radio";

/** After the stream fails, stay on the shared clock this long before trying the stream again (ms). */
const STREAM_RETRY_MS = 60_000;

/** Tuning in starts the next song at once when it is this close (ms). The longest host break is 14 seconds. */
const SOON_MS = 16_000;
/** Someone ahead of the station gets this much back in a break without a host (ms). */
const EVEN_MS = 3000;
/** The live channel waits this long for the stream's first answer before its song plays (ms). */
const STREAM_WAIT_MS = 2000;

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

  /* channels */
  lineupQuery: UseQueryResult<RadioLineup>;
  /** The station's channels; empty when there is no lineup (then the site is one station). */
  channels: RadioChannel[];
  /** The channel playing (or to play): always a known id, `onus` without a lineup. */
  channelId: string;
  channel: RadioChannel | null;
  channelName: string;
  /** This channel is the one the Tape Deck streams, so it may use the stream. */
  liveChannel: boolean;
  /** Station time zone (America/Chicago). */
  tz: string;
  /** The time block on air on this channel, and the next one. */
  block: RadioBlockRef | null;
  nextBlock: RadioBlockRef | null;
  /** Switch channel. While tuned in, the old audio stops and the new channel tunes in at its live moment. */
  selectChannel: (id: string) => void;

  /** The listener tuned in during this visit and has not closed the mini player. */
  engaged: boolean;
  tunedIn: boolean;
  /** The browser stopped the sound before it started (autoplay rules). */
  blocked: boolean;
  /** The clock item whose song file failed to load. */
  failedId: number | null;
  /** 0 to 100, saved on this device. */
  volume: number;
  /** The AI hosts on or off for this listener, saved on this device. */
  hosts: boolean;
  /** The station has its hosts switched on and a voice ready. */
  hostsAvailable: boolean;
  changeHosts: (on: boolean) => void;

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

  /** What the listener hears at this instant, for the visualizer (Signal.tsx). Null with nothing measured to follow. */
  sound: () => Sound | null;
  /** The song on air has measured levels (undefined while they load). */
  measured: boolean | undefined;

  tuneIn: () => void;
  tuneInStream: () => void;
  /** Tune in on whichever source is on: the stream or the shared clock. */
  resume: () => void;
  pause: () => void;
  /** Pause and close the mini player. */
  stop: () => void;
  changeVolume: (v: number) => void;
  resync: () => void;
  /**
   * A view outside /radio (the home page hero) shows what is on air: call this in an effect while it is
   * on screen, and the station loads and ticks as it does on /radio. Returns the cleanup.
   */
  watch: () => () => void;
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
  const { pathname, search } = useLocation();
  const onRadioRoute = isRadioPath(pathname);

  const [tunedIn, setTunedIn] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const native = useMemo(() => hasNativePlayer(), []);
  const [nativeState, setNativeState] = useState<NativePlayerState | null>(null);
  /** The phone's last word and when it came: it says where it is once a second. */
  const nativeHeard = useRef<{ st: NativePlayerState; at: number } | null>(null);
  // Program time of what is heard on the live stream, so the title follows the audio, not /now.
  const [streamPdt, setStreamPdt] = useState<number | null>(null);
  const pdtRef = useRef<{ pdt: number; at: number } | null>(null);
  const heardPdt = useCallback((pdt: number | null) => {
    pdtRef.current = pdt === null ? null : { pdt, at: performance.now() };
    setStreamPdt(pdt);
  }, []);
  // Follow the phone's player, so starting or stopping the radio from the car, the lock screen or
  // the notification shows here too.
  // Android app: the channel the phone's player last reported on air, and whether this app build
  // knows channels at all (null until asked; builds before channels reject getRadioChannel).
  const nativeChannelSeen = useRef<string | null>(null);
  // Android app: whether the phone's player last said the radio was playing (for the play lock).
  const nativeRadioPlaying = useRef(false);
  const [nativeChannels, setNativeChannels] = useState<boolean | null>(null);
  useEffect(() => {
    if (!native) return;
    let gone = false;
    (async () => {
      try {
        const rc = await nativePlayer.getRadioChannel();
        if (gone) return;
        setNativeChannels(true);
        const picked = normalizeChannelId(rc?.channel);
        if (rc?.onAir) nativeChannelSeen.current = normalizeChannelId(rc.onAir);
        // A shared /radio?ch= link wins on the Radio page; otherwise show the phone's pick.
        const fromUrl = isRadioPath(window.location.pathname) ? normalizeChannelId(new URLSearchParams(window.location.search).get("ch")) : null;
        if (picked && !fromUrl) {
          saveChannelPref(picked);
          setChannelPref(picked);
        }
      } catch {
        if (!gone) setNativeChannels(false);
      }
    })();
    return () => {
      gone = true;
    };
  }, [native]);
  useEffect(() => {
    if (!native) return;
    let stop: (() => void) | undefined;
    let gone = false;
    const apply = (st: NativePlayerState | null) => {
      if (gone || !st) return;
      setNativeState(st);
      nativeHeard.current = { st, at: performance.now() };
      heardPdt(st.radio && st.playing && st.programTime ? st.programTime : null);
      if (st.radio) {
        // The phone's radio started (here, in the car or on the lock screen): it takes the play lock,
        // so songs and videos on the page stop. Only the change counts, so late events do not re-claim.
        if (st.playing && !nativeRadioPlaying.current) playLock.claim(RADIO_LOCK_ID);
        else if (!st.playing && nativeRadioPlaying.current) playLock.release(RADIO_LOCK_ID);
        nativeRadioPlaying.current = st.playing;
        setTunedIn(st.playing);
        if (st.playing) setEngaged(true);
        // The car, the lock screen or a voice ask moved the phone to another channel: show it here.
        // Only a change counts, so a late event from before a pick on this page does not undo the pick.
        const onAir = normalizeChannelId(st.channel);
        if (st.playing && onAir && onAir !== nativeChannelSeen.current) {
          nativeChannelSeen.current = onAir;
          saveChannelPref(onAir);
          setChannelPref(onAir);
        }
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
  // Views outside /radio that show what is on air (see watch below).
  const [watchers, setWatchers] = useState(0);
  const watch = useCallback(() => {
    setWatchers((n) => n + 1);
    return () => setWatchers((n) => Math.max(0, n - 1));
  }, []);
  // Fetch and tick only while someone is looking at the radio or listening to it.
  const active = onRadioRoute || tunedIn || engaged || watchers > 0;

  /* ---------------- channels ---------------- */
  // The wanted channel: /radio?ch=<id> first, then this device's last choice. Checked against the lineup below.
  const [channelPref, setChannelPref] = useState<string | null>(() => (onRadioRoute ? normalizeChannelId(new URLSearchParams(search).get("ch")) : null) ?? readChannelPref());
  useEffect(() => {
    if (!onRadioRoute) return;
    const fromUrl = normalizeChannelId(new URLSearchParams(search).get("ch"));
    if (fromUrl) setChannelPref(fromUrl);
  }, [onRadioRoute, search]);
  const lineup = useQuery({
    queryKey: radioKeys.lineup,
    queryFn: fetchLineup,
    staleTime: 5 * 60_000,
    refetchInterval: active ? 10 * 60_000 : false,
    refetchOnWindowFocus: false,
    retry: 0,
    enabled: active,
  });
  // An Android app build from before channels plays only the flagship, so the page shows one station there.
  const nativeOneStation = native && nativeChannels === false;
  const channels = useMemo(() => (nativeOneStation ? [] : (lineup.data?.channels ?? [])), [lineup.data, nativeOneStation]);
  const channelsOn = channels.length > 0;
  const lineupSettled = lineup.isSuccess || lineup.isError;
  const channelId = channelsOn ? resolveChannelId(channelPref, channels) : FLAGSHIP_CHANNEL;
  const channel = channels.find((c) => c.id === channelId) ?? null;
  // Without a lineup the one station is the flagship, which is the live one.
  const liveChannel = channelsOn ? channel?.live === true : true;
  const tz = lineup.data?.tz ?? STATION_TZ;

  // Without a lineup: radio_now(), the one station, exactly as before channels.
  const nowKey = channelsOn ? radioKeys.channelNow(channelId) : radioKeys.now;
  const now = useQuery({
    queryKey: nowKey,
    queryFn: () => (channelsOn ? fetchChannelNow(channelId) : fetchRadioNow()),
    staleTime: 10_000,
    refetchOnWindowFocus: false,
    retry: 1,
    enabled: active && lineupSettled,
  });

  // The plan of the channel heard last time is asked for together with the lineup, not after it.
  useEffect(() => {
    if (!active || lineupSettled) return;
    const id = channelPref ?? FLAGSHIP_CHANNEL;
    void qc.prefetchQuery({ queryKey: radioKeys.channelNow(id), queryFn: () => fetchChannelNow(id), staleTime: 10_000, retry: 0 });
  }, [active, lineupSettled, channelPref, qc]);

  const sync = now.data;
  // The server answers with the main station when a channel has left the dial: read the lineup again then.
  const answeredId = channelsOn ? (sync?.now.channel?.id ?? null) : null;
  const offTheDial = answeredId !== null && answeredId !== channelId;
  useEffect(() => {
    if (offTheDial) void qc.invalidateQueries({ queryKey: radioKeys.lineup, exact: true });
  }, [offTheDial, channelId, qc]);
  const skew = sync?.skewMs ?? 0;
  /** How far this listener runs ahead of the station (ms; below 0: behind). Part of every time below. */
  const [ahead, setAhead] = useState(0);
  const skewRef = useRef(skew + ahead);
  skewRef.current = skew + ahead;
  const t = useStationClock(skew + ahead, active);
  const items = useMemo(() => sync?.now.items ?? [], [sync]);
  const at = itemAt(items, t);
  const cur = at?.item ?? null;
  const onNow = cur?.kind === "song" && at?.started === true;
  /** The song after the break, or the one on now has not started yet. */
  const nextSong = at && !onNow ? (items.slice(at.index).find((x) => x.kind === "song") ?? null) : null;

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
    enabled: active && liveChannel,
  });
  const [streamFailedAt, setStreamFailedAt] = useState<number | null>(null);
  const streamCoolingDown = streamFailedAt !== null && Date.now() - streamFailedAt < STREAM_RETRY_MS;
  const useStream = liveChannel && streamAllowed(streamNow.data, streamNow.isError) && !streamCoolingDown;
  const rawShowing = streamNow.data ? streamShowing(streamNow.data, streamPdt) : null;
  const showing = useResolvedShowing(rawShowing, active);

  /* ---------------- player state ---------------- */
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedFor = useRef<number | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [failedId, setFailedId] = useState<number | null>(null);
  const [picked, setVolume] = useState(80);
  /** The sleep timer turns the sound down over its last seconds: 1 is the listener's own volume. */
  const [sleepLevel, setSleepLevel] = useState(1);
  const volume = picked * sleepLevel;
  const [hosts, setHosts] = useState(true);
  const speakerRef = useRef<HostSpeaker | null>(null);
  const tagAskedFor = useRef<number | null>(null);
  /** How loud the song may be under a host: 1 is the listener's own volume. */
  const levelRef = useRef(1);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  /** Inside a tap: get the hosts' player ready, so the browser lets them speak later. */
  const readyHosts = () => {
    speakerRef.current ??= new HostSpeaker((level) => {
      levelRef.current = level;
      if (audioRef.current) audioRef.current.volume = (volumeRef.current / 100) * level;
    });
    speakerRef.current.unlock();
  };
  useEffect(() => {
    setVolume(readVolume());
    setHosts(readHostsPref());
  }, []);
  // Are the AI hosts on, with a voice ready? (GET /radio/status; off when anything is unclear.)
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000, refetchOnWindowFocus: false, enabled: active });
  // The owner's "AI radio hosts" switch (feature_flags.hosts, /admin/flags): off keeps the hosts quiet.
  const hostsFlag = useFlag("hosts");
  const hostsAvailable = status.data?.hosts?.enabled === true && hostsFlag;
  const cloudHosts = hostsAvailable && hosts;
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = (volume / 100) * levelRef.current;
  }, [volume]);

  const nowKeyRef = useRef<readonly string[]>(nowKey);
  nowKeyRef.current = nowKey;
  const resync = useCallback(() => void qc.invalidateQueries({ queryKey: nowKeyRef.current, exact: true }), [qc]);

  /** When the loaded song leaves the air (station time), to let its last seconds run into the break. */
  const loadedEnds = useRef(0);
  /** And how long it is (seconds): a file may hold more than the plan has room for. */
  const loadedLength = useRef(0);
  /** The listener just tuned in or switched, and waits for the first sound. */
  const soonRef = useRef(false);

  /** Loads a song and goes to the live moment. Safe to call inside the Tune in tap. */
  const startSong = useCallback((it: RadioItem) => {
    const audio = audioRef.current;
    if (!audio) return;
    soonRef.current = false;
    const live = () => startSecond(offsetSeconds(it, Date.now() + skewRef.current));
    const src = audioUrl(playKey(it.track));
    if (loadedFor.current !== it.id || audio.error) {
      loadedFor.current = it.id;
      loadedEnds.current = it.ends_ms;
    loadedLength.current = it.track.duration_ms / 1000;
      const place = () => {
        if (loadedFor.current !== it.id) return;
        const to = Math.min(live(), Math.max(0, audio.duration - 0.25));
        // Close enough: another jump would only make the browser fetch again.
        if (Math.abs(audio.currentTime - to) > 1.5 || audio.ended) audio.currentTime = to;
      };
      audio.preload = "auto";
      if (audio.getAttribute("src") === src && !audio.error && audio.readyState >= 1) place();
      else {
        if (audio.getAttribute("src") !== src || audio.error) audio.src = src;
        try {
          if (live() > 0) audio.currentTime = live();
        } catch {
          /* some browsers only allow seeking once the length is known */
        }
        audio.addEventListener("loadedmetadata", place, { once: true });
      }
    } else if (Math.abs(audio.currentTime - live()) > TOO_FAR_S && live() < it.track.duration_ms / 1000 - 1) {
      audio.currentTime = live();
    }
    // A song that ended a moment early stays ended: play() would start it over.
    if (audio.paused && !audio.ended) {
      audio.play().catch((err: unknown) => {
        if ((err as { name?: string })?.name === "NotAllowedError") {
          setTunedIn(false);
          setBlocked(true);
        }
      });
    }
  }, []);

  /** The next song now, instead of silence until the break is over. */
  const startEarly = useCallback(
    (it: RadioItem) => {
      const left = it.starts_ms - (Date.now() + skewRef.current);
      if (left > 0) {
        skewRef.current += left;
        setAhead((n) => n + left);
      }
      startSong(it);
    },
    [startSong],
  );

  /** During a break: the next song, loaded and waiting at its first note. */
  const lineUp = useCallback((it: RadioItem) => {
    const audio = audioRef.current;
    if (!audio || loadedFor.current === it.id) return;
    loadedFor.current = it.id;
    loadedEnds.current = it.ends_ms;
    loadedLength.current = it.track.duration_ms / 1000;
    const src = audioUrl(playKey(it.track));
    audio.preload = "auto";
    if (audio.getAttribute("src") !== src || audio.error) audio.src = src;
    else if (audio.currentTime > 0) audio.currentTime = 0;
  }, []);

  // A new channel: forget what the old one loaded and said, so the new one tunes in at its live moment.
  const lastChannel = useRef(channelId);
  useEffect(() => {
    if (lastChannel.current === channelId) return;
    lastChannel.current = channelId;
    const audio = audioRef.current;
    if (audio && loadedFor.current !== null) audio.pause();
    loadedFor.current = null;
    setAhead(0);
    owedRef.current = null;
    soonRef.current = tunedRef.current;
    setFailedId(null);
    speakerRef.current?.stop();
    lineRef.current = null;
  }, [channelId]);

  // On the live channel, wait for the stream's first answer so the clock backup does not blip in first. Only the first:
  // a stream that is down is asked again and again, and the song plays on meanwhile.
  const [streamLate, setStreamLate] = useState(false);
  useEffect(() => {
    if (!active || !liveChannel) return;
    setStreamLate(false);
    const id = window.setTimeout(() => setStreamLate(true), STREAM_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [active, liveChannel]);
  const streamDeciding = liveChannel && streamNow.isPending && streamNow.errorUpdateCount === 0 && !streamLate;
  // What the speaker does: play the song on air, and through a host break stay quiet with the next song ready.
  // A break is looked at on every tick, a song only when something changes.
  const breakTick = onNow ? 0 : t;
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // In the Android app (webOn false) the native player plays, so the page's speaker stays quiet.
    if (useStream || streamDeciding || !webOn || !cur || failedId === cur.id) {
      if (!audio.paused) audio.pause();
      if (useStream) loadedFor.current = null;
      return;
    }
    if (onNow) {
      startSong(cur);
      return;
    }
    if (soonRef.current && nextSong && nextSong.starts_ms - (Date.now() + skewRef.current) < SOON_MS) {
      startEarly(nextSong);
      return;
    }
    if (!audio.paused && !audio.ended && loadedFor.current !== null) {
      // Just started early, or the last seconds of a song heard a little late: let it play.
      if (loadedFor.current === nextSong?.id) return;
      if (audio.readyState > 2 && audio.currentTime < loadedLength.current - 0.05 && Date.now() + skewRef.current > loadedEnds.current - 1000) return;
      audio.pause();
    }
    if (nextSong) lineUp(nextSong);
  }, [useStream, streamDeciding, webOn, cur, onNow, nextSong, breakTick, failedId, startSong, startEarly, lineUp]);
  // While a song plays: only someone far off the live moment is moved (a phone that slept, a long stall).
  useEffect(() => {
    const audio = audioRef.current;
    if (!webOn || !audio || !cur || cur.kind !== "song" || audio.paused || loadedFor.current !== cur.id) return;
    const expect = offsetSeconds(cur, t);
    if (audio.readyState >= 1 && Math.abs(audio.currentTime - expect) > TOO_FAR_S && expect < cur.track.duration_ms / 1000 - 1) audio.currentTime = expect;
  }, [t, webOn, cur]);
  // A line longer than its break: the clock goes back as soon as that stays inside the break.
  const owedRef = useRef<{ id: number; ms: number } | null>(null);
  useEffect(() => {
    const owed = owedRef.current;
    if (!owed || !cur) return;
    if (owed.id !== cur.id) owedRef.current = null;
    else if (t - cur.starts_ms > owed.ms + 200) {
      owedRef.current = null;
      setAhead((n) => n - owed.ms);
    }
  }, [cur, t]);
  // Ahead of the station in a break without a host: the clock goes back a little, which makes the break that much longer.
  const evenedFor = useRef<number | null>(null);
  useEffect(() => {
    if (speakerRef.current?.talking() || lineRef.current?.said) return;
    if (ahead <= 0 || cur?.kind !== "host" || evenedFor.current === cur.id || t - cur.starts_ms < EVEN_MS + 300) return;
    evenedFor.current = cur.id;
    setAhead((n) => Math.max(0, n - EVEN_MS));
  }, [ahead, cur, t]);
  // Before the tap: open the song on air, so the tap has less to wait for. Only its first part is fetched.
  const ready = onNow ? cur : nextSong;
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !active || tunedIn || native || useStream || streamDeciding || !ready) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const src = audioUrl(playKey(ready.track));
    if (audio.getAttribute("src") === src) return;
    audio.preload = "metadata";
    audio.src = src;
  }, [active, tunedIn, native, useStream, streamDeciding, ready]);

  // The channel's host: the line for the next break is fetched while the song before it plays, and said when the
  // break starts. No file, or one that comes too late, is a quiet break.
  // In the Android app the phone's own player speaks them instead (HostVoice.kt; webOn is false there).
  const lineRef = useRef<{ id: number; bytes: ArrayBuffer | null; said: boolean } | null>(null);
  useEffect(() => {
    if (useStream || !cloudHosts || !webOn) return;
    const b = lineToFetch(items, t);
    if (!b || lineRef.current?.id === b.id) return;
    const slot = { id: b.id, bytes: null as ArrayBuffer | null, said: false };
    lineRef.current = slot;
    void fetchHost(hostBreakUrl(channelId, b.track.id, b.ends_ms, "line")).then((bytes) => {
      slot.bytes = bytes;
    });
  }, [useStream, cloudHosts, webOn, items, t, channelId]);
  /** Since when this break is silent (this device's clock): a song heard a little late ends first. */
  const silentRef = useRef<{ id: number; since: number } | null>(null);
  useEffect(() => {
    if (useStream || !cloudHosts || !webOn || !cur || cur.kind !== "host" || !at?.started) return;
    const slot = lineRef.current;
    const speaker = speakerRef.current;
    const audio = audioRef.current;
    if (!slot || slot.id !== cur.id || slot.said || !audio || (!audio.paused && !audio.ended)) return;
    if (silentRef.current?.id !== cur.id) silentRef.current = { id: cur.id, since: Date.now() };
    if (!slot.bytes || !speaker || !nextSong || Date.now() - silentRef.current.since < breath(ahead, cur.ends_ms - cur.starts_ms)) return;
    slot.said = true;
    const item = cur;
    const fits = (seconds: number): boolean => {
      if (!tunedRef.current || lineRef.current !== slot) return false;
      const left = item.ends_ms - (Date.now() + skewRef.current);
      const move = planHandover({ leftMs: left, breakMs: item.ends_ms - item.starts_ms, lineMs: seconds * 1000, canFade: canTurnDown(audio) });
      if (move === null) return false;
      // The next song is due exactly when its fade-in begins.
      if (move >= 0) setAhead((n) => n + move);
      else owedRef.current = { id: item.id, ms: -move };
      return true;
    };
    void speaker.play(slot.bytes, volume, fits, false);
  }, [useStream, cloudHosts, webOn, cur, at?.started, nextSong, ahead, t, volume]);

  // The next song starts under the host's last words: silent at first, and up as they finish. Then the second host: asked
  // once for a few words, played over the song's first seconds with the song turned down.
  useEffect(() => {
    if (useStream || !cloudHosts || !webOn || !cur || cur.kind !== "song" || !at?.started) return;
    if (tagAskedFor.current === cur.id) return;
    tagAskedFor.current = cur.id;
    const speaker = speakerRef.current;
    const audio = audioRef.current;
    if (!speaker || !audio) return;
    const item = cur;
    const offset = () => offsetSeconds(item, Date.now() + skewRef.current);
    if (offset() > 4 || !canTurnDown(audio)) return;
    speaker.rise();
    void (async () => {
      const bytes = await fetchHost(hostBreakUrl(channelId, item.track.id, item.starts_ms, "tag"));
      if (!bytes) return;
      // One at a time: the first host is still finishing.
      for (let i = 0; i < 40 && speaker.talking(); i++) await new Promise((go) => setTimeout(go, 150));
      if (tagAskedFor.current !== item.id || loadedFor.current !== item.id || audio.paused) return;
      await speaker.play(bytes, volume, (s) => tunedRef.current && tagFits(offset(), s, item.track.duration_ms / 1000), true);
    })();
  }, [useStream, cloudHosts, webOn, cur, at?.started, channelId, volume]);
  // A pause, the stream, another channel or hosts off: stop talking and bring the song back up.
  useEffect(() => {
    if (webOn && !useStream && cloudHosts) return;
    speakerRef.current?.stop();
    lineRef.current = null;
  }, [webOn, useStream, cloudHosts]);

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
      speakerRef.current?.stop();
    },
    [],
  );

  /** Android app: the phone's player tunes in (it picks the stream or the clock on its own). */
  const tuneInNative = () => {
    setBlocked(false);
    setFailedId(null);
    // With channels, ask for this one; if the phone does not know it, play its saved pick instead.
    const start = channelsOn ? nativePlayer.startRadio(channelId).catch(() => nativePlayer.startRadio()) : nativePlayer.startRadio();
    void start.catch(() => {
      setTunedIn(false);
      setBlocked(true);
    });
    setTunedIn(true);
    setEngaged(true);
    resync();
  };
  const tuneIn = () => {
    playLock.claim(RADIO_LOCK_ID);
    if (native) return tuneInNative();
    setBlocked(false);
    setFailedId(null);
    if (hosts) readyHosts();
    const audio = audioRef.current;
    soonRef.current = true;
    if (audio) loadedFor.current = null;
    if (audio && cur && onNow) {
      startSong(cur);
    } else if (audio && nextSong && nextSong.starts_ms - (Date.now() + skewRef.current) < SOON_MS) {
      // A host break is on: the song after it starts now.
      startEarly(nextSong);
    } else if (audio) {
      // Nothing to hear yet: start (and stop) the player inside this tap so the next song may play.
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
    setTunedIn(true);
    setEngaged(true);
    resync();
  };
  const tuneInStream = () => {
    playLock.claim(RADIO_LOCK_ID);
    if (native) return tuneInNative();
    setBlocked(false);
    setTunedIn(true);
    setEngaged(true);
  };
  const resume = () => (useStream ? tuneInStream() : tuneIn());
  /** Goes quiet. leavePhone: the phone already plays something else, so its player is not to be cleared. */
  const quiet = (leavePhone: boolean) => {
    playLock.release(RADIO_LOCK_ID);
    setTunedIn(false);
    if (native && !leavePhone) void nativePlayer.stopRadio();
    audioRef.current?.pause();
    loadedFor.current = null;
    soonRef.current = false;
    setAhead(0);
    owedRef.current = null;
    speakerRef.current?.stop();
  };
  const pause = () => quiet(false);
  const stop = () => {
    pause();
    setBlocked(false);
    setEngaged(false);
  };
  const changeHosts = (on: boolean) => {
    setHosts(on);
    saveHostsPref(on);
    if (on) readyHosts();
    else speakerRef.current?.stop();
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    saveVolume(v);
  };
  const selectChannel = (id: string) => {
    const next = channelsOn ? resolveChannelId(id, channels) : FLAGSHIP_CHANNEL;
    saveChannelPref(next);
    setChannelPref(next);
    if (next === channelId) return;
    setBlocked(false);
    if (native) {
      // The phone saves the pick (the car and the lock screen follow it) and, if playing, switches now.
      const prev = channelId;
      void (async () => {
        try {
          const rc = await nativePlayer.setRadioChannel(next);
          if (rc?.onAir) nativeChannelSeen.current = normalizeChannelId(rc.onAir);
        } catch {
          // Older app build or a channel the phone does not know: it keeps playing the old one, so show that.
          if (tunedRef.current) {
            saveChannelPref(prev);
            setChannelPref(prev);
          }
        }
      })();
      return;
    }
    const audio = audioRef.current;
    if (audio && loadedFor.current !== null) audio.pause();
    loadedFor.current = null;
    speakerRef.current?.stop();
    lineRef.current = null;
    // Coming off the stream onto a clock channel: start (and stop) the clock's player inside this tap,
    // so the browser lets the new channel's song play when it arrives.
    const target = channels.find((c) => c.id === next);
    if (tunedIn && audio && useStream && target && !target.live) {
      const cached = qc.getQueryData<RadioSync>(radioKeys.channelNow(next));
      const first = cached?.now.items.find((x) => x.kind === "song");
      if (first) {
        audio.src = audioUrl(playKey(first.track));
        audio.muted = true;
        audio
          .play()
          .then(() => {
            if (loadedFor.current === null) audio.pause();
          })
          .catch(() => {})
          .finally(() => {
            audio.muted = false;
          });
      }
    }
    if (tunedIn && hosts) readyHosts();
  };

  /* ---------------- what is on ---------------- */
  const song = cur ? (cur.kind === "song" ? cur : (items.slice(at!.index + 1).find((x) => x.kind === "song" && x.track.id === cur.track.id) ?? null)) : null;
  const songPlaying = tunedIn && cur?.kind === "song" && Boolean(at?.started) && failedId !== cur?.id;
  const clockOnAir = Boolean(sync?.now.on_air && cur);
  const channelName = channel?.name ?? sync?.now.channel?.name ?? STATION_NAME;

  // The block on air: the deck's own word while the stream plays, else the lineup's clock.
  const clockBlock = currentBlock(channel, t, tz, sync?.now.block ?? null);
  const deckBlock = useStream ? (streamNow.data?.block ?? null) : null;
  const block: RadioBlockRef | null = deckBlock
    ? {
        id: deckBlock.id,
        name: deckBlock.name,
        tagline: clockBlock?.id === deckBlock.id ? clockBlock.tagline : null,
        starts_ms: clockBlock?.starts_ms ?? t,
        ends_ms: deckBlock.ends_ms && deckBlock.ends_ms > t ? deckBlock.ends_ms : (clockBlock?.ends_ms ?? t),
      }
    : clockBlock;
  const nextBlock = channel?.blocks.length ? nextBlockAfter(channel.blocks, t, tz) : (sync?.now.next_block ?? channel?.block_next ?? null);
  const rawInfo: RadioNowInfo = !active ? NOTHING_ON : useStream ? streamNowInfo(showing, tunedIn) : clockNowInfo(song, tunedIn, clockOnAir);
  // Keep the same object while the four fields stay the same, so useRadioNow readers do not redraw every tick.
  const infoRef = useRef<RadioNowInfo>(NOTHING_ON);
  if (!sameNow(infoRef.current, rawInfo)) infoRef.current = rawInfo;
  const info = infoRef.current;

  const coverSong = useStream ? (showing?.song_id ? { id: showing.song_id, cover_url: null } : null) : song?.track.song_id ? { id: song.track.song_id, cover_url: song.track.cover_url ?? null } : null;
  const cover = useSongCover(active ? coverSong : null);

  /* ---------------- what is heard this instant, for the visualizer ---------------- */
  const onAirId = coverSong?.id ?? null;
  const levels = useLevels(active ? onAirId : null);
  const lineLevels = useRef<{ of: AudioBuffer; levels: Levels } | null>(null);
  // Android app: the phone plays the host's line itself. The page reads the same file to measure it, and plays nothing.
  const nativeLine = useRef<{ id: number; levels: Levels | null } | null>(null);
  useEffect(() => {
    if (!native || !tunedIn || useStream || !hostsAvailable) return;
    const b = lineToFetch(items, t);
    if (!b || nativeLine.current?.id === b.id) return;
    const slot = { id: b.id, levels: null as Levels | null };
    nativeLine.current = slot;
    void fetchHost(hostBreakUrl(channelId, b.track.id, b.ends_ms, "line")).then(async (bytes) => {
      if (!bytes) return;
      const heard = await new OfflineAudioContext(1, RATE, RATE).decodeAudioData(bytes).catch(() => null);
      if (heard) slot.levels = new Levels(measure(heard.getChannelData(0), heard.sampleRate));
    });
  }, [native, tunedIn, useStream, hostsAvailable, items, t, channelId]);
  /** The second of a song this device plays, or the station's clock while it plays nothing. */
  const heardAt = (it: RadioItem, now: number): { at: number; on: boolean } => {
    const clock = offsetSeconds(it, now);
    if (native) {
      const phone = nativeHeard.current;
      const on = tunedIn && phone !== null && phone.st.playing && phone.st.radio === true;
      const said = on ? (phone.st.position + performance.now() - phone.at) / 1000 : clock;
      return { at: Math.abs(said - clock) < 6 ? said : clock, on };
    }
    const audio = audioRef.current;
    const on = tunedIn && audio !== null && !audio.paused && audio.readyState > 2 && loadedFor.current === it.id;
    return { at: on ? audio.currentTime : clock, on };
  };
  const soundRef = useRef<() => Sound | null>(() => null);
  soundRef.current = () => {
    const now = Date.now() + skewRef.current;
    const station = channelId;
    if (useStream) {
      if (!levels || !showing?.started_at || !pdtRef.current) return levels ? { levels, t: 0, p: 0, on: false, station } : null;
      const t = (pdtRef.current.pdt + (performance.now() - pdtRef.current.at) - showing.started_at) / 1000;
      return { levels, t, p: t / levels.seconds, on: tunedIn && t < levels.seconds, station };
    }
    if (!cur) return null;
    if (cur.kind === "host") {
      // The host's line is already decoded to be played, so it is measured here, once.
      const phone = nativeHeard.current;
      if (native) {
        // The phone says the line; the page has measured the same file (below).
        const mine = nativeLine.current?.id === cur.id ? nativeLine.current.levels : null;
        if (!mine || !phone?.st.playing || !phone.st.currentId?.startsWith("host:")) return null;
        const t = (phone.st.position + performance.now() - phone.at) / 1000;
        return { levels: mine, t, p: Math.min(1, t / mine.seconds), on: true, station };
      }
      const said = speakerRef.current?.saying();
      if (!said) return null;
      if (lineLevels.current?.of !== said.buffer) lineLevels.current = { of: said.buffer, levels: new Levels(measure(said.buffer.getChannelData(0), said.buffer.sampleRate)) };
      return { levels: lineLevels.current.levels, t: said.t, p: Math.min(1, said.t / said.buffer.duration), on: true, station };
    }
    if (!levels) return null;
    const { at: heard, on } = heardAt(cur, now);
    const t = Math.min(levels.seconds, heard);
    return { levels, t, p: t / (cur.track.duration_ms / 1000), on, station };
  };
  const sound = useCallback(() => soundRef.current(), []);
  // Where the song on the shared clock is, for comments that point at a second of it (lib/radioPlace.ts).
  const placeRef = useRef<AskRadioPlace>(() => null);
  placeRef.current = (songId) => {
    if (!songId || useStream || !clockOnAir || cur?.kind !== "song" || cur.track.song_id !== songId) return null;
    const now = Date.now() + skewRef.current;
    const length = cur.track.duration_ms / 1000;
    // Between two ticks the song may just have run out.
    if (now < cur.starts_ms || now >= cur.ends_ms) return null;
    const h = heardAt(cur, now);
    return { at: Math.max(0, Math.min(length, h.at)), length, heard: h.on && failedId !== cur.id };
  };
  const place = useCallback<AskRadioPlace>((songId) => placeRef.current(songId), []);

  /* ---------------- listening time for the owner console (src/lib/track.ts) ---------------- */
  // One radio_listen ping a minute while radio audio is actually sounding (a clock host break counts:
  // the listener is tuned in and the song comes right after). Pausing stops the pings.
  const listenRef = useRef({ channelId, songId: null as string | null, hostBreak: false });
  listenRef.current = {
    channelId,
    songId: (useStream ? showing?.song_id : song?.track.song_id) ?? null,
    hostBreak: !useStream && cur?.kind === "host",
  };
  useEffect(() => {
    if (!tunedIn) return;
    const id = window.setInterval(() => {
      const sounding = Array.from(document.querySelectorAll<HTMLAudioElement>("audio[data-onus-radio]")).some((a) => !a.paused);
      const l = listenRef.current;
      if (!sounding && !l.hostBreak) return;
      track("radio_listen", { channel_id: l.channelId, song_id: l.songId ?? undefined });
    }, 60_000);
    return () => window.clearInterval(id);
  }, [tunedIn]);

  /* ---------------- the listener's own history and visits (history.ts, radioVisits.ts) ---------------- */
  // The song on now, only while radio audio really sounds. A host's words are not a song. The phone's own player keeps
  // its own log (native/heardBridge.ts), so nothing is noted here for it.
  const heardRef = useRef<() => HeardNow | null>(() => null);
  heardRef.current = () => {
    const songId = useStream ? showing?.song_id : cur?.kind === "song" ? cur.track.song_id : null;
    if (!webOn || !songId) return null;
    const sounding = Array.from(document.querySelectorAll<HTMLAudioElement>("audio[data-onus-radio]")).some((a) => !a.paused && a.readyState > 2 && !a.muted && a.volume > 0);
    return sounding ? { song: songId, channel: channelId } : null;
  };
  useEffect(() => heardFrom("radio", () => heardRef.current()), []);
  useRadioVisit(channelId, tunedIn && lineupSettled, { sounding: true, alongside: native });

  /* ---------------- one sound at a time (playLock.ts) ---------------- */
  // Every <audio> and <video> on the site joins the play lock. The radio is one more player in it:
  // when anything else starts (a song, a video, a Suno or TikTok player), the radio pauses, which also
  // stops the stream, the shared clock's song and the hosts. In the Android
  // app pause() also stops the phone's own player through its bridge (nativePlayer.stopRadio).
  const tunedRef = useRef(tunedIn);
  tunedRef.current = tunedIn;
  const pauseRef = useRef(pause);
  pauseRef.current = pause;
  const quietRef = useRef(quiet);
  quietRef.current = quiet;
  useEffect(() => installMediaLock(document), []);
  useEffect(
    () =>
      playLock.register(RADIO_LOCK_ID, () => {
        // Songs started from the car reach the page after the phone switched to them: leave them playing.
        if (tunedRef.current) quietRef.current(songLoaded());
      }),
    [],
  );

  // The sleep timer: "this song" is the one on air, or the one the host is introducing. The stream does not say when a song ends.
  const songOnRef = useRef<{ key: string; ends: number | null } | null>(null);
  songOnRef.current = useStream ? (showing ? { key: `${showing.song_id ?? ""}|${showing.title ?? ""}`, ends: null } : null) : song ? { key: String(song.id), ends: song.ends_ms } : null;
  useEffect(
    () =>
      registerSleepTarget(RADIO_LOCK_ID, {
        playing: () => tunedRef.current,
        song: () => {
          const on = songOnRef.current;
          return on && { key: on.key, leftMs: on.ends === null ? null : Math.max(0, on.ends - (Date.now() + skewRef.current)) };
        },
        level: setSleepLevel,
        pause: () => pauseRef.current(),
      }),
    [],
  );

  /* ---------------- lock screen and car display (Media Session) ---------------- */
  const resumeRef = useRef(resume);
  resumeRef.current = resume;
  const msTitle = engaged ? (info.title ?? (useStream ? (showing ? streamFallbackTitle(showing.kind) : "The ONUS stream") : channelName)) : null;
  const msArtist = info.artist ? `${info.artist} on ${channelName}` : channelName;
  useEffect(() => {
    if (native || typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    if (!msTitle) {
      navigator.mediaSession.metadata = null;
      return;
    }
    // With no cover, the ONUS app icons, so the notification and lock screen show the mark.
    const origin = window.location.origin;
    const artwork: MediaImage[] = cover
      ? [{ src: cover, sizes: "512x512" }]
      : [
          { src: `${origin}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
          { src: `${origin}/icons/icon-512.png`, sizes: "512x512", type: "image/png" },
        ];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: msTitle,
      artist: msArtist,
      album: channelName,
      artwork,
    });
  }, [msTitle, msArtist, cover, channelName]);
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
    lineupQuery: lineup,
    channels,
    channelId,
    channel,
    channelName,
    liveChannel,
    tz,
    block,
    nextBlock,
    selectChannel,
    engaged,
    tunedIn,
    blocked,
    failedId,
    volume: picked,
    hosts,
    hostsAvailable,
    changeHosts,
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
    sound,
    // On the live stream, app builds before this one do not say which second they play.
    measured: levels === undefined ? undefined : levels !== null && !(native && useStream && nativeState !== null && !("programTime" in nativeState)),
    tuneIn,
    tuneInStream,
    resume,
    pause,
    stop,
    changeVolume,
    resync,
    watch,
  };

  return (
    <PlayerContext.Provider value={value}>
      <RadioPlaceContext.Provider value={place}>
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
            onProgramTime={heardPdt}
            onBlocked={() => {
              setTunedIn(false);
              setBlocked(true);
            }}
          />
          {children}
        </NowContext.Provider>
      </RadioPlaceContext.Provider>
    </PlayerContext.Provider>
  );
}
