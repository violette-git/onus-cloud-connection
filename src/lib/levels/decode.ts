/**
 * The measured levels of one song, read back (made by measure.mjs). No other imports, so the player for other
 * websites (src/embed) draws from the same numbers as the site.
 */
import { BANDS, FPS } from "./measure.mjs";

const BYTES = BANDS / 2;

export class Levels {
  readonly moments: number;
  readonly seconds: number;
  private data: Uint8Array;
  constructor(data: Uint8Array) {
    this.data = data;
    this.moments = Math.floor(data.length / BYTES);
    this.seconds = this.moments / FPS;
  }
  private raw(band: number, moment: number): number {
    if (moment < 0 || moment >= this.moments) return 0;
    const v = this.data[moment * BYTES + (band >> 1)]!;
    return (band & 1 ? v >> 4 : v & 15) / 15;
  }
  /** 0 to 1, at any second of the song and anywhere between two bands. */
  at(band: number, t: number): number {
    const f = t * FPS;
    const i = Math.floor(f);
    const b = Math.min(BANDS - 1, Math.floor(band));
    const now = (n: number) => this.raw(n, i) * (1 - (f - i)) + this.raw(n, i + 1) * (f - i);
    return band === b || b === BANDS - 1 ? now(b) : now(b) * (1 - (band - b)) + now(b + 1) * (band - b);
  }
  private average(from: number, to: number, t: number): number {
    let sum = 0;
    for (let b = from; b <= to; b++) sum += this.at(b, t);
    return sum / (to - from + 1);
  }
  low(t: number): number {
    return this.average(0, 2, t);
  }
  high(t: number): number {
    return this.average(8, 11, t);
  }
  /** 1 when a kick lands, gone a third of a second later. */
  hit(t: number): number {
    let most = 0;
    for (let k = 0; k < 7; k++) {
      const u = t - k * 0.05;
      most = Math.max(most, (this.low(u) - this.low(u - 0.1)) * Math.exp(-k * 0.42));
    }
    return Math.min(1, most * 2.2);
  }
}

/** The levels in one /radio/levels answer, or null when it holds less than a second. */
export const readLevels = (bytes: Uint8Array): Levels | null => (bytes.length >= BYTES * FPS ? new Levels(bytes) : null);
