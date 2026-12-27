/**
 * Lets one song run into the next in a player that has a single <audio>. Shortly before the end a second element
 * takes over the last seconds of the song that leaves, the player's own element moves on to the next one, still
 * silent, is lined up with the beat, and then the two change places in loudness. Anything that goes wrong is a
 * plain change from one song to the next.
 */
import { behind, fades, planBlend, type BlendPlan } from "../features/new/blend";
import { RADIO_MEDIA_ATTR } from "../playLock";
import { blendsOn, feelsNow, loadFeels } from "./feels";

export interface BlendSong {
  id: string;
  src: string;
}
export interface BlendHost {
  audio: () => HTMLAudioElement | null;
  now: () => BlendSong | null;
  next: () => BlendSong | null;
  /** The next song is in the player's element: show it, count it. Must not touch the element. */
  moved: () => void;
}
const wait = (ms: number) => new Promise<void>((go) => setTimeout(go, ms));
/** Resolves once the song really moves on: opened, found its place and has sound to play. */
async function running(a: HTMLAudioElement, most: number): Promise<void> {
  const until = performance.now() + most;
  await wait(60);
  for (let was = a.currentTime; performance.now() < until; was = a.currentTime) {
    await wait(40);
    const on = a.currentTime - was;
    if (!a.seeking && a.readyState > 2 && on > 0.01 && on < 0.5) return;
  }
}

/** An iPhone ignores a page that turns sound down, so there songs simply follow each other. */
function canTurnDown(a: HTMLAudioElement): boolean {
  const was = a.volume;
  a.volume = was > 0.5 ? was - 0.1 : was + 0.1;
  const moved = Math.abs(a.volume - was) > 0.05;
  a.volume = was;
  return moved;
}

export class Blender {
  private tail: HTMLAudioElement | null = null;
  private plan: { key: string; plan: BlendPlan } | null = null;
  private run = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ours = false;
  private host: BlendHost;
  constructor(host: BlendHost) {
    this.host = host;
  }
  /** True while the player's element is being moved on by a blend: its pause and end are not the listener's. */
  get busy(): boolean {
    return this.ours;
  }

  /** Call on every timeupdate of the player's element. */
  tick(): void {
    const a = this.host.audio();
    const now = this.host.now();
    if (!a || !now || this.ours || a.paused || !Number.isFinite(a.duration)) return;
    const left = a.duration - a.currentTime;
    if (left > 45) return;
    const next = this.host.next();
    if (!next || next.id === now.id || !blendsOn()) return this.plan || this.tail ? this.stop() : undefined;
    void loadFeels();
    const key = `${now.id}>${next.id}`;
    if (this.plan?.key !== key) {
      const plan = canTurnDown(a) ? planBlend(feelsNow()[now.id], feelsNow()[next.id], a.duration) : null;
      if (!plan) return;
      this.plan = { key, plan };
    }
    const plan = this.plan.plan;
    const to = plan.out - a.currentTime;
    if (to < -1) return;
    if (to < 12 && !this.tail) {
      const t = new Audio();
      t.setAttribute(RADIO_MEDIA_ATTR, "");
      t.preload = "auto";
      t.src = a.src;
      t.addEventListener("loadedmetadata", () => (t.currentTime = plan.out), { once: true });
      this.tail = t;
      // Warms the next song up, so it is there when it is needed.
      const w = new Audio();
      w.setAttribute(RADIO_MEDIA_ATTR, "");
      w.preload = "auto";
      w.src = next.src;
    }
    if (to < 0.6 && this.timer === null) this.timer = setTimeout(() => void this.go(a, next, plan), Math.max(0, to * 1000));
  }

  private async go(a: HTMLAudioElement, next: BlendSong, plan: BlendPlan): Promise<void> {
    this.timer = null;
    const t = this.tail;
    if (!t || a.paused || t.readyState < 2 || Math.abs(a.currentTime - plan.out) > 1) return this.stop();
    const run = ++this.run;
    const gone = () => run !== this.run;
    const full = a.volume;
    this.ours = true;
    try {
      t.volume = full;
      t.preservesPitch = true;
      t.playbackRate = plan.rate;
      await t.play();
      if (gone()) return;
      // The next song in the player's own element, silent until it is on the beat.
      a.volume = 0;
      const started = performance.now();
      const ready = new Promise<void>((go) => a.addEventListener("loadedmetadata", () => ((a.currentTime = plan.in), go()), { once: true }));
      a.src = next.src;
      this.host.moved();
      void a.play().catch(() => undefined);
      await Promise.race([ready, wait(4000)]);
      await running(a, 3000);
      // A jump takes this device some time, and the other song moves on meanwhile: what is left after one jump is that time.
      let late = 0;
      for (let i = 0; plan.beats && i < 5 && !gone(); i++) {
        const off = behind(plan.beats, t.currentTime, a.currentTime);
        if (Math.abs(off) < 0.025) break;
        if (i) late += off;
        // Forward by up to a beat: going back would play a moment twice.
        const jump = off + late;
        a.currentTime += jump < 0.01 ? jump + plan.beats.b.every : jump;
        await running(a, 900);
      }
      const length = Math.max(2, plan.length - (performance.now() - started) / 1000);
      const from = performance.now();
      for (;;) {
        if (gone()) return;
        const x = (performance.now() - from) / 1000 / length;
        const [out, into] = fades(x);
        t.volume = full * out;
        a.volume = full * into;
        if (x >= 1) break;
        await wait(40);
      }
    } catch {
      /* the next song is on its way in the player's element all the same */
    } finally {
      if (!gone()) {
        a.volume = full;
        this.stop();
      }
    }
  }

  /** The listener paused, chose another song or closed the player. */
  stop(): void {
    this.run++;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.plan = null;
    if (this.tail) {
      this.tail.pause();
      this.tail.removeAttribute("src");
      this.tail = null;
    }
    if (this.ours) {
      const a = this.host.audio();
      if (a) a.volume = 1;
    }
    this.ours = false;
  }
}
