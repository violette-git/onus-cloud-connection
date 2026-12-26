/**
 * Video clips: the plain numbers behind the maker (src/components/ClipMaker.tsx). 15 seconds of a song, where they
 * start, how the sound fades, which video type this browser can write, and where things go in the picture.
 * No imports, so clip.test.mjs loads this file directly.
 */
export const CLIP_S = 15;
export const FADE_IN_S = 0.25;
export const FADE_OUT_S = 0.6;
/** The last part of a clip shows the ONUS mark, the handle and the song's address. */
export const END_S = 1.5;

export type ClipShape = "tall" | "square";
export type ClipLook = "signal" | "print" | "tape";

/** Songs shorter than a clip give a shorter clip. */
export function clipLength(duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? Math.min(CLIP_S, duration) : CLIP_S;
}

/** Keeps the whole clip inside the song, to a tenth of a second. */
export function clampStart(start: number, duration: number): number {
  const last = Math.max(0, (Number.isFinite(duration) ? duration : 0) - CLIP_S);
  const s = Number.isFinite(start) ? start : 0;
  return Math.max(0, Math.min(Math.floor(last * 10) / 10, Math.round(s * 10) / 10));
}

/** Where the maker opens: the part the artist picked for ONUS Guess, else a quarter of the way in. */
export function firstStart(duration: number, hookMs: number | null | undefined): number {
  return clampStart(typeof hookMs === "number" && hookMs >= 0 ? hookMs / 1000 : duration * 0.25, duration);
}

/** How loud the clip is `at` seconds into it, 0 to 1. */
export function fade(at: number, length = CLIP_S): number {
  if (at <= 0 || at >= length) return 0;
  return Math.min(1, at / FADE_IN_S, (length - at) / FADE_OUT_S);
}

/**
 * Best first. MP4 with H.264 plays in every app; the sound is AAC where the browser can write it.
 * Level 4 (28) is the honest level for this size, 1E is what older browsers answer yes to.
 */
export const CLIP_TYPES = [
  "video/mp4;codecs=avc1.42E028,mp4a.40.2",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1.42E028,opus",
  "video/mp4;codecs=avc1.42E01E,opus",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm",
] as const;

export function clipType(can: (type: string) => boolean): string | null {
  return CLIP_TYPES.find((t) => can(t)) ?? null;
}

export function clipEnding(type: string): "mp4" | "webm" {
  return type.startsWith("video/mp4") ? "mp4" : "webm";
}

/** The clip maker on the website, for the phone app, which cannot save or share a video itself. */
export function clipPage(songId: string): string {
  return `https://onus.social/songs/${songId}#clip`;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ClipLayout {
  w: number;
  h: number;
  /** What the apps leave uncovered: all words stay inside. */
  safe: Box;
  /** The cover plate, a square. */
  art: Box;
  title: Box;
  titleLines: number;
  /** Biggest and smallest title size. */
  type: [number, number];
  /** The middle of the row of tape labels, and where that row ends on the right. */
  tags: { x: number; y: number; right: number };
  /** The handle's baseline. */
  handle: { x: number; y: number; w: number };
  /** Where the dots stand: the line they rise from and how far up they reach. */
  dots: Box;
  pitch: number;
}

/** TikTok, Reels and Shorts cover the top 220 px and the bottom 380 px of a tall video with their own buttons. */
const TALL = { w: 1080, h: 1920, safe: { x: 80, y: 220, w: 920, h: 1320 } };
const SQUARE = { w: 1080, h: 1080, safe: { x: 64, y: 56, w: 952, h: 968 } };

export function clipLayout(shape: ClipShape, look: ClipLook): ClipLayout {
  if (shape === "tall") {
    if (look === "signal")
      return { ...TALL, art: { x: 80, y: 240, w: 800, h: 800 }, dots: { x: 0, y: 560, w: 1080, h: 630 }, pitch: 45, tags: { x: 80, y: 1246, right: 1000 }, title: { x: 80, y: 1290, w: 920, h: 190 }, titleLines: 2, type: [190, 72], handle: { x: 80, y: 1528, w: 920 } };
    if (look === "print")
      return { ...TALL, art: { x: 170, y: 290, w: 740, h: 740 }, dots: { x: 0, y: 0, w: 1080, h: 1920 }, pitch: 60, tags: { x: 150, y: 1046, right: 1000 }, title: { x: 80, y: 1150, w: 920, h: 310 }, titleLines: 3, type: [220, 72], handle: { x: 80, y: 1520, w: 920 } };
    return { ...TALL, art: { x: 80, y: 1300, w: 220, h: 220 }, dots: { x: -40, y: 990, w: 1160, h: 210 }, pitch: 30, tags: { x: 330, y: 1350, right: 1000 }, title: { x: 80, y: 230, w: 920, h: 700 }, titleLines: 4, type: [340, 84], handle: { x: 330, y: 1500, w: 670 } };
  }
  if (look === "signal")
    return { ...SQUARE, art: { x: 64, y: 56, w: 500, h: 500 }, dots: { x: 0, y: 330, w: 1080, h: 400 }, pitch: 40, tags: { x: 64, y: 770, right: 1016 }, title: { x: 64, y: 806, w: 952, h: 150 }, titleLines: 2, type: [130, 64], handle: { x: 64, y: 1014, w: 952 } };
  if (look === "print")
    return { ...SQUARE, art: { x: 290, y: 96, w: 500, h: 500 }, dots: { x: 0, y: 0, w: 1080, h: 1080 }, pitch: 60, tags: { x: 270, y: 612, right: 1016 }, title: { x: 64, y: 690, w: 952, h: 250 }, titleLines: 3, type: [130, 64], handle: { x: 64, y: 1000, w: 952 } };
  return { ...SQUARE, art: { x: 64, y: 850, w: 160, h: 160 }, dots: { x: -40, y: 610, w: 1160, h: 180 }, pitch: 30, tags: { x: 250, y: 884, right: 1016 }, title: { x: 64, y: 60, w: 952, h: 500 }, titleLines: 3, type: [250, 72], handle: { x: 250, y: 998, w: 766 } };
}

/** The loudest hit between two moments, for the still picture before anything plays. */
export function bestMoment(hit: (t: number) => number, from: number, length: number): number {
  let best = from + length * 0.4;
  let most = 0;
  // Away from both ends: the dots need a second to spread, and the end card covers the last part.
  for (let t = from + 2; t < from + length - END_S - 0.5; t += 0.1) {
    const v = hit(t);
    if (v > most + 0.02) {
      most = v;
      best = t;
    }
  }
  return best;
}
