/** Sizes of uploaded profile pictures and banners, shared by the page that makes them and the worker that checks them. */
export type PictureKind = "avatar" | "banner";
export const PICTURE_SIZE: Record<PictureKind, { width: number; height: number }> = {
  avatar: { width: 512, height: 512 },
  banner: { width: 1800, height: 600 },
};
export const PICTURE_MAX_BYTES = 1024 * 1024;
export const isPictureKind = (v: unknown): v is PictureKind => v === "avatar" || v === "banner";
