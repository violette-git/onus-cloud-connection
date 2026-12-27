/**
 * Songs shared to ONUS from the phone's Share menu (Share in the Suno app, then ONUS). Plugin "OnusShareIn": the phone
 * keeps what came in (android/.../share/OnusShareInPlugin.kt; on iPhone a Share extension will, see docs/iphone.md) and
 * opens SHARED_PATH, and the box for adding songs takes it from here through src/lib/features/new/shareIn.ts.
 *
 * Files never cross the app's bridge, which only carries text: the page reads them from the app's own address for
 * local files. Older installs of the app do not have the plugin, and nothing here runs for them.
 */
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { SHARED_PATH, registerShareSource, tellShared, type SharedIn } from "../lib/features/new/shareIn";
import { pluginCan } from "./onusPlayer";

interface Waiting {
  /** Null when nothing waits. */
  id: string | null;
  text?: string;
  title?: string;
  /** Files the phone could not take: no song, too big, no room. */
  lost?: number;
  /** Another share waits behind this one. */
  more?: boolean;
  files?: Array<{ path: string; name: string; mime: string; size: number }>;
}
interface OnusShareInPlugin {
  /** The oldest share that waits. It stays on the phone until done(). Answers after its files are copied. */
  take(): Promise<Waiting>;
  done(options: { id: string }): Promise<void>;
  addListener(event: "shared", fn: () => void): Promise<PluginListenerHandle>;
}
const OnusShareIn = registerPlugin<OnusShareInPlugin>("OnusShareIn");

/** True only in an ONUS app that other apps can share to. */
export const canShareIn = (): boolean => pluginCan("OnusShareIn", "take");

async function read(f: NonNullable<Waiting["files"]>[number]): Promise<File> {
  const res = await fetch(Capacitor.convertFileSrc(f.path));
  const blob = res.ok ? await res.blob() : null;
  if (!blob || blob.size !== f.size) throw new Error("The phone did not hand the file over.");
  return new File([blob], f.name, { type: f.mime });
}

/** Takes one share from the phone, files and all. */
async function fromPhone(): Promise<SharedIn | null> {
  const w = await OnusShareIn.take();
  if (!w.id) return null;
  const files: File[] = [];
  let lost = (w.lost ?? 0) > 0;
  // One after the other: twenty at once would fill a small phone's memory.
  for (const f of w.files ?? []) {
    try {
      files.push(await read(f));
    } catch {
      lost = true;
    }
  }
  await OnusShareIn.done({ id: w.id }).catch(() => undefined);
  // The next one, once the box has this one.
  if (w.more) setTimeout(tellShared, 300);
  return { text: w.text ?? "", title: w.title ?? "", files, lost };
}

/** Call once, before the first page draws, so the box always finds the phone's shares. */
export function setUpShareIn(): void {
  if (canShareIn()) registerShareSource(fromPhone);
}

/** Something is shared while ONUS is open: an open box takes it, and any other page goes to the box. */
export function watchShareIn(go: (path: string) => void): () => void {
  if (!canShareIn()) return () => undefined;
  const listening = OnusShareIn.addListener("shared", () => {
    if (!tellShared()) go(SHARED_PATH);
  });
  return () => void listening.then((l) => l.remove()).catch(() => undefined);
}
