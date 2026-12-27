/** The crop screen's sums: which part of the photo is inside the frame. All in the photo's own pixels, so turning or unfolding a phone mid-crop changes nothing. */
export interface Photo {
  w: number;
  h: number;
}
/** The middle of the frame on the photo, and how far it is zoomed in (1 = as much of the photo as fits). */
export interface Crop {
  x: number;
  y: number;
  zoom: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export const MAX_ZOOM = 5;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export function cropBox(p: Photo, aspect: number, c: Crop): Box {
  const w = Math.min(p.w, p.h * aspect) / c.zoom;
  const h = w / aspect;
  return { x: c.x - w / 2, y: c.y - h / 2, w, h };
}

/** Keeps the frame filled: no zooming out past the photo, no dragging its edge into the frame. */
export function settle(p: Photo, aspect: number, c: Crop): Crop {
  const zoom = clamp(Number.isFinite(c.zoom) ? c.zoom : 1, 1, MAX_ZOOM);
  const { w, h } = cropBox(p, aspect, { ...c, zoom });
  return { zoom, x: clamp(c.x, w / 2, p.w - w / 2), y: clamp(c.y, h / 2, p.h - h / 2) };
}

/** Faces sit in the upper part of a tall photo, so a round picture starts a little above the middle. */
export function startCrop(p: Photo, aspect: number): Crop {
  return settle(p, aspect, { x: p.w / 2, y: p.h > p.w && aspect === 1 ? p.h * 0.42 : p.h / 2, zoom: 1 });
}

/** The photo follows the finger: dx and dy are parts of the frame's width and height. */
export function dragBy(p: Photo, aspect: number, c: Crop, dx: number, dy: number): Crop {
  const { w, h } = cropBox(p, aspect, c);
  return settle(p, aspect, { ...c, x: c.x - dx * w, y: c.y - dy * h });
}

/** Zooms so that the spot under the fingers (0 to 1 across and down the frame) stays under them. */
export function zoomTo(p: Photo, aspect: number, c: Crop, zoom: number, atX = 0.5, atY = 0.5): Crop {
  const was = cropBox(p, aspect, c);
  const z = clamp(zoom, 1, MAX_ZOOM);
  const now = cropBox(p, aspect, { ...c, zoom: z });
  return settle(p, aspect, { zoom: z, x: was.x + atX * was.w + (0.5 - atX) * now.w, y: was.y + atY * was.h + (0.5 - atY) * now.h });
}

/** Where to draw the whole photo so that the crop fills the frame, in percent of the frame. */
export function placeInFrame(p: Photo, aspect: number, c: Crop): { width: string; height: string; left: string; top: string } {
  const b = cropBox(p, aspect, c);
  const pc = (n: number) => `${(n * 100).toFixed(3)}%`;
  return { width: pc(p.w / b.w), height: pc(p.h / b.h), left: pc(-b.x / b.w), top: pc(-b.y / b.h) };
}

/** True when the part in the frame has fewer than half the dots it will be shown with. */
export const looksSoft = (p: Photo, aspect: number, c: Crop, outWidth: number): boolean => cropBox(p, aspect, c).w < outWidth * 0.5;
