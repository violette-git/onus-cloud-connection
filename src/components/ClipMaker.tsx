/**
 * Makes a 15 second video of a song for TikTok, Reels, Shorts and stories, on the artist's own song page.
 * Everything happens in this browser (src/lib/clip): the picture is drawn on a canvas, the sound is the song's own
 * file, and the finished video goes to the person's downloads or share sheet. Nothing is uploaded.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clapperboard, Download, ExternalLink, Pause, Play, RotateCcw, Share2, Square, X } from "lucide-react";
import { ClipError, ClipPlayer, recorderType, type ClipTrouble } from "../lib/clip/record";
import { calmLevels, prepareClip, type ClipLevels, type ClipScene } from "../lib/clip/draw";
import { useDisplayPrefs } from "../lib/displayPrefs";
import { fetchSongGameStatus, guessKeys } from "../lib/features/guessGame";
import { clock } from "../lib/features/guessLogic";
import { CLIP_S, bestMoment, clampStart, clipEnding, clipLength, clipPage, firstStart, type ClipLook, type ClipShape } from "../lib/features/new/clip";
import { FLYER_STUCK, download, flyerFilename, shareOrDownload } from "../lib/flyer";
import { useLevels } from "../lib/levels/levels";
import { aiTag, madeTag } from "../lib/models";
import { isOnusApp } from "../lib/socialAuthCore";
import { track } from "../lib/track";
import type { Song } from "../lib/types";
import { usePlaySource } from "../lib/usePlayLock";
import { canShareFiles } from "../native/onusShare";
import { useToast } from "./Toast";
import { Button, buttonClass, cx } from "./ui";

const SHAPES: Array<{ id: ClipShape; name: string; note: string }> = [
  { id: "tall", name: "Tall", note: "TikTok, Reels, Shorts, stories" },
  { id: "square", name: "Square", note: "Feeds and chats" },
];
const LOOKS: Array<{ id: ClipLook; name: string; note: string }> = [
  { id: "signal", name: "Signal", note: "Dots over your cover" },
  { id: "print", name: "Print", note: "Your cover slips its inks" },
  { id: "tape", name: "Tape", note: "Your title, big" },
];

const SORRY: Record<ClipTrouble, string> = {
  hidden: "The clip stopped because ONUS left the screen. Keep this page open for 15 seconds, then make it again.",
  stopped: "Stopped. Nothing was saved.",
  sound: "The song would not play just now. Check your connection, then try again.",
  recorder: "This browser could not write the video. Press Make the clip again. If that fails too, open this page in Chrome or Safari.",
};

type Phase = "idle" | "playing" | "recording" | "done";
interface Video {
  blob: Blob;
  url: string;
  name: string;
  seconds: number;
}

interface Props {
  song: Song;
  /** The address of the song's own confirmed file, the small copy when there is one. */
  src: string;
  durationMs: number;
  onClose: () => void;
}

export default function ClipMaker(props: Props) {
  // The phone app's own window can record a video, but only the app itself can save or share it. Older installs can't.
  if (typeof navigator !== "undefined" && isOnusApp(navigator.userAgent) && !(canShareFiles() && recorderType())) return <InTheBrowser {...props} />;
  return <Maker {...props} />;
}

function Panel({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
    head.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, []);
  return (
    <section id="clip" className="card scroll-mt-24 p-4 sm:p-6" aria-labelledby="clip-h">
      <div className="flex items-start justify-between gap-3">
        <h2 id="clip-h" ref={head} tabIndex={-1} className="flex !min-h-[44px] items-center gap-2.5 text-2xl focus:outline-none">
          <Clapperboard className="h-6 w-6 shrink-0 text-accent-text" aria-hidden /> Make a video clip
        </h2>
        <Button variant="ghost" className="-mr-2 -mt-1 w-11 shrink-0 !px-0" onClick={onClose} aria-label="Close the clip maker">
          <X className="h-5 w-5" aria-hidden />
        </Button>
      </div>
      {children}
    </section>
  );
}

function InTheBrowser({ song, onClose }: Props) {
  return (
    <Panel onClose={onClose}>
      <p className="mt-2 text-sm text-fg-soft">Clips are made in your phone's browser, so they can be saved and shared. Sign in there if it asks.</p>
      <a href={clipPage(song.id)} className={buttonClass("primary", "md", "mt-4")}>
        <ExternalLink className="h-4 w-4" aria-hidden /> Open the clip maker
      </a>
    </Panel>
  );
}

function Maker({ song, src, durationMs, onClose }: Props) {
  const [prefs] = useDisplayPrefs();
  const toast = useToast();
  const measured = useLevels(song.id);
  const game = useQuery({ queryKey: guessKeys.songStatus(song.id), queryFn: () => fetchSongGameStatus(song.id), staleTime: 30_000, retry: false });

  const [heard, setHeard] = useState(0);
  const duration = heard || durationMs / 1000 || measured?.seconds || 0;
  const levels = useMemo<ClipLevels>(() => measured ?? calmLevels(duration || 180), [measured, duration]);

  const [shape, setShape] = useState<ClipShape>("tall");
  const [look, setLook] = useState<ClipLook>("signal");
  const [picked, setPicked] = useState<number | null>(null);
  const start = picked === null ? firstStart(duration, game.data?.hook_start_ms) : clampStart(picked, duration);
  const length = clipLength(duration - start);

  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [video, setVideo] = useState<Video | null>(null);
  const [scene, setScene] = useState<ClipScene | null>(null);
  const [badTypes, setBadTypes] = useState<string[]>([]);
  const type = useMemo(() => recorderType(badTypes), [badTypes]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const strip = useRef<HTMLCanvasElement>(null);
  const player = useRef<ClipPlayer | null>(null);
  /** Counts the starts, so one that was cut off by the next does not end that one's state. */
  const turn = useRef(0);
  const { claim, release } = usePlaySource("clip", () => player.current?.stop());
  const still = prefs.reduceMotion || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const p = new ClipPlayer(src);
    p.onLength(setHeard);
    player.current = p;
    return () => {
      player.current = null;
      p.dispose();
    };
  }, [src]);
  useEffect(() => () => void (video && URL.revokeObjectURL(video.url)), [video]);

  const { id, title, made_with, model_version, ai_level } = song;
  const handle = song.owner?.handle;
  useEffect(() => {
    let here = true;
    const tags = [madeTag(made_with, model_version)?.text, aiTag(ai_level)?.short].filter((t): t is string => Boolean(t));
    prepareClip({ songId: id, title, handle, tags, url: `https://onus.social/songs/${id}`, simple: prefs.simple }, shape, look).then(
      (s) => here && setScene(s),
      () => here && setTrouble("This browser could not draw the clip. Open this page in Chrome or Safari."),
    );
    return () => {
      here = false;
    };
  }, [id, title, handle, made_with, model_version, ai_level, prefs.simple, shape, look]);

  /** Read fresh for every picture, so a new look shows in the middle of a preview. */
  const now = useRef({ scene, levels, start, length, duration });
  now.current = { scene, levels, start, length, duration };

  const drawStrip = useCallback((at: number | null) => {
    const c = strip.current;
    const x = c?.getContext("2d");
    if (!c || !x || !c.clientWidth) return;
    const { levels: l, start: s, length: long, duration: all } = now.current;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!all) return;
    const left = (s / all) * w;
    const wide = Math.max(4, (long / all) * w);
    x.fillStyle = "rgb(215 255 63 / 0.14)";
    x.fillRect(left, 0, wide, h);
    const bars = Math.floor(w / 5);
    for (let i = 0; i < bars; i++) {
      const cx = i * 5 + 1;
      let v = 0;
      for (let k = 0; k < 4; k++) v += (l.low(((i + k / 4) / bars) * all) * 2 + l.at(6, ((i + k / 4) / bars) * all)) / 12;
      const tall = Math.max(2, Math.pow(v, 1.4) * (h - 12));
      x.fillStyle = cx >= left && cx <= left + wide ? "#d7ff3f" : "#7d7563";
      x.fillRect(cx, (h - tall) / 2, 3, tall);
    }
    x.strokeStyle = "#d7ff3f";
    x.lineWidth = 2;
    x.strokeRect(left + 1, 1, wide - 2, h - 2);
    if (at !== null) {
      x.fillStyle = "#f3eee2";
      x.fillRect(left + (at / long) * wide - 1, 0, 3, h);
    }
  }, []);

  const drawStill = useCallback(() => {
    const c = canvas.current;
    const { scene: s, levels: l, start: from, length: long } = now.current;
    const x = c?.getContext("2d");
    if (!c || !x || !s) return;
    if (c.width !== s.layout.w || c.height !== s.layout.h) {
      c.width = s.layout.w;
      c.height = s.layout.h;
    }
    s.draw(x, l, from, bestMoment((t) => l.hit(t), from, long) - from, long);
  }, []);

  useEffect(() => {
    if (phase === "idle" || (phase === "playing" && still)) drawStill();
    if (phase === "idle") drawStrip(null);
  }, [phase, still, scene, levels, start, length, duration, drawStill, drawStrip]);
  useEffect(() => {
    if (!strip.current) return;
    const seen = new ResizeObserver(() => drawStrip(null));
    seen.observe(strip.current);
    return () => seen.disconnect();
  }, [drawStrip]);

  const run = async (record: boolean) => {
    const p = player.current;
    const c = canvas.current;
    const x = c?.getContext("2d");
    if (!p || !c || !x || !scene) return;
    setTrouble(null);
    setSeconds(0);
    setPhase(record ? "recording" : "playing");
    claim();
    const mine = ++turn.current;
    let shown = 0;
    const frame = (at: number) => {
      const { scene: s, levels: l, start: from, length: long } = now.current;
      if (!s) return;
      if (c.width !== s.layout.w || c.height !== s.layout.h) {
        c.width = s.layout.w;
        c.height = s.layout.h;
      }
      if (record || !still) s.draw(x, l, from, at, long);
      if (!still) drawStrip(at);
      if (Math.floor(at) !== shown) setSeconds((shown = Math.floor(at)));
    };
    try {
      const blob = await p.run(start, frame, record && type ? { canvas: c, type } : undefined);
      if (blob) {
        const name = flyerFilename(title, "clip", clipEnding(blob.type));
        setVideo({ blob, url: URL.createObjectURL(blob), name, seconds: Math.round(length) });
        setPhase("done");
      } else setPhase("idle");
    } catch (err) {
      if (turn.current !== mine) return;
      const why = err instanceof ClipError ? err.why : "recorder";
      if (record || why === "sound") setTrouble(SORRY[why]);
      if (record && why === "recorder" && type) setBadTypes((b) => [...b, type]);
      // Closing the panel stops the sound too; there is nothing left to show then.
      if (player.current === p) setPhase("idle");
    } finally {
      if (turn.current === mine) release();
    }
  };

  const move = (to: number) => {
    if (phase === "playing") player.current?.stop();
    setPicked(clampStart(to, duration));
  };
  const again = () => {
    setVideo(null);
    setPhase("idle");
  };

  /** The video is on its way out of the app: a big one takes a moment. */
  const [moving, setMoving] = useState(false);
  const busy = phase === "recording";
  const done = phase === "done" && video;
  const sharing = useMemo(() => {
    if (!video) return false;
    if (canShareFiles()) return true;
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    return Boolean(typeof nav.share === "function" && nav.canShare?.({ files: [new File([video.blob], video.name, { type: video.blob.type })] }));
  }, [video]);
  const save = async () => {
    if (!video || moving) return;
    setMoving(true);
    try {
      const how = await download(video.blob, video.name);
      if (how === "stuck") return toast.error(FLYER_STUCK);
      if (how === "cancelled") return;
      if (canShareFiles()) toast.success("Clip saved. Look in your phone's Downloads.");
      track("share", { props: { via: "clip" } });
    } catch {
      toast.error("The clip could not be saved. Check that your phone has room, then try again.");
    } finally {
      setMoving(false);
    }
  };
  const share = async () => {
    if (!video || moving) return;
    setMoving(true);
    try {
      const how = await shareOrDownload(video.blob, video.name, title, `https://onus.social/songs/${id}`);
      if (how === "stuck") return toast.error(FLYER_STUCK);
      if (how !== "cancelled") track("share", { props: { via: "clip" } });
    } catch {
      toast.error("The clip could not be shared. Try Save instead.");
    } finally {
      setMoving(false);
    }
  };

  const picture = "mx-auto block h-auto max-h-[46svh] w-auto max-w-full rounded-sm border border-ink-600 md:max-h-[min(80svh,27rem)]";
  return (
    <Panel onClose={onClose}>
      <p className="mt-1 max-w-prose text-sm text-fg-muted">
        {CLIP_S} seconds of your song with a moving picture, ready to post. It is made on this device and nothing is uploaded. Only you see this panel.
      </p>
      <div className="mt-5 grid items-start gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="relative min-w-0">
          <canvas ref={canvas} width={1080} height={shape === "tall" ? 1920 : 1080} role="img" aria-label={`Picture of the clip: ${title}, ${look} look`} className={cx(picture, done && "hidden", busy && still && "opacity-0")} />
          {busy && still && <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-fg-soft">Your clip is being made. The moving picture is hidden here.</p>}
          {done && <video src={video.url} controls playsInline className={picture} aria-label={`Your clip of ${title}`} />}
        </div>

        {done ? (
          <div className="min-w-0">
            <h3 className="text-lg">Your clip is ready</h3>
            <p className="mt-1 text-sm text-fg-muted">
              {clipEnding(video.blob.type).toUpperCase()}, {video.seconds} seconds, {Math.max(1, Math.round(video.blob.size / 100_000) / 10)} MB. Save it before you leave this page.
            </p>
            {clipEnding(video.blob.type) === "webm" && <p className="mt-2 text-sm text-fg-soft">This browser saves WebM video, and some apps only take MP4. For those, make the clip in Chrome or Safari.</p>}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button onClick={() => void save()} loading={moving}>
                <Download className="h-4 w-4" aria-hidden /> Save
              </Button>
              {sharing && (
                <Button variant="secondary" disabled={moving} onClick={() => void share()}>
                  <Share2 className="h-4 w-4" aria-hidden /> Share
                </Button>
              )}
              <Button variant="ghost" onClick={again}>
                <RotateCcw className="h-4 w-4" aria-hidden /> Make another
              </Button>
            </div>
          </div>
        ) : (
          <div className="min-w-0 space-y-5">
            <div>
              <label htmlFor="clip-start" className="field-label">
                Starts at {clock(start * 1000)}, ends at {clock((start + length) * 1000)}
              </label>
              <div className="relative h-16">
                <canvas ref={strip} aria-hidden className="absolute inset-0 h-full w-full" />
                <input
                  id="clip-start"
                  type="range"
                  min={0}
                  max={clampStart(duration, duration)}
                  step={0.1}
                  value={start}
                  disabled={busy || !duration}
                  onChange={(e) => move(Number(e.target.value))}
                  aria-valuetext={`${clock(start * 1000)} into the song`}
                  className="peer absolute inset-0 h-full w-full cursor-pointer touch-pan-y opacity-0 disabled:cursor-default"
                />
                <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-sm peer-focus-visible:ring-2 peer-focus-visible:ring-accent-ring" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="secondary" className="!px-3.5" disabled={busy || start <= 0} onClick={() => move(start - 1)} aria-label="Start 1 second earlier">
                  -1 s
                </Button>
                <Button variant="secondary" className="!px-3.5" disabled={busy || start >= clampStart(duration, duration)} onClick={() => move(start + 1)} aria-label="Start 1 second later">
                  +1 s
                </Button>
                <Button variant="secondary" className="!px-3.5" disabled={busy || !scene} onClick={() => (phase === "playing" ? player.current?.stop() : void run(false))}>
                  {phase === "playing" ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />} {phase === "playing" ? "Stop" : "Play this part"}
                </Button>
              </div>
            </div>

            <Pick legend="Shape" name="clip-shape" options={SHAPES} value={shape} onPick={setShape} disabled={busy} />
            <Pick legend="Look" name="clip-look" options={LOOKS} value={look} onPick={setLook} disabled={busy} />

            {measured === null && <p className="text-sm text-fg-muted">The dots follow your song once ONUS has measured it, within an hour of adding the file. Until then they move slowly.</p>}

            {busy ? (
              <div>
                <div role="progressbar" aria-label="Making the clip" aria-valuemin={0} aria-valuemax={Math.round(length)} aria-valuenow={seconds} className="h-3 w-full border-[1.5px] border-line">
                  <div className="h-full bg-accent" style={{ width: `${Math.min(100, (seconds / length) * 100)}%` }} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <Button variant="secondary" onClick={() => player.current?.stop()}>
                    <Square className="h-4 w-4" aria-hidden /> Stop
                  </Button>
                  <p className="font-mono text-sm tabular-nums text-fg-soft">
                    {seconds} of {Math.round(length)} s
                  </p>
                </div>
              </div>
            ) : type ? (
              <Button size="lg" disabled={!scene || !duration} onClick={() => void run(true)}>
                <Clapperboard className="h-5 w-5" aria-hidden /> Make the clip
              </Button>
            ) : (
              <p className="border-l-2 border-warn pl-3 text-sm text-fg-soft">This browser cannot record video. Open this page in Chrome or Safari, on a computer or a phone.</p>
            )}
          </div>
        )}
      </div>
      <p role="status" className={cx("text-sm text-fg-soft", (busy || trouble) && "mt-4")}>
        {busy ? "Your song plays while the clip is made. Keep this page open." : trouble}
        {done && <span className="sr-only">Your clip is ready. Save or share it.</span>}
      </p>
    </Panel>
  );
}

function Pick<T extends string>({ legend, name, options, value, onPick, disabled }: { legend: string; name: string; options: Array<{ id: T; name: string; note: string }>; value: T; onPick: (v: T) => void; disabled: boolean }) {
  return (
    <fieldset disabled={disabled} className="min-w-0 disabled:opacity-50">
      <legend className="field-label">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.id}
            className={cx(
              "flex !min-h-[44px] cursor-pointer flex-col justify-center rounded border-[1.5px] px-3 py-1.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-ring",
              value === o.id ? "border-accent bg-accent-soft" : "border-line hover:border-fg",
            )}
          >
            <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => onPick(o.id)} className="sr-only" />
            <span className="text-sm font-semibold text-fg">{o.name}</span>
            <span className="text-xs text-fg-muted">{o.note}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
