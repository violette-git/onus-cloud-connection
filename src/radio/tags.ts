/**
 * What an uploaded audio file says about itself: the title, the artist name and its Suno song. The reading is the
 * same code the "Add songs" box runs on the person's own device (src/lib/features/new/songTags.ts), so the page and
 * this worker can never say two different things about one file.
 *
 * Anyone can edit these before sending the file, so they are a sign, never proof.
 */
import { readSongTags } from "../lib/features/new/songTags";

export interface FileTags {
  title: string | null;
  artist: string | null;
  /** The id in https://suno.com/song/<id>, lower case. */
  sunoId: string | null;
}

/** The bytes as the little of a Blob that the reader uses, without a second copy of a big file in memory. */
function view(b: Uint8Array): Blob {
  const at = (n: number | undefined, or: number) => Math.min(Math.max(n ?? or, 0), b.length);
  const part = {
    size: b.length,
    slice: (from?: number, to?: number) => view(b.subarray(at(from, 0), Math.max(at(from, 0), at(to, b.length)))),
    arrayBuffer: async () => new Uint8Array(b).buffer,
  };
  return part as unknown as Blob;
}

/** Never throws: what can't be read is null. */
export async function readTags(b: Uint8Array): Promise<FileTags> {
  const { title, artist, sunoId } = await readSongTags(view(b));
  return { title, artist, sunoId };
}

/**
 * The Suno name and song in a file, for the check at upload. The artist name counts only next to a Suno song: in a
 * file from any other program it is whatever the artist calls themselves there, not a name on Suno.
 */
export async function sunoClaims(b: Uint8Array): Promise<{ name: string | null; sunoId: string | null }> {
  const t = await readTags(b);
  return { name: t.sunoId ? t.artist : null, sunoId: t.sunoId };
}
