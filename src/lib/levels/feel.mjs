/**
 * How a song feels, measured from its sound: how fast, how strong and how bright it is, and where its first and last
 * beats are, so one song can run into the next on the beat (src/lib/blend) and a mood can find its songs
 * (src/lib/features/new/mood.ts). Runs in Node (scripts/levels).
 *
 * A song is eight whole numbers: [bpm x 100, how sure the beat is 0-100, strength 0-100, brightness 0-100,
 * first sound ms, a beat near it ms, last strong sound ms, a beat near that ms].
 */
import { RATE, fft } from "./measure.mjs";

const SIZE = 2048;
const HOP = 441; // 50 looks a second
const FPS = RATE / HOP;

export function feel(pcm) {
  const frames = Math.floor((pcm.length - SIZE) / HOP);
  if (frames < FPS * 10) return null;
  const win = Float64Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  const last = new Float64Array(SIZE / 2);
  const flux = new Float64Array(frames);
  const loud = new Float64Array(frames);
  let bright = 0;
  let weight = 0;
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < SIZE; i++) {
      re[i] = pcm[f * HOP + i] * win[i];
      im[i] = 0;
    }
    fft(re, im);
    let sum = 0;
    let up = 0;
    let mass = 0;
    let where = 0;
    for (let k = 2; k < SIZE / 2; k++) {
      const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      const l = Math.log1p(m);
      // Drums live low and high: the lowest bands count more, so a beat beats a melody.
      if (l > last[k]) up += (l - last[k]) * (k < 16 ? 4 : 1);
      last[k] = l;
      sum += m * m;
      mass += m;
      where += m * k;
    }
    flux[f] = f ? up : 0;
    loud[f] = 10 * Math.log10(sum / SIZE + 1e-9);
    if (mass > 1e-6) {
      bright += where;
      weight += mass;
    }
  }
  const sorted = Float64Array.from(loud).sort();
  const top = sorted[Math.floor(frames * 0.95)];
  // Without its slow changes, so a loud chorus is no beat.
  const env = new Float64Array(frames);
  const half = Math.round(FPS / 2);
  let run = 0;
  for (let f = -half; f < frames; f++) {
    if (f + half < frames) run += flux[f + half];
    if (f - half - 1 >= 0) run -= flux[f - half - 1];
    if (f >= 0) env[f] = Math.max(0, flux[f] - run / (2 * half + 1));
  }

  // The tempo: how well the sound agrees with itself some time later, 65 to 185 a minute, with a soft spot around 115.
  const at = (x) => {
    const i = Math.floor(x);
    return i < 0 || i + 1 >= frames ? 0 : env[i] + (env[i + 1] - env[i]) * (x - i);
  };
  const agree = (lag, step = 1) => {
    let s = 0;
    for (let f = 0; f + lag * 4 < frames; f += step) if (env[f] > 0) s += env[f] * (at(f + lag) + 0.7 * at(f + lag * 2) + 0.5 * at(f + lag * 4));
    return s;
  };
  let best = 0;
  let bpm = 0;
  let all = 0;
  let n = 0;
  for (let b = 65; b <= 185; b += 1) {
    const s = agree((60 / b) * FPS);
    const v = s * Math.exp(-0.5 * (Math.log2(b / 115) / 0.9) ** 2);
    all += s;
    n++;
    if (v > best) {
      best = v;
      bpm = b;
    }
  }
  const raw = agree((60 / bpm) * FPS);
  let sure = raw > 0 ? Math.max(0, Math.min(100, Math.round((raw / (all / n) - 1) * 90))) : 0;

  // Finer: a comb of beats over the whole song only fits when the tempo is right to a hundredth.
  const comb = (b, from, to) => {
    const lag = (60 / b) * FPS;
    let top = 0;
    let where = 0;
    for (let o = 0; o < lag; o += 0.5) {
      let s = 0;
      for (let x = from + o; x < to; x += lag) s += at(x);
      if (s > top) {
        top = s;
        where = o;
      }
    }
    return [top, from + where];
  };
  // Each stretch pins it down for the next, longer one.
  for (const [len, wide, step] of [[20, 1.2, 0.1], [60, 0.3, 0.02]]) {
    const from = Math.max(0, Math.floor(frames / 2 - (len / 2) * FPS));
    const to = Math.min(frames, from + len * FPS);
    let top2 = 0;
    let mine = bpm;
    for (let b = bpm - wide; b <= bpm + wide; b += step) {
      const [s] = comb(b, from, to);
      if (s > top2) {
        top2 = s;
        mine = b;
      }
    }
    bpm = mine;
  }

  let start = 0;
  while (start < frames && loud[start] < top - 32) start++;
  let end = frames - 1;
  while (end > 0 && loud[end] < top - 14) end--;
  const span = 12 * FPS;
  const first = comb(bpm, start, Math.min(frames, start + span))[1];
  const lastBeat = comb(bpm, Math.max(0, end - span), end + 1)[1];
  const lag = (60 / bpm) * FPS;
  // A look is centred half a window later than where it starts, and a hit shows as soon as it enters the window.
  const ms = (f) => Math.max(0, Math.round(((f * HOP + SIZE / 2) / RATE) * 1000));
  // How strong: how loud it is on the whole, and how much happens in it.
  let power = 0;
  for (let i = start * HOP; i < end * HOP; i++) power += pcm[i] * pcm[i];
  const rms = 10 * Math.log10(power / Math.max(1, (end - start) * HOP) + 1e-9);
  const busy = env.reduce((x, y) => x + y, 0) / frames;
  const strength = Math.max(0, Math.min(100, Math.round(Math.max(0, Math.min(1, (rms + 34) / 26)) * 60 + Math.min(1, busy / 40) * 40)));
  // A tone that hardly changes repeats itself perfectly and has no beat at all.
  sure = Math.round(sure * Math.min(1, busy / 6));
  return [Math.round(bpm * 100), sure, strength, Math.max(0, Math.min(100, Math.round((bright / weight / (SIZE / 2)) * 250))), ms(start), ms(first), ms(end), ms(lastBeat + Math.floor((end - lastBeat) / lag) * lag)];
}
