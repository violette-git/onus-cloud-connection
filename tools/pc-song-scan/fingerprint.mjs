/**
 * A small sound fingerprint, so the same recording saved as MP3, WAV and M4A is recognised as one song.
 *
 * Input: mono 16 bit samples at 5512 Hz (ffmpeg makes them). Every 93 ms, a 372 ms window is split into
 * 33 bands (300 to 2000 Hz) and turned into 32 bits: is each band louder than its neighbour, compared
 * with the window before? Two copies of one recording give nearly the same bits; two different songs
 * differ in about half of them. No dependencies.
 */
export const RATE = 5512;
const N = 2048;
const HOP = 512;
const BANDS = 33;

const HANN = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N));
const SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
const EDGES = Array.from({ length: BANDS + 1 }, (_, i) => Math.round((300 * (2000 / 300) ** (i / BANDS) * N) / RATE));

function fft(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= N; len <<= 1) {
    const half = len >> 1;
    const step = N / len;
    for (let i = 0; i < N; i += len) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step];
        const s = SIN[k * step];
        const a = i + k;
        const b = a + half;
        const xr = re[b] * c + im[b] * s;
        const xi = im[b] * c - re[b] * s;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

/** Fingerprint of an Int16Array, or null when it is too short or nearly silent. */
export function fingerprint(pcm) {
  const frames = Math.floor((pcm.length - N) / HOP) + 1;
  if (frames < 100) return null;
  let loud = 0;
  for (let i = 0; i < pcm.length; i += 7) if (Math.abs(pcm[i]) > 150) loud++;
  if (loud < pcm.length / 7 / 20) return null;
  const out = new Uint32Array(frames - 1);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let prev = null;
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) re[i] = pcm[f * HOP + i] * HANN[i];
    im.fill(0);
    fft(re, im);
    const e = new Float64Array(BANDS);
    for (let b = 0; b < BANDS; b++) {
      for (let k = EDGES[b]; k < Math.max(EDGES[b + 1], EDGES[b] + 1); k++) e[b] += re[k] * re[k] + im[k] * im[k];
    }
    if (prev) {
      let bits = 0;
      for (let b = 0; b < BANDS - 1; b++) if (e[b] - e[b + 1] - (prev[b] - prev[b + 1]) > 0) bits |= 1 << b;
      out[f - 1] = bits >>> 0;
    }
    prev = e;
  }
  return out;
}

function pop(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** Share of bits that differ at the best small shift (0 = same sound, about 0.5 = unrelated). */
export function difference(a, b, maxShift = 16) {
  let best = 1;
  for (let shift = -maxShift; shift <= maxShift; shift++) {
    const from = Math.max(0, shift);
    const to = Math.min(a.length, b.length + shift);
    if (to - from < 80) continue;
    let bad = 0;
    // a quick look at every fourth window first, the full count only when that is promising
    let n = 0;
    for (let i = from; i < to; i += 4, n++) bad += pop(a[i] ^ b[i - shift]);
    if (bad / (n * 32) > Math.min(best + 0.05, 0.42)) continue;
    bad = 0;
    for (let i = from; i < to; i++) bad += pop(a[i] ^ b[i - shift]);
    best = Math.min(best, bad / ((to - from) * 32));
  }
  return best;
}

/** At or under this, two files are the same recording. */
export const SAME = 0.3;

export const pack = (fp) => Buffer.from(fp.buffer, fp.byteOffset, fp.byteLength).toString("base64");
export function unpack(s) {
  const b = Buffer.from(s, "base64");
  return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}

/** Puts files that are the same recording in one group: returns a group number per file. */
export function group(files, { slackMs = 3000 } = {}) {
  const parent = files.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const join = (a, b) => (parent[find(b)] = find(a));
  const quick = new Map();
  files.forEach((f, i) => {
    if (!f.hash) return;
    if (quick.has(f.hash)) join(quick.get(f.hash), i);
    else quick.set(f.hash, i);
  });
  const order = files.map((_, i) => i).filter((i) => files[i].fp && files[i].ms).sort((a, b) => files[a].ms - files[b].ms);
  const fps = new Map(order.map((i) => [i, unpack(files[i].fp)]));
  for (let x = 0; x < order.length; x++) {
    for (let y = x + 1; y < order.length && files[order[y]].ms - files[order[x]].ms <= slackMs; y++) {
      const [i, j] = [order[x], order[y]];
      if (find(i) !== find(j) && difference(fps.get(i), fps.get(j)) <= SAME) join(i, j);
    }
  }
  return files.map((_, i) => find(i));
}
