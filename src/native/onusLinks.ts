/**
 * An onus.social link tapped anywhere on the phone while ONUS is open. Plugin "OnusLinks"
 * (android/.../links/OnusLinksPlugin.kt; on iPhone the same event once links work there, see docs/iphone.md).
 * The page moves by itself, so nothing loads again and a song that plays in the page plays on.
 * Older installs of the app do not have the plugin, and nothing here runs for them.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { linkMove } from "../lib/appLinks";

interface OnusLinksPlugin {
  addListener(event: "open", fn: (e: { path?: string }) => void): Promise<PluginListenerHandle>;
}
const OnusLinks = registerPlugin<OnusLinksPlugin>("OnusLinks");

export function watchLinks(go: (path: string, how: { replace: boolean }) => void): () => void {
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable("OnusLinks")) return () => undefined;
  const listening = OnusLinks.addListener("open", ({ path }) => {
    const { pathname, search, hash } = window.location;
    const move = linkMove(path, pathname + search + hash);
    if (move) go(move.path, { replace: move.replace });
  });
  return () => void listening.then((l) => l.remove()).catch(() => undefined);
}
