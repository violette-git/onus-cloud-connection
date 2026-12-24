import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

/**
 * What the phone says about its fold. The web engines inside apps do not tell a page this (December 2026), so the
 * phone's own code does: plugin "OnusFold", the same on Android (Jetpack WindowManager) and iPhone (hinge changes).
 */
export interface FoldInfo {
  /** "none": no fold crosses the app's window. "flat": it does, and the phone is open flat. "half": half-folded. */
  posture: "none" | "flat" | "half";
  /** Which way the crease runs across the window: "vertical" like a book, "horizontal" like a laptop. */
  crease: "vertical" | "horizontal" | null;
  /** The crease in CSS pixels from the page's top left corner. Its width or height is often 0. */
  left: number;
  top: number;
  width: number;
  height: number;
}

export const NO_FOLD: FoldInfo = { posture: "none", crease: null, left: 0, top: 0, width: 0, height: 0 };

interface OnusFoldPlugin {
  get(): Promise<FoldInfo>;
  /** Sent on every change, and only then. */
  addListener(event: "fold", fn: (info: FoldInfo) => void): Promise<PluginListenerHandle>;
}
const OnusFold = registerPlugin<OnusFoldPlugin>("OnusFold");

/** Calls fn with the fold as it is now and each time it changes. Does nothing where the phone can't tell. */
export function watchFold(fn: (info: FoldInfo) => void): () => void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("OnusFold")) return () => undefined;
  let gone = false;
  const tell = (i: FoldInfo) => !gone && fn(i);
  void OnusFold.get().then(tell).catch(() => undefined);
  const listening = OnusFold.addListener("fold", tell);
  return () => {
    gone = true;
    void listening.then((l) => l.remove()).catch(() => undefined);
  };
}
