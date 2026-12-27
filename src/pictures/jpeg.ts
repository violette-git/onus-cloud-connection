/**
 * Reads a JPEG by its own bytes and writes it out again with only what is needed to draw it: tables, frame and scans.
 * Every other part (EXIF with the place and camera, XMP, thumbnails, comments, anything after the end) is left out, so
 * nothing hidden is ever stored, whatever the sender's device did. Returns null when it is not a whole, plain JPEG.
 */
export interface CleanJpeg {
  bytes: Uint8Array;
  width: number;
  height: number;
}

const JFIF = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00];
const SOF0 = 0xc0, SOF2 = 0xc2, DHT = 0xc4, SOI = 0xd8, EOI = 0xd9, SOS = 0xda, DQT = 0xdb, DRI = 0xdd;

export function cleanJpeg(b: Uint8Array): CleanJpeg | null {
  if (b.length < 125 || b[0] !== 0xff || b[1] !== SOI) return null;
  const keep: Array<[number, number]> = []; // [from, to) spans that go in the clean copy
  let width = 0, height = 0, scans = 0, quant = 0, huff = 0;
  let i = 2;
  for (;;) {
    if (b[i] !== 0xff) return null;
    while (b[i + 1] === 0xff) i++; // fill bytes
    const start = i;
    const marker = b[i + 1];
    if (marker === undefined) return null;
    if (marker === EOI) break;
    const length = ((b[i + 2] ?? 0) << 8) | (b[i + 3] ?? 0);
    const next = i + 2 + length;
    if (length < 2 || next > b.length) return null;
    const appOrComment = (marker >= 0xe0 && marker <= 0xef) || marker === 0xfe;
    if (marker === SOF0 || marker === SOF2) {
      const parts = b[i + 9] ?? 0;
      if (width || length !== 8 + parts * 3 || (parts !== 1 && parts !== 3) || b[i + 4] !== 8) return null;
      height = ((b[i + 5] ?? 0) << 8) | (b[i + 6] ?? 0);
      width = ((b[i + 7] ?? 0) << 8) | (b[i + 8] ?? 0);
      if (!width || !height) return null;
    } else if (marker === DQT) quant++;
    else if (marker === DHT) huff++;
    else if (marker !== DRI && marker !== SOS && !appOrComment) return null;
    if (marker !== SOS) {
      if (!appOrComment) keep.push([start, next]);
      i = next;
      continue;
    }
    if (!width || !quant || !huff || ++scans > 64) return null;
    // the picture's own data runs to the next real marker (0xff00 is a plain 0xff, 0xffd0 to d7 are restarts)
    let e = next;
    for (;;) {
      e = b.indexOf(0xff, e);
      if (e < 0 || e + 1 >= b.length) return null; // cut short
      const m = b[e + 1]!;
      if (m === 0x00 || (m >= 0xd0 && m <= 0xd7)) e += 2;
      else if (m === 0xff) e += 1;
      else break;
    }
    if (e === next) return null;
    keep.push([start, e]);
    i = e;
  }
  if (!scans) return null;
  const out = new Uint8Array(2 + JFIF.length + keep.reduce((n, [from, to]) => n + to - from, 0) + 2);
  out.set([0xff, SOI, ...JFIF]);
  let at = 2 + JFIF.length;
  for (const [from, to] of keep) {
    out.set(b.subarray(from, to), at);
    at += to - from;
  }
  out.set([0xff, EOI], at);
  return { bytes: out, width, height };
}
