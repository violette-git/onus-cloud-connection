/**
 * Records a clip in the browser, in real time: the canvas and the song's own file go into one MediaRecorder.
 * Nothing is uploaded. The sound comes from one <audio> element that streams only the part it plays, so a very long
 * song costs no more memory than a short one.
 */
import { clipLength, clipType, fade } from "../features/new/clip";

export type ClipTrouble = "hidden" | "stopped" | "sound" | "recorder";

export class ClipError extends Error {
  readonly why: ClipTrouble;
  constructor(why: ClipTrouble) {
    super(`The clip stopped: ${why}.`);
    this.why = why;
  }
}

/** The video type this browser writes, or null when it cannot record a canvas at all. `not`: types that failed before. */
export function recorderType(not: readonly string[] = []): string | null {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  if (typeof AudioContext === "undefined" || !("createMediaStreamDestination" in AudioContext.prototype)) return null;
  return clipType((t) => !not.includes(t) && MediaRecorder.isTypeSupported(t));
}

const BITS = 8_000_000;
/** Shortest time between two drawings (ms): 30 a second on a 60 Hz screen. */
const FRAME_MS = 24;
/** How long the sound may take to arrive, at the start or after a gap. */
const WAIT_MS = 20_000;

function once(el: HTMLMediaElement, type: string): Promise<void> {
  return new Promise((ok, no) => {
    const done = (fn: () => void) => () => {
      window.clearTimeout(timer);
      el.removeEventListener(type, good);
      el.removeEventListener("error", bad);
      fn();
    };
    const good = done(ok);
    const bad = done(() => no(new ClipError("sound")));
    const timer = window.setTimeout(bad, WAIT_MS);
    el.addEventListener(type, good);
    el.addEventListener("error", bad);
  });
}

export class ClipPlayer {
  private audio = new Audio();
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  /** Stops what plays now, with the reason. */
  private end: ((why: ClipTrouble) => void) | null = null;
  private src: string;

  constructor(src: string) {
    this.src = src;
    this.audio.preload = "metadata";
    this.audio.src = src;
  }

  /** The song's length once the browser knows it. */
  onLength(tell: (seconds: number) => void): void {
    const say = () => Number.isFinite(this.audio.duration) && this.audio.duration > 0 && tell(this.audio.duration);
    this.audio.addEventListener("durationchange", say);
    say();
  }

  stop(why: ClipTrouble = "stopped"): void {
    this.end?.(why);
    this.audio.pause();
  }

  dispose(): void {
    this.stop();
    this.audio.removeAttribute("src");
    this.audio.load();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }

  /** Starts the song at `start`, silent. Must be called right from the press: phones allow sound only then. */
  private async begin(start: number): Promise<{ ctx: AudioContext; gain: GainNode }> {
    if (!this.ctx || !this.gain) {
      this.ctx = new AudioContext();
      this.gain = this.ctx.createGain();
      this.ctx.createMediaElementSource(this.audio).connect(this.gain);
      this.gain.connect(this.ctx.destination);
    }
    const { ctx, gain, audio } = this;
    gain.gain.cancelScheduledValues(0);
    gain.gain.value = 0;
    // After a failed load the address is asked for again.
    if (audio.error) audio.src = this.src;
    const awake = ctx.resume();
    const playing = audio.play();
    await Promise.all([awake, playing]).catch(() => {
      throw new ClipError("sound");
    });
    const there = once(audio, "seeked");
    audio.currentTime = start;
    await there;
    if (audio.readyState < 3) await once(audio, "canplay");
    return { ctx, gain };
  }

  /**
   * Plays the clip once and calls frame(at) for every picture, `at` in seconds from the clip's start.
   * With a canvas and a type it records them too and gives the finished video.
   */
  async run(start: number, frame: (at: number) => void, into?: { canvas: HTMLCanvasElement; type: string }): Promise<Blob | null> {
    this.stop();
    let trouble: ClipTrouble | null = null;
    let wake: () => void = () => undefined;
    const mine = (why: ClipTrouble) => {
      trouble ??= why;
      wake();
    };
    this.end = mine;
    const check = () => {
      if (trouble) throw new ClipError(trouble);
    };
    const { audio } = this;
    let recorder: MediaRecorder | null = null;
    let stream: MediaStream | null = null;
    let tap: MediaStreamAudioDestinationNode | null = null;
    let lock: WakeLockSentinel | null = null;
    const off: Array<() => void> = [];
    const on = (el: EventTarget, type: string, fn: () => void) => {
      el.addEventListener(type, fn);
      off.push(() => el.removeEventListener(type, fn));
    };
    try {
      frame(0);
      const { ctx, gain } = await this.begin(start).catch((err: unknown) => {
        check();
        throw err;
      });
      check();
      const length = clipLength(audio.duration - start);
      const parts: Blob[] = [];
      if (into) {
        // A hidden tab stops drawing, which would leave a frozen picture in the video.
        on(document, "visibilitychange", () => document.visibilityState === "hidden" && mine("hidden"));
        if (document.visibilityState === "hidden") mine("hidden");
        check();
        tap = ctx.createMediaStreamDestination();
        gain.connect(tap);
        stream = into.canvas.captureStream(30);
        const sound = tap.stream.getAudioTracks()[0];
        if (sound) stream.addTrack(sound);
        try {
          recorder = new MediaRecorder(stream, { mimeType: into.type, videoBitsPerSecond: BITS, audioBitsPerSecond: 192_000 });
          recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
          recorder.onerror = () => mine("recorder");
          recorder.start();
        } catch {
          throw new ClipError("recorder");
        }
        // Older browsers have none; then the person keeps the screen on.
        (navigator.wakeLock as WakeLock | undefined)?.request("screen").then(
          (l) => {
            if (this.end === mine) lock = l;
            else void l.release();
          },
          () => undefined,
        );
      }

      // A gap in the connection pauses the recorder with the song, so the video has no hole.
      let gap = 0;
      on(audio, "waiting", () => {
        gap = performance.now();
        if (recorder?.state === "recording") recorder.pause();
      });
      on(audio, "playing", () => {
        gap = 0;
        if (recorder?.state === "paused") recorder.resume();
      });
      let ended = false;
      on(audio, "ended", () => (ended = true));
      on(audio, "pause", () => !ended && !audio.ended && mine("stopped"));
      on(audio, "error", () => mine("sound"));

      await new Promise<void>((done) => {
        let last = 0;
        let base = audio.currentTime;
        let stamp = performance.now();
        let id = 0;
        wake = () => {
          cancelAnimationFrame(id);
          done();
        };
        if (trouble) return done();
        const tick = (ts: number) => {
          id = requestAnimationFrame(tick);
          if (last && ts - last < FRAME_MS) return;
          last = ts;
          if (gap) {
            stamp = ts;
            base = audio.currentTime;
            if (performance.now() - gap > WAIT_MS) mine("sound");
            return;
          }
          // Players say where they are now and then; the clock fills in between, so the dots glide.
          const guess = base + (ts - stamp) / 1000;
          if (Math.abs(guess - audio.currentTime) > 0.12) {
            base = audio.currentTime;
            stamp = ts;
          }
          const at = Math.max(0, base + (ts - stamp) / 1000 - start);
          gain.gain.linearRampToValueAtTime(fade(at, length), ctx.currentTime + 0.03);
          frame(Math.min(at, length));
          if (at >= length || ended) wake();
        };
        id = requestAnimationFrame(tick);
      });
      check();
      if (!recorder || !into) return null;
      const r = recorder;
      const saved = new Promise<void>((ok, no) => {
        r.onstop = () => ok();
        r.onerror = () => no(new ClipError("recorder"));
        window.setTimeout(() => no(new ClipError("recorder")), WAIT_MS);
      });
      r.stop();
      await saved;
      const video = new Blob(parts, { type: (r.mimeType || into.type).split(";")[0] });
      if (video.size < 1000) throw new ClipError("recorder");
      return video;
    } finally {
      off.forEach((fn) => fn());
      if (this.end === mine) {
        this.end = null;
        audio.pause();
      }
      if (recorder && recorder.state !== "inactive") {
        recorder.ondataavailable = null;
        recorder.stop();
      }
      stream?.getVideoTracks().forEach((t) => t.stop());
      if (tap) this.gain?.disconnect(tap);
      (lock as WakeLockSentinel | null)?.release().catch(() => undefined);
    }
  }
}
