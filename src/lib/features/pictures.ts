/**
 * Uploading a profile picture or banner: the photo is opened, cropped, shrunk and re-made as a JPEG on this device
 * (which already leaves out the place and camera hidden in photos), then the worker checks and stores it
 * (src/pictures/routes.ts) and puts it on the profile.
 */
import { supabase } from "../supabase";
import { PICTURE_MAX_BYTES, PICTURE_SIZE, type PictureKind } from "../../pictures/spec";
import { cropBox, type Crop, type Photo } from "./new/crop";

export { PICTURE_SIZE, type PictureKind } from "../../pictures/spec";

export interface OpenPhoto extends Photo {
  url: string;
  img: HTMLImageElement;
}

/** Opens a chosen file as a picture, the right way up. Throws plain words when this device can't read it. */
export async function openPhoto(file: File): Promise<OpenPhoto> {
  const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (file.type && !file.type.startsWith("image/")) throw new Error("That file isn't a photo. Choose a picture.");
  if (file.size > 60 * 1024 * 1024) throw new Error("That photo is over 60 MB. Choose a smaller one.");
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight) throw new Error("empty");
  } catch {
    URL.revokeObjectURL(url);
    throw new Error(
      heic
        ? "This browser can't open HEIC photos. Take a screenshot of the photo and choose that, or save it as a JPEG first."
        : "That picture didn't open. Try another one, like a JPEG or PNG.",
    );
  }
  return { url, img, w: img.naturalWidth, h: img.naturalHeight };
}

/** Draws the part in the frame at its final size. See-through parts get ONUS's night color, not black boxes. */
export async function makePicture(photo: OpenPhoto, kind: PictureKind, crop: Crop): Promise<Blob> {
  const { width, height } = PICTURE_SIZE[kind];
  const box = cropBox(photo, width / height, crop);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser couldn't make the picture. Try another browser.");
  ctx.fillStyle = "#17150f";
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(photo.img, box.x, box.y, box.w, box.h, 0, 0, width, height);
  for (const quality of [0.88, 0.78, 0.6]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.type === "image/jpeg" && blob.size <= PICTURE_MAX_BYTES * 0.9) return blob;
  }
  throw new Error("This browser couldn't make the picture. Try another photo.");
}

export async function post(path: string, body: BodyInit | null, type: string): Promise<{ url?: string }> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to change your picture.");
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { authorization: `Bearer ${token}`, accept: "application/json", "content-type": type }, body });
  } catch {
    throw new Error("The upload stopped. Check your connection and try again.");
  }
  const out = (await res.json().catch(() => ({}))) as { error?: string; url?: string };
  if (!res.ok) throw new Error(out.error ?? "ONUS could not change your picture just now. Try again in a minute.");
  return out;
}

export const sendPicture = (kind: PictureKind, blob: Blob) => post(`/api/picture?kind=${kind}`, blob, "image/jpeg");
export const removePicture = (kind: PictureKind) => post(`/api/picture/remove?kind=${kind}`, null, "text/plain");
/** For moderators: takes someone's picture off and settles the open reports on their profile. */
export const removeMemberPicture = (user: string, kind: PictureKind, note: string | null) =>
  post(`/api/picture/remove?kind=${kind}&user=${encodeURIComponent(user)}`, note, "text/plain");
/** For moderators: takes a song's cover off. */
export const removeSongCover = (song: string, note: string | null) => post(`/api/picture/remove?kind=cover&song=${encodeURIComponent(song)}&moderate=1`, note, "text/plain");
