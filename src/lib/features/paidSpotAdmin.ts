/** The paid spot for the owner: who has it and when (migration 20261230200000). Apart, so the site doesn't load the console's code. */
import { adminKeys, rpc, useAdminWrite } from "./admin";
import { SPOT_KEY, type PaidSpot } from "./paidSpot";

export interface BookedSpot extends PaidSpot {
  starts_on: string;
  ends_on: string;
}
export const SPOT_MAX = { name: 40, line: 90, link_text: 24 } as const;

export async function fetchSpots(): Promise<{ today: string; spots: BookedSpot[] }> {
  const d = await rpc<{ today?: string; spots?: BookedSpot[] } | null>("admin_paid_spots");
  return { today: d?.today ?? "", spots: d?.spots ?? [] };
}
export const spotAdminKey = [...adminKeys.all, "paid-spot"] as const;
export const useSpotSave = () => useAdminWrite((s: Omit<BookedSpot, "id"> & { id: string | null }) => rpc<string>("admin_paid_spot_save", { p: s }), [SPOT_KEY]);
export const useSpotDelete = () => useAdminWrite((id: string) => rpc<null>("admin_paid_spot_delete", { p_id: id }), [SPOT_KEY]);

const PICTURE = 160;
/** The middle of a photo as a small square JPEG that fits in the row. */
export async function spotPicture(file: File): Promise<string> {
  const { openPhoto } = await import("./pictures");
  const photo = await openPhoto(file);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PICTURE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser couldn't make the picture. Try another browser.");
    const side = Math.min(photo.w, photo.h);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, PICTURE, PICTURE);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo.img, (photo.w - side) / 2, (photo.h - side) / 2, side, side, 0, 0, PICTURE, PICTURE);
    for (const q of [0.88, 0.75, 0.6, 0.45]) {
      const out = canvas.toDataURL("image/jpeg", q);
      if (out.startsWith("data:image/jpeg") && out.length <= 60000) return out;
    }
  } finally {
    URL.revokeObjectURL(photo.url);
  }
  throw new Error("That picture is too detailed to shrink. Try a simpler one.");
}
