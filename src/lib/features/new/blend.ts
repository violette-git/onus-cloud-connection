/**
 * Smooth blends: when one song leaves and the next comes in, so their beats fall together. The players do the rest
 * (src/lib/blend/blender.ts). No imports, so blend.test.mjs loads this file directly.
 */

/** What scripts/levels measured of a song (src/lib/levels/feel.mjs). */
export type Feel = [bpm100: number, sure: number, strength: number, brightness: number, startMs: number, firstBeatMs: number, endMs: number, lastBeatMs: number];
export type Feels = Record<string, Feel | null>;

export interface BlendPlan {
  /** Where the blend starts in the song that leaves, in seconds. */
  out: number;
  /** Where the next song starts, in seconds: its first beat, or its first sound. */
  in: number;
  /** How long the two sound together, in seconds. */
  length: number;
  /** How much faster the leaving song runs meanwhile, so both keep the same time. 1 when they are too far apart. */
  rate: number;
  /** One beat of the leaving song and one of the next, in seconds, to line them up. Null when there is no beat to follow. */
  beats: { a: { at: number; every: number }; b: { at: number; every: number } } | null;
}

/** Up to this far apart one song can run a little faster or slower without anyone noticing. */
export const MOST_BEND = 0.06;
const SURE = 25;

/** How much a must speed up to keep time with b, or null. A song at half or twice the tempo keeps time too. */
export function bend(a: number, b: number): number | null {
  for (const m of [1, 2, 0.5]) {
    const r = (b * m) / a;
    if (Math.abs(r - 1) <= MOST_BEND) return r;
  }
  return null;
}

export function planBlend(a: Feel | null | undefined, b: Feel | null | undefined, lengthA: number): BlendPlan | null {
  if (!(lengthA > 45)) return null;
  const end = a ? Math.min(lengthA, a[6] / 1000 + 0.4) : lengthA;
  const start = b ? Math.max(0, b[4] / 1000 - 0.05) : 0;
  const rate = a && b && a[1] >= SURE && b[1] >= SURE ? bend(a[0], b[0]) : null;
  if (!a || !b || rate === null) {
    // No beat to follow: a short, plain blend out of the last sound.
    const length = 3.5;
    return { out: Math.max(0, end - length), in: start, length, rate: 1, beats: null };
  }
  const every = 6000 / a[0];
  // Eight beats, or sixteen fast ones: four to nine seconds.
  const count = every * 16 <= 9 ? 16 : 8;
  const last = a[7] / 1000;
  const steps = Math.ceil((last - (end - count * every)) / every);
  return {
    out: Math.max(0, last - steps * every),
    in: Math.max(0, b[5] / 1000 - 0.02),
    length: Math.min(9, count * every),
    rate,
    beats: { a: { at: last, every }, b: { at: b[5] / 1000, every: 6000 / b[0] } },
  };
}

/** How far b is behind the beat of a right now, in seconds of b. Negative when it is ahead. */
export function behind(beats: NonNullable<BlendPlan["beats"]>, a: number, b: number): number {
  // Counted in the slower of the two beats, so half and double time line up as well.
  const pa = (a - beats.a.at) / beats.a.every;
  const pb = (b - beats.b.at) / beats.b.every;
  const d = pa - pb;
  return (d - Math.round(d)) * beats.b.every;
}
/** Equal loudness all the way through. x from 0 to 1. */
export const fades = (x: number): [out: number, into: number] => {
  const k = Math.min(1, Math.max(0, x)) * (Math.PI / 2);
  return [Math.cos(k), Math.sin(k)];
};
