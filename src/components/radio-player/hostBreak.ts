/**
 * The AI hosts on the shared clock channels, in the player. The channel's host says the break's line between two
 * songs; the second host sometimes adds a few words over the first seconds of the next one, with the song turned
 * down about 12 dB. Both come from /radio/host-break as mp3 files (src/radio/hosts.ts). The shared
 * clock never moves, and anything that goes wrong is a quiet break. The device's own speech is not used.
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
/** A line may run this far into the song after its break (seconds). The song is turned down under it. */
export const SPILL_S = 3;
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

/** Start a line now? Only if it ends by the time the song is a few seconds in. */
export function lineFits(breakLeftS: number, lineS: number): boolean {
  return lineS > 0.3 && lineS <= MAX_LINE_S && breakLeftS > 0.5 && lineS <= breakLeftS + SPILL_S;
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

  /** Turn the song down now (a line that runs into the song). It comes back up when the host is done. */
  duck(): void {
    if (this.source) this.ramp(dbToGain(DUCK_DB), DUCK_DOWN_S);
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
