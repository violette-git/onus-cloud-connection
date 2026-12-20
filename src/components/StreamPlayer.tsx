/**
 * Plays the ONUS server stream (HLS). hls.js plays it wherever the browser has Media Source Extensions
 * (Chrome, Edge, Firefox, Android, desktop Safari); the browser's own HLS player is used only where hls.js
 * cannot run (iPhone Safari). Newer Chrome also claims native HLS support, but its own player failed to
 * parse our master playlist on the owner's PC (Dec 20, 2026), so canPlayType alone no longer decides.
 * Any fatal error calls onFail, and the radio player (src/components/radio-player) falls back to the
 * shared clock.
 *
 * Kept close to the live edge (about two segments behind), with a gentle speed-up when it lags
 * and a jump forward when it falls far behind, after a stall, or when the tab comes back.
 * Every 500 ms it reports the program time (PROGRAM-DATE-TIME, UTC epoch ms) of the sample being
 * heard, so the page can show the song that is actually playing.
 */
import { useEffect, useRef } from "react";
import { STREAM_HLS_URL } from "../lib/features/radioStream";

type HlsFrag = { programDateTime: number | null; start: number };
type HlsData = { fatal?: boolean; details?: string; frag?: HlsFrag };
type HlsLike = {
  destroy(): void;
  loadSource(src: string): void;
  attachMedia(el: HTMLMediaElement): void;
  on(ev: string, cb: (ev: string, data: HlsData) => void): void;
  readonly liveSyncPosition: number | null;
  readonly playingDate: Date | null;
};

const FADE_MS = 600;
/** How often the program time is reported (ms). */
const PDT_TICK_MS = 500;
/** Seconds behind the live edge before a jump back to it, when the tab returns or after a stall. */
const JUMP_IF_BEHIND_S = 6;
/** A stall longer than this (ms) ends with a jump to the live edge. */
const LONG_STALL_MS = 2000;
/** Native HLS (Safari/iOS): how far behind the end of the seekable range to sit (s). */
const NATIVE_EDGE_S = 4;

/** hls.js settings for a low-delay live radio stream with 2 s segments, no LL-HLS parts. */
export const HLS_LIVE_CONFIG = {
  lowLatencyMode: false,
  liveSyncDurationCount: 2,
  liveMaxLatencyDurationCount: 5,
  maxLiveSyncPlaybackRate: 1.1,
  backBufferLength: 10,
  maxBufferLength: 12,
} as const;

export function StreamPlayer({
  playing,
  volume,
  onFail,
  onBlocked,
  onProgramTime,
}: {
  playing: boolean;
  /** 0 to 100 */
  volume: number;
  onFail: () => void;
  onBlocked: () => void;
  /** Program time (UTC epoch ms) of what is being heard, or null when unknown. */
  onProgramTime?: (pdtMs: number | null) => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volRef = useRef(volume);
  volRef.current = volume;
  const failRef = useRef(onFail);
  failRef.current = onFail;
  const blockedRef = useRef(onBlocked);
  blockedRef.current = onBlocked;
  const pdtRef = useRef(onProgramTime);
  pdtRef.current = onProgramTime;

  useEffect(() => {
    const audio = audioRef.current;
    if (audio && playing) audio.volume = volume / 100;
  }, [volume, playing]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !playing) return;
    let cancelled = false;
    let hls: HlsLike | null = null;
    let fadeTimer = 0;
    let pdtTimer = 0;
    let lastFrag: HlsFrag | null = null;
    let waitingSince = 0;
    let native = false;

    const fadeIn = () => {
      const target = volRef.current / 100;
      const start = performance.now();
      audio.volume = 0;
      const step = () => {
        if (cancelled) return;
        const k = Math.min(1, (performance.now() - start) / FADE_MS);
        audio.volume = target * k;
        if (k < 1) fadeTimer = window.requestAnimationFrame(step);
      };
      fadeTimer = window.requestAnimationFrame(step);
    };
    const play = () => {
      audio
        .play()
        .then(() => {
          if (!cancelled) fadeIn();
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if ((err as { name?: string })?.name === "NotAllowedError") blockedRef.current();
          else failRef.current();
        });
    };
    const fail = () => {
      if (!cancelled) failRef.current();
    };
    audio.addEventListener("error", fail);

    /** Where the live edge is (seconds on the media timeline), or null when not known yet. */
    const liveEdge = (): number | null => {
      if (hls) return hls.liveSyncPosition;
      if (native && audio.seekable.length > 0) return Math.max(0, audio.seekable.end(audio.seekable.length - 1) - NATIVE_EDGE_S);
      return null;
    };
    const jumpToLive = (force: boolean) => {
      const edge = liveEdge();
      if (edge == null || !Number.isFinite(edge)) return;
      if (force ? audio.currentTime < edge - 0.5 : audio.currentTime < edge - JUMP_IF_BEHIND_S) audio.currentTime = edge;
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") jumpToLive(false);
    };
    const onWaiting = () => {
      waitingSince = performance.now();
    };
    const onPlaying = () => {
      if (waitingSince && performance.now() - waitingSince > LONG_STALL_MS) jumpToLive(true);
      waitingSince = 0;
    };
    document.addEventListener("visibilitychange", onVisible);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);

    /** Program time of the sample being heard (UTC epoch ms), or null. */
    const programTime = (): number | null => {
      if (hls) {
        if (lastFrag?.programDateTime != null) return lastFrag.programDateTime + (audio.currentTime - lastFrag.start) * 1000;
        const d = hls.playingDate;
        return d ? d.getTime() : null;
      }
      const getStart = (audio as HTMLAudioElement & { getStartDate?: () => Date }).getStartDate;
      if (native && getStart) {
        const t = getStart.call(audio).getTime();
        if (Number.isFinite(t) && t > 0) return t + audio.currentTime * 1000;
      }
      return null;
    };
    let lastSent: number | null | undefined;
    pdtTimer = window.setInterval(() => {
      if (cancelled) return;
      const t = programTime();
      const v = t == null || !Number.isFinite(t) ? null : Math.round(t);
      if (v === lastSent) return;
      lastSent = v;
      pdtRef.current?.(v);
    }, PDT_TICK_MS);

    const startHls = (onUnsupported: () => void) => {
      void import("hls.js")
        .then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) return onUnsupported();
          const h = new Hls(HLS_LIVE_CONFIG) as unknown as HlsLike;
          hls = h;
          h.on(Hls.Events.ERROR, (_ev, data) => {
            if (data?.fatal) fail();
            else if (data?.details === "bufferStalledError") jumpToLive(true);
          });
          h.on(Hls.Events.FRAG_CHANGED, (_ev, data) => {
            if (data?.frag) lastFrag = { programDateTime: data.frag.programDateTime ?? null, start: data.frag.start };
          });
          h.loadSource(STREAM_HLS_URL);
          h.attachMedia(audio);
          play();
        })
        .catch(onUnsupported);
    };
    const canNative = audio.canPlayType("application/vnd.apple.mpegurl") !== "";
    const startNative = () => {
      native = true;
      audio.src = STREAM_HLS_URL;
      play();
    };
    // hls.js first; the browser's own player only where hls.js cannot run (iPhone Safari).
    startHls(() => (canNative ? startNative() : fail()));
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(fadeTimer);
      window.clearInterval(pdtTimer);
      pdtRef.current?.(null);
      document.removeEventListener("visibilitychange", onVisible);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("error", fail);
      audio.pause();
      hls?.destroy();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [playing]);

  // data-onus-radio: the site-wide radio player knows this element is its own (it pauses for other players, not this one).
  return <audio ref={audioRef} preload="none" data-onus-radio="" className="hidden" />;
}
