/**
 * Measures how loud each part of a song's sound is, moment by moment, so the site can draw the music
 * without touching the player. Runs in Node (scripts/levels) and has no imports, so it also runs in a browser.
 *
 * 20 moments a second, 12 bands from bass to treble, each 0 to 15 (two bands to a byte): 120 bytes a second.
 */
export const RATE = 22050;
export const FPS = 20;
export const BANDS = 12;
const SIZE = 2048;
const LOW_HZ = 40;
const HIGH_HZ = 10500;
/** How far under a band's own loudest moments still shows (dB). */
const RANGE_DB = 30;

/** In-place FFT, SIZE long. */
export function fft(re, im) {
  for (let i = 1, j = 0; i < SIZE; i++) {
    let bit = SIZE >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= SIZE; len <<= 1) {
    const half = len >> 1;
    const step = (-2 * Math.PI) / len;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(step * k);
      const s = Math.sin(step * k);
      for (let i = k; i < SIZE; i += len) {
        const j = i + half;
        const xr = re[j] * c - im[j] * s;
        const xi = re[j] * s + im[j] * c;
        re[j] = re[i] - xr;
        im[j] = im[i] - xi;
        re[i] += xr;
        im[i] += xi;
      }
    }
  }
}

/** pcm: mono samples, at RATE unless told. Returns the packed levels, 6 bytes for each moment. */
export function measure(pcm, rate = RATE) {
  const hop = rate / FPS;
  const frames = Math.floor(pcm.length / hop);
  const win = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const edge = Array.from({ length: BANDS + 1 }, (_, b) => Math.max(b + 2, Math.round((LOW_HZ * (HIGH_HZ / LOW_HZ) ** (b / BANDS) * SIZE) / rate)));
  const db = Array.from({ length: BANDS }, () => new Float32Array(frames));
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let f = 0; f < frames; f++) {
    const mid = Math.round(f * hop);
    for (let i = 0; i < SIZE; i++) {
      re[i] = (pcm[mid - SIZE / 2 + i] ?? 0) * win[i];
      im[i] = 0;
    }
    fft(re, im);
    for (let b = 0; b < BANDS; b++) {
      let sum = 0;
      for (let k = edge[b]; k < Math.max(edge[b + 1], edge[b] + 1); k++) sum += re[k] * re[k] + im[k] * im[k];
      db[b][f] = 10 * Math.log10(sum + 1e-9);
    }
  }
  const out = new Uint8Array(frames * (BANDS / 2));
  // Each band is read against its own loud moments, and never boosted out of near silence.
  const tops = db.map((v) => Float32Array.from(v).sort()[Math.floor(frames * 0.97)] ?? 0);
  const loudest = Math.max(...tops);
  for (let b = 0; b < BANDS; b++) {
    const top = Math.max(tops[b], loudest - 48);
    for (let f = 0; f < frames; f++) {
      const v = Math.max(0, Math.min(15, Math.round(15 * (1 + (db[b][f] - top) / RANGE_DB))));
      out[f * (BANDS / 2) + (b >> 1)] |= b & 1 ? v << 4 : v;
    }
  }
  return out;
}
