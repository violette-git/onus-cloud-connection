/**
 * Plays the ONUS server stream (HLS). Safari and iOS play HLS natively; other browsers use hls.js,
 * loaded only when needed. While `playing` is false nothing is fetched. Any fatal error calls
 * onFail, and the Radio page falls back to the shared clock.
 */
import { useEffect, useRef } from "react";
import { STREAM_HLS_URL } from "../lib/features/radioStream";

type HlsLike = { destroy(): void; loadSource(src: string): void; attachMedia(el: HTMLMediaElement): void; on(ev: string, cb: (ev: string, data: { fatal?: boolean }) => void): void };

const FADE_MS = 600;

export function StreamPlayer({
  playing,
  volume,
  onFail,
  onBlocked,
}: {
  playing: boolean;
  /** 0 to 100 */
  volume: number;
  onFail: () => void;
  onBlocked: () => void;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volRef = useRef(volume);
  volRef.current = volume;
  const failRef = useRef(onFail);
  failRef.current = onFail;
  const blockedRef = useRef(onBlocked);
  blockedRef.current = onBlocked;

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

    if (audio.canPlayType("application/vnd.apple.mpegurl")) {
      audio.src = STREAM_HLS_URL;
      play();
    } else {
      void import("hls.js")
        .then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) return fail();
          const h = new Hls({ lowLatencyMode: false, liveSyncDurationCount: 3 }) as unknown as HlsLike;
          hls = h;
          h.on(Hls.Events.ERROR, (_ev, data) => {
            if (data?.fatal) fail();
          });
          h.loadSource(STREAM_HLS_URL);
          h.attachMedia(audio);
          play();
        })
        .catch(fail);
    }

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(fadeTimer);
      audio.removeEventListener("error", fail);
      audio.pause();
      hls?.destroy();
      audio.removeAttribute("src");
      audio.load();
    };
  }, [playing]);

  return <audio ref={audioRef} preload="none" className="hidden" />;
}
