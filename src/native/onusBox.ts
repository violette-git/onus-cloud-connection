import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { pluginCan } from "./onusPlayer";

/**
 * Tells the Android app that Suno's own player is open in the page, so the phone lets it play on with ONUS off the screen,
 * with a notification that can pause and stop it (box/BoxPlay.kt). Older builds and the iPhone app do not have it.
 */
interface OnusBoxPlugin {
  open(options: { title: string; songId?: string; art?: string }): Promise<void>;
  close(): Promise<void>;
  addListener(event: "stop", fn: () => void): Promise<PluginListenerHandle>;
}
const OnusBox = registerPlugin<OnusBoxPlugin>("OnusBox");
export const canKeepBox = (): boolean => pluginCan("OnusBox", "open");
export const onusBox = {
  open: (o: { title: string; songId: string | null; art: string | null }): void => {
    if (canKeepBox()) void OnusBox.open({ title: o.title, songId: o.songId ?? undefined, art: o.art ?? undefined }).catch(() => undefined);
  },
  close: (): void => {
    if (canKeepBox()) void OnusBox.close().catch(() => undefined);
  },
  /** The listener pressed Stop outside the app. */
  onStop: (fn: () => void): (() => void) => {
    if (!canKeepBox()) return () => undefined;
    const on = OnusBox.addListener("stop", fn);
    return () => void on.then((h) => h.remove());
  },
};
