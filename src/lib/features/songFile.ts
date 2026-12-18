/**
 * Song files: the song's own audio file on its ONUS song page, for the ONUS app on phones and in cars
 * (which can only play real files) and, when the creator wants, for Late Night Radio too.
 *
 * A song file is a radio_tracks row (migration 20261218120000_onus_song_files.sql). The Pages worker
 * checks and stores the file (POST /radio/song-file, src/radio/routes.ts) with a smaller car copy
 * made in the browser (src/lib/carCopy).
 */
import { supabase } from "../supabase";
import { rows } from "./shared";

export const SONG_FILE_DAILY = 20;

export interface SongFile {
  id: string;
  song_id: string;
  uploader_id: string;
  status: "active" | "hidden" | "removed";
  on_radio: boolean;
  explicit: boolean;
  duration_ms: number;
  content_type: string;
  byte_size: number;
  car_r2_key: string | null;
  car_byte_size: number | null;
  created_at: string;
}

export const songFileKeys = {
  all: ["song-file"] as const,
  forSong: (songId: string) => ["song-file", songId] as const,
};

const SONG_FILE_SELECT = "id, song_id, uploader_id, status, on_radio, explicit, duration_ms, content_type, byte_size, car_r2_key, car_byte_size, created_at";

/** The song's file: active for everyone, hidden too for its uploader (the table's rules decide). */
export async function fetchSongFile(songId: string): Promise<SongFile | null> {
  const list = rows<SongFile>(
    await supabase.from("radio_tracks").select(SONG_FILE_SELECT).eq("song_id", songId).neq("status", "removed").order("created_at", { ascending: false }).limit(1),
  );
  return list[0] ?? null;
}

export async function updateSongFile(trackId: string, change: { explicit?: boolean; onRadio?: boolean }): Promise<SongFile> {
  const res = await supabase.rpc("song_file_update", {
    p_track: trackId,
    p_explicit: change.explicit ?? null,
    p_on_radio: change.onRadio ?? null,
  });
  if (res.error) throw res.error;
  return res.data as SongFile;
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to add a song file.");
  return token;
}

export interface SongFileUpload {
  songId: string;
  file: File;
  /** The smaller copy for phones and cars, or null to send the original alone. */
  car: Blob | null;
  durationMs: number | null;
  explicit: boolean;
  onRadio: boolean;
  onProgress?: (fraction: number) => void;
}

/** Sends the original and the car copy in one request (original bytes, then car bytes; `split` says where). */
export async function uploadSongFile(u: SongFileUpload): Promise<{ durationMs: number; carCopy: boolean }> {
  const token = await accessToken();
  const params = new URLSearchParams({
    song: u.songId,
    rights: "1",
    explicit: u.explicit ? "1" : "0",
    radio: u.onRadio ? "1" : "0",
    split: String(u.file.size),
  });
  if (u.durationMs) params.set("duration_ms", String(Math.round(u.durationMs)));
  const body = u.car ? new Blob([u.file, u.car], { type: "application/octet-stream" }) : u.file;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/radio/song-file?${params.toString()}`);
    xhr.setRequestHeader("authorization", `Bearer ${token}`);
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.setRequestHeader("accept", "application/json");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) u.onProgress?.(e.loaded / e.total);
    };
    xhr.onerror = () => reject(new Error("The upload stopped. Check your connection and try again."));
    xhr.onload = () => {
      let res: { error?: string; duration_ms?: number; car_copy?: boolean } = {};
      try {
        res = JSON.parse(xhr.responseText) as typeof res;
      } catch {
        res = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve({ durationMs: Number(res.duration_ms ?? u.durationMs ?? 0), carCopy: Boolean(res.car_copy) });
      else reject(new Error(res.error ?? (xhr.status === 404 ? "Song files are not switched on yet." : "ONUS could not add the file just now. Try again in a minute.")));
    };
    xhr.send(body);
  });
}
