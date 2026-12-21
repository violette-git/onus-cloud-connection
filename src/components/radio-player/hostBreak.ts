/**
 * Cloud host breaks on the shared clock channels: when a song starts, the player asks
 * /radio/host-break for its two-host intro (src/radio/hosts.ts). If one comes back, it plays over the
 * first seconds of the song while the song is turned down about 12 dB with smooth ramps, so the
 * shared clock never moves. One request per song, cached by the browser (the URL names the item).
 *
 * No runtime imports, so the node test (hostBreak.test.mjs) can load this file directly.
 */

/** How far the song is turned down under the hosts (dB). */
export const DUCK_DB = -12;
/** Ramp down and back up (seconds). */
export const DUCK_DOWN_S = 0.4;
export const DUCK_UP_S = 0.9;
/** Only ask for a break if the song started this recently (seconds): tuning in mid-song asks nothing. */
export const ASK_WITHIN_S = 4;
/** Drop a break that arrives later than this into the song (seconds). */
export const PLAY_WITHIN_S = 10;
/** A break longer than this is not played (seconds). */
export const MAX_BREAK_S = 24;
/** The listener's choice on this device. */
export const HOSTS_PREF_KEY = "onus:radio:hosts";
export const HOSTS_CREDIT = "Hosts voiced by ElevenLabs";

export function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

export function hostBreakUrl(channel: string, trackId: string, startsMs: number): string {
  return `/radio/host-break?ch=${encodeURIComponent(channel)}&item=${encodeURIComponent(trackId)}&at=${Math.round(startsMs)}`;
}

/** Ask for this song's break? Only near its start. */
export function shouldAsk(offsetS: number): boolean {
  return Number.isFinite(offsetS) && offsetS >= -1 && offsetS <= ASK_WITHIN_S;
}

/** Play a break that just arrived? Only if it is still early in the song and the break fits in the song. */
export function shouldPlay(offsetS: number, breakS: number, songS: number): boolean {
  return Number.isFinite(offsetS) && offsetS <= PLAY_WITHIN_S && breakS > 0.5 && breakS <= MAX_BREAK_S && offsetS + breakS < songS - 2;
}

export function readHostsPref(): boolean {
  try {
    return typeof window === "undefined" ? true : window.localStorage.getItem(HOSTS_PREF_KEY) !== "off";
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

type AudioCtor = typeof AudioContext;

/**
 * Plays a break through Web Audio and turns the song down under it. The song element is routed
 * through a gain node only the first time a break actually plays, so with hosts off nothing changes.
 */
export class HostDucker {
  private ctx: AudioContext | null = null;
  private songGain: GainNode | null = null;
  private attached: HTMLMediaElement | null = null;
  private source: AudioBufferSourceNode | null = null;

  /** Call inside the Tune in tap: browsers only start Web Audio after one. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
        const Ctor = w.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        // If the system suspends it (a call, a lock screen), try to wake it so the song is not left silent.
        this.ctx.onstatechange = () => {
          if (this.ctx?.state === "suspended" && this.attached) void this.ctx.resume().catch(() => undefined);
        };
      }
      if (this.ctx.state !== "running") void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  ready(): boolean {
    return this.ctx?.state === "running";
  }

  /** Decode and play a break over the song. Resolves false when it did not play. */
  async play(bytes: ArrayBuffer, song: HTMLMediaElement, volume: number, fits: (breakS: number) => boolean, onEnd: () => void): Promise<boolean> {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return false;
    let buffer: AudioBuffer;
    try {
      buffer = await ctx.decodeAudioData(bytes.slice(0));
    } catch {
      return false;
    }
    if (!fits(buffer.duration)) return false;
    try {
      if (this.attached !== song) {
        const src = ctx.createMediaElementSource(song);
        this.songGain = ctx.createGain();
        src.connect(this.songGain).connect(ctx.destination);
        this.attached = song;
      }
      this.stop();
      const voice = ctx.createBufferSource();
      voice.buffer = buffer;
      const g = ctx.createGain();
      g.gain.value = Math.max(0, Math.min(1, volume / 100));
      voice.connect(g).connect(ctx.destination);
      const t = ctx.currentTime;
      const sg = this.songGain!.gain;
      sg.cancelScheduledValues(t);
      sg.setValueAtTime(sg.value, t);
      sg.linearRampToValueAtTime(dbToGain(DUCK_DB), t + DUCK_DOWN_S);
      const end = t + buffer.duration;
      sg.setValueAtTime(dbToGain(DUCK_DB), Math.max(t + DUCK_DOWN_S, end - 0.2));
      sg.linearRampToValueAtTime(1, Math.max(t + DUCK_DOWN_S, end - 0.2) + DUCK_UP_S);
      voice.onended = () => {
        if (this.source === voice) this.source = null;
        onEnd();
      };
      this.source = voice;
      voice.start(t);
      return true;
    } catch {
      this.restore();
      return false;
    }
  }

  /** Stop a break now and bring the song back up. */
  stop(): void {
    const s = this.source;
    this.source = null;
    if (s) {
      try {
        s.onended = null;
        s.stop();
      } catch {
        /* already stopped */
      }
    }
    this.restore();
  }

  private restore(): void {
    const ctx = this.ctx;
    const g = this.songGain?.gain;
    if (!ctx || !g) return;
    const t = ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(1, t + DUCK_UP_S);
  }
}
