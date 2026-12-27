/** The cover inside a song file becomes the song's cover on ONUS: made square and small on this device, then sent. */
import { openPhoto, post } from "./pictures";

export const COVER_SIDE = 360;

async function square(cover: Blob): Promise<Blob> {
  const url = URL.createObjectURL(cover);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = COVER_SIDE;
    const ctx = canvas.getContext("2d");
    if (!side || !ctx) throw new Error("This browser couldn't make the cover.");
    ctx.fillStyle = "#17150f";
    ctx.fillRect(0, 0, COVER_SIDE, COVER_SIDE);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, COVER_SIDE, COVER_SIDE);
    const out = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
    if (out?.type !== "image/jpeg") throw new Error("This browser couldn't make the cover.");
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The artist's own pick from the song page: takes the place of the cover there is. Throws plain words. */
export async function changeSongCover(songId: string, file: File): Promise<void> {
  URL.revokeObjectURL((await openPhoto(file)).url);
  await post(`/api/picture?kind=cover&replace=1&song=${encodeURIComponent(songId)}`, await square(file), "image/jpeg");
}

/** Takes the cover off. The song then has its ONUS plate. */
export async function clearSongCover(songId: string): Promise<void> {
  await post(`/api/picture/remove?kind=cover&song=${encodeURIComponent(songId)}`, null, "text/plain");
}

/** Best effort: a song is fine without its cover, so this never throws. */
export async function sendSongCover(songId: string, cover: Blob): Promise<boolean> {
  try {
    await post(`/api/picture?kind=cover&song=${encodeURIComponent(songId)}`, await square(cover), "image/jpeg");
    return true;
  } catch {
    return false;
  }
}
