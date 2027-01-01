/**
 * The AI hosts on the shared clock channels, in the player. The channel's host says the break's line between two
 * songs, and the next song fades in under the last words (planHandover). The second host sometimes adds a few words
 * over the first seconds of that song, with the song turned down about 12 dB. Both come from /radio/host-break as mp3
 * files (src/radio/hosts.ts). Anything that goes wrong is a quiet break. The device's own speech is not used.
 *
 * Only the voice goes through Web Audio. The song stays a plain audio element whose volume is turned
 * down, so a phone that suspends Web Audio in the background can never silence the music.
 *
 * No runtime imports, so the node test (hostBreak.test.mjs) can load this file directly.
 */

/** How far the song is turned down under a host (dB), and the ramps down and back up (seconds). */
export const DUCK_DB = -12;
export const DUCK_DOWN_S = 0.4;
export const DUCK_UP_S = 0.9;
/** The line is fetched this long before the break starts (seconds). */
export const FETCH_AHEAD_S = 45;
/** The next song comes in this long before the host is done (ms), and how loud it gets under the last words (1 is full). */
export const UNDER_MS = 2000;
export const UNDER_LEVEL = 0.3;
/** The breath between a song and the host (ms): at least, and at most. */
export const BREATH_MS = 400;
export const BREATH_MAX_MS = 2500;
/** A line that came late may put the next song this far behind its time (ms). */
export const SPILL_MS = 3000;
/** The second host only speaks if the line is ready this early in the song (seconds). */
export const TAG_WITHIN_S = 8;
/** Longer than this is not a host line (seconds). */
export const MAX_LINE_S = 24;
/** The listener's choice on this device. */
export const HOSTS_PREF_KEY = "onus:radio:hosts";
/** Where the choice about the old device voice was kept: someone who turned that off wants no hosts. */
const OLD_VOICE_KEY = "onus:radio:voice";
export const HOSTS_CREDIT = "All the hosts are AI voices.";

export type HostPart = "line" | "tag";

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/** songStartsMs is when the song after the break starts, for both parts. */
export function hostBreakUrl(channel: string, trackId: string, songStartsMs: number, part: HostPart): string {
  return `/radio/host-break?ch=${encodeURIComponent(channel)}&item=${encodeURIComponent(trackId)}&at=${Math.round(songStartsMs)}&part=${part}`;
}

interface PlanItem {
  id: number;
  kind: string;
  starts_ms: number;
  ends_ms: number;
}
/** The host break to fetch the line for: the one on now, or the next one when it is close. */
export function lineToFetch<T extends PlanItem>(items: readonly T[], nowMs: number): T | null {
  const b = items.find((i) => i.kind === "host" && i.ends_ms > nowMs);
  return b && b.starts_ms - nowMs <= FETCH_AHEAD_S * 1000 ? b : null;
}

/**
 * How long to wait between the end of a song and the host (ms). Every line is a little shorter or longer than its break,
 * so a listener drifts a second or two off the station's clock. The breath takes that back: longer for someone ahead.
 */
export function breath(aheadMs: number, breakMs: number): number {
  // Never so long that the line no longer fits its break.
  const most = Math.min(aheadMs > 12_000 ? 5000 : BREATH_MAX_MS, breakMs * 0.4);
  return Math.max(BREATH_MS, Math.min(most, BREATH_MS + aheadMs / 2));
}

/**
 * The host starts a line of this length now. By how much does this listener's clock move, so that the next song starts
 * under the last words? Above 0: forward, the break would have been longer than the line. Null: too late for this line.
 *   leftMs     until the song is due on this listener's clock
 *   breakMs    how long the whole break is
 *   canFade    this device can turn a song down; where it cannot, the song waits for the last word
 */
export function planHandover(o: { leftMs: number; breakMs: number; lineMs: number; canFade: boolean }): number | null {
  if (!(o.lineMs > 300) || o.lineMs > MAX_LINE_S * 1000 || o.leftMs < 500) return null;
  const songIn = Math.max(300, o.lineMs - (o.canFade ? Math.min(UNDER_MS, o.lineMs * 0.4) : 0));
  const move = Math.round(o.leftMs - songIn);
  // Going back must stay inside the break, or the song before it would be on again.
  return move < -Math.min(SPILL_MS, o.breakMs - 1200) ? null : move;
}

/** Start the second host's words now? Only early in the song, and never over most of a short one. */
export function tagFits(offsetS: number, tagS: number, songS: number): boolean {
  return Number.isFinite(offsetS) && offsetS >= -1 && offsetS <= TAG_WITHIN_S && tagS > 0.3 && tagS <= 12 && offsetS + tagS < songS / 2;
}

export function readHostsPref(): boolean {
  try {
    if (typeof window === "undefined") return true;
    const v = window.localStorage.getItem(HOSTS_PREF_KEY) ?? window.localStorage.getItem(OLD_VOICE_KEY);
    return v !== "off";
  } catch {
    return true;
  }
}
export function saveHostsPref(on: boolean) {
  try {
    window.localStorage.setItem(HOSTS_PREF_KEY, on ? "on" : "off");
  } catch {
    /* private mode: the choice lasts until the page closes */
  }
}

/** Can this device turn a playing song down? iPhones ignore it, so there the second host stays out of the songs. */
export function canTurnDown(audio: HTMLMediaElement): boolean {
  const was = audio.volume;
  try {
    const probe = was > 0.5 ? was - 0.1 : was + 0.1;
    audio.volume = probe;
    const moved = Math.abs(audio.volume - probe) < 0.01;
    audio.volume = was;
    return moved;
  } catch {
    return false;
  }
}

/** Fetches one host mp3. Null when there is none (204), and on any error. */
export async function fetchHost(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url);
    if (res.status !== 200 || !(res.headers.get("content-type") ?? "").includes("audio")) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

type AudioCtor = typeof AudioContext;

/** Plays the hosts and reports how loud the song may be (1 is full) while they talk. */
export class HostSpeaker {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private level = 1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private said: { buffer: AudioBuffer; from: number } | null = null;

  private setLevel: (level: number) => void;

  /** setLevel turns the song down (below 1) and back up (1). */
  constructor(setLevel: (level: number) => void) {
    this.setLevel = setLevel;
  }

  /** Call inside the Tune in tap: browsers only start Web Audio after one. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
        const Ctor = w.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
      }
      if (this.ctx.state !== "running") void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  talking(): boolean {
    return this.source !== null;
  }

  /** The line being said and the second of it that is heard now, for the visualizer. Null when nobody talks. */
  saying(): { buffer: AudioBuffer; t: number } | null {
    return this.source && this.said && this.ctx ? { buffer: this.said.buffer, t: this.ctx.currentTime - this.said.from } : null;
  }

  /** Decode and play, with the song turned down when duck is set. fits() gets the real length. False when nothing played. */
  async play(bytes: ArrayBuffer, volume: number, fits: (seconds: number) => boolean, duck: boolean): Promise<boolean> {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return false;
    try {
      const buffer = await ctx.decodeAudioData(bytes.slice(0));
      if (!fits(buffer.duration)) return false;
      this.stop();
      const voice = ctx.createBufferSource();
      voice.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1, volume / 100));
      voice.connect(g).connect(ctx.destination);
      voice.onended = () => {
        if (this.source === voice) this.finish();
      };
      this.source = voice;
      if (duck) this.duck();
      voice.start();
      this.said = { buffer, from: ctx.currentTime };
      return true;
    } catch {
      this.finish();
      return false;
    }
  }

  /** Turn the song down now, for words over it. It comes back up when the host is done. */
  duck(): void {
    if (this.source) this.ramp(dbToGain(DUCK_DB), DUCK_DOWN_S);
  }

  /** The next song starts under the last words: from silence, rising until the host is done, and then to full. */
  rise(): void {
    const s = this.saying();
    if (!s) return;
    this.level = 0;
    this.setLevel(0);
    this.ramp(UNDER_LEVEL, Math.max(0.3, s.buffer.duration - s.t));
  }

  /** Stop talking now and bring the song back up. */
  stop(): void {
    const s = this.source;
    if (s) {
      try {
        s.onended = null;
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.finish();
  }

  private finish(): void {
    this.source = null;
    this.said = null;
    this.ramp(1, DUCK_UP_S);
  }

  private ramp(to: number, seconds: number): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    const from = this.level;
    if (from === to) return;
    const start = Date.now();
    // Counted by the clock, not by steps: a hidden tab runs timers slowly and must still get back to full.
    this.timer = setInterval(() => {
      const k = Math.min(1, (Date.now() - start) / (seconds * 1000));
      this.level = from + (to - from) * k;
      this.setLevel(this.level);
      if (k >= 1 && this.timer !== null) {
        clearInterval(this.timer);
        this.timer = null;
      }
    }, 40);
  }
}
