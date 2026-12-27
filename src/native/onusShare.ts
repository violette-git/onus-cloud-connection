import { registerPlugin } from "@capacitor/core";
import { pluginCan } from "./onusPlayer";

/**
 * Files made in the page (a flyer, a clip) out of the Android app: the phone's own share sheet, and its Pictures and
 * Downloads folders. The app's window can do neither by itself. The file goes over in pieces, so a big one never
 * holds up the screen. Older builds of the app do not have this: ask canShareFiles() first.
 */
interface OnusSharePlugin {
  begin(options: { name: string; mime: string }): Promise<{ id: string }>;
  append(options: { id: string; data: string }): Promise<void>;
  shareFile(options: { id: string; title: string; text?: string }): Promise<{ result: "shared" | "cancelled" }>;
  saveFile(options: { id: string }): Promise<{ place: "pictures" | "downloads" | "chosen" }>;
  /** Throws the file away again. */
  drop(options: { id: string }): Promise<void>;
}
const OnusShare = registerPlugin<OnusSharePlugin>("OnusShare");

const PIECE = 512 * 1024;

/** True only in an ONUS Android app that can share and save files. */
export const canShareFiles = (): boolean => pluginCan("OnusShare", "shareFile");

const base64 = (piece: Blob): Promise<string> =>
  new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^[^,]*,/, ""));
    r.onerror = () => no(r.error ?? new Error("The file could not be read."));
    r.readAsDataURL(piece);
  });

async function hand(blob: Blob, filename: string): Promise<string> {
  // A recorder names its codecs too ("video/mp4;codecs=..."); other apps only know the plain type.
  const mime = (blob.type.split(";")[0] ?? "").trim() || "application/octet-stream";
  const { id } = await OnusShare.begin({ name: filename, mime });
  try {
    for (let at = 0; at < blob.size; at += PIECE) await OnusShare.append({ id, data: await base64(blob.slice(at, at + PIECE)) });
  } catch (e) {
    void OnusShare.drop({ id }).catch(() => undefined);
    throw e;
  }
  return id;
}

/** Opens the phone's share sheet with the file. text goes along where the other app takes words too. */
export async function shareFile(blob: Blob, filename: string, title: string, text?: string): Promise<"shared" | "cancelled"> {
  const id = await hand(blob, filename);
  return (await OnusShare.shareFile({ id, title, text })).result;
}

/**
 * Saves the file on the phone: a picture in Pictures (so it is in the gallery), anything else in Downloads. Android 9
 * and older ask the person where to put it, and false means they backed out of that.
 */
export async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  const id = await hand(blob, filename);
  try {
    await OnusShare.saveFile({ id });
    return true;
  } catch (e) {
    void OnusShare.drop({ id }).catch(() => undefined);
    if ((e as { code?: string })?.code === "CANCELLED") return false;
    throw e;
  }
}
