/**
 * The shape of the space the app has, from its own window and never from a device name: closed, open, turned,
 * half-folded, a flip phone's small outside screen, or half of a split screen.
 *
 * It is written on <html>, so the styles can follow without drawing any screen again (a song keeps playing and
 * a page keeps its place):
 *   data-shape  mini   a small, nearly square space (a flip phone's outside screen)
 *               phone  a phone held upright
 *               side   a phone on its side: wide and very low
 *               wide   an open fold or bigger
 *   data-tabs   bottom | side   where the five tabs go
 *   data-fold   none | flat | half, with data-crease vertical | horizontal
 *   data-clock  side | right   an iPhone Duo's clock and camera: in a strip at the right edge, or, turned upright,
 *               in a tall strip on top with the clock at its right end only
 *   --fold-x, --fold-w, --fold-y, --fold-h   the crease, in px from the window's top left corner
 */
import { useEffect, useSyncExternalStore } from "react";
import { Capacitor } from "@capacitor/core";
import { NO_FOLD, watchFold, type FoldInfo } from "../native/onusFold";
import { testAddress } from "./shell";

export type Shape = "mini" | "phone" | "side" | "wide";

export function shapeOf(w: number, h: number): Shape {
  if (w >= 600 && h >= 480) return "wide";
  if (w >= 600) return "side";
  return h < 600 && h < w * 1.35 ? "mini" : "phone";
}
/** Beside the page when there is more width than height to give away. */
export const tabsOf = (w: number, h: number): "bottom" | "side" => (w >= 600 && w > h * 1.15 ? "side" : "bottom");

export interface Space {
  shape: Shape;
  tabs: "bottom" | "side";
  fold: FoldInfo;
}
let space: Space = { shape: "phone", tabs: "bottom", fold: NO_FOLD };
const hear = new Set<() => void>();
let size = { w: 0, h: 0 };

const typing = () => document.activeElement?.matches("input, textarea, select, [contenteditable]") ?? false;

/** Only a Duo has so wide a strip at its side, or so tall a one in so wide a window. An iPad's is low, with its clock at the left. */
function clockOf(el: HTMLElement, shape: Shape): "side" | "right" | null {
  if (Capacitor.getPlatform() !== "ios") return null;
  const [top = 0, right = 0] = getComputedStyle(el).getPropertyValue("--oa-clock").trim().split(" ").map(parseFloat);
  if (right >= 60 && (shape === "phone" || shape === "wide")) return "side";
  return shape === "wide" && top >= 60 ? "right" : null;
}

function read(fold = space.fold): void {
  const { innerWidth: w, innerHeight: h } = window;
  // The keyboard takes height away while someone types. That is not a new shape.
  const keyboard = typing() && w === size.w && h < size.h;
  if (!keyboard) size = { w, h };
  const next: Space = { shape: shapeOf(size.w, size.h), tabs: tabsOf(size.w, size.h), fold };
  const el = document.documentElement;
  el.dataset.shape = next.shape;
  el.dataset.tabs = next.tabs;
  el.dataset.fold = fold.posture;
  if (fold.crease) el.dataset.crease = fold.crease;
  else delete el.dataset.crease;
  for (const [k, v] of [["x", fold.left], ["w", fold.width], ["y", fold.top], ["h", fold.height]] as const) el.style.setProperty(`--fold-${k}`, `${v}px`);
  const clock = clockOf(el, next.shape);
  if (clock) el.dataset.clock = clock;
  else delete el.dataset.clock;
  if (next.shape === space.shape && next.tabs === space.tabs && next.fold === space.fold) return;
  space = next;
  hear.forEach((fn) => fn());
}

/** On a computer, on a test address only: ?fold=half-horizontal (or half-vertical, flat-vertical, none) plays a fold across the middle. */
function pretend(): FoldInfo | null {
  if (!testAddress(window.location.hostname)) return null;
  const [posture, crease] = (new URLSearchParams(window.location.search).get("fold") ?? "").split("-");
  if ((posture !== "half" && posture !== "flat") || (crease !== "vertical" && crease !== "horizontal")) return null;
  const across = crease === "vertical";
  return { posture, crease, left: across ? window.innerWidth / 2 : 0, top: across ? 0 : window.innerHeight / 2, width: across ? 0 : window.innerWidth, height: across ? window.innerHeight : 0 };
}

/** Starts following the window and the fold. The app's frame calls it once. */
export function startShape(): () => void {
  const pretended = pretend();
  read(pretended ?? space.fold);
  const onSize = () => read(pretended ? (pretend() ?? pretended) : space.fold);
  // A fold can change the window in several steps, and an older web view can miss telling the last one: look again after.
  let later: number[] = [];
  const onMove = () => {
    onSize();
    later.forEach((t) => window.clearTimeout(t));
    later = [80, 300, 900].map((ms) => window.setTimeout(onSize, ms));
  };
  window.addEventListener("resize", onMove);
  const box = new ResizeObserver(onMove);
  box.observe(document.documentElement);
  const stop = pretended ? () => undefined : watchFold((f) => {
    read(f);
    onMove();
  });
  return () => {
    window.removeEventListener("resize", onMove);
    box.disconnect();
    later.forEach((t) => window.clearTimeout(t));
    stop();
    const el = document.documentElement;
    for (const k of ["shape", "tabs", "fold", "crease", "clock"]) delete el.dataset[k];
  };
}

const listen = (fn: () => void) => {
  hear.add(fn);
  return () => void hear.delete(fn);
};
/** For the few things styles can't do, like opening the queue beside the player instead of over it. */
export const useSpace = (): Space => useSyncExternalStore(listen, () => space, () => space);

/** What the reader has at the top of the screen, under the bar with the way back. */
function topThing(): { el: Element; top: number } | null {
  const main = document.getElementById("main");
  if (!main || window.scrollY < 8) return null;
  const box = main.getBoundingClientRect();
  for (let y = 72; y < window.innerHeight * 0.6; y += 24) {
    const el = document.elementFromPoint(box.left + box.width * 0.3, y);
    // A gap between two things, or something far bigger than the screen, says nothing about the place.
    if (!el || el === main || !main.contains(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < window.innerHeight * 0.7) return { el, top: r.top };
  }
  return null;
}

/**
 * Folding, opening or turning the phone lays a page out again, longer or shorter than before. This puts the
 * thing the reader had at the top of the screen back at the top.
 */
export function useSamePlace(): void {
  useEffect(() => {
    let width = window.innerWidth;
    let place = topThing();
    let frame = 0;
    let quiet = 0;
    // After a fold the same thing counts until the reader moves the page, so folding back finds it again.
    let held = false;
    const free = () => (held = false);
    const look = () => {
      if (frame || quiet || held) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!quiet && !held && window.innerWidth === width) place = topThing();
      });
    };
    const put = () => {
      if (!place?.el.isConnected) return;
      const off = place.el.getBoundingClientRect().top - place.top;
      if (Math.abs(off) > 1) window.scrollBy({ top: off, behavior: "instant" });
    };
    const onSize = () => {
      // The keyboard changes only the height, and moves the page by itself.
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      held = true;
      put();
      requestAnimationFrame(put);
      // Unfolding can come in several steps: the same thing is held until they are over.
      window.clearTimeout(quiet);
      quiet = window.setTimeout(() => {
        quiet = 0;
        put();
      }, 350);
    };
    window.addEventListener("scroll", look, { passive: true });
    window.addEventListener("resize", onSize);
    const moves = ["touchmove", "wheel", "keydown", "click"] as const;
    moves.forEach((m) => window.addEventListener(m, free, { passive: true, capture: true }));
    return () => {
      moves.forEach((m) => window.removeEventListener(m, free, { capture: true }));
      window.removeEventListener("scroll", look);
      window.removeEventListener("resize", onSize);
      cancelAnimationFrame(frame);
      window.clearTimeout(quiet);
    };
  }, []);
}
