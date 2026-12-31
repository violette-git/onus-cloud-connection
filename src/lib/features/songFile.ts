/**
 * Song files: the song's own audio file on its ONUS song page, for the ONUS app on phones and in cars
 * (which can only play real files) and, when the creator wants, for ONUS Radio too.
 *
 * A song file is a radio_tracks row (migration 20261218120000_onus_song_files.sql). The Pages worker
 * checks and stores the file (POST /radio/song-file, src/radio/routes.ts) with a smaller car copy
 * made in the browser (src/lib/carCopy).
 *
 * Suno's free plan is for personal use only, so a file plays on ONUS Radio and in the car app only
 * once its owner confirms it is their own song, downloaded with a paid plan download (song_file_confirm,
 * migration 20261221030000_onus_terms_fixes.sql). Files added before Dec 21 2026 keep playing until
 * radio_grace_until so the owner has time to confirm them.
 *
 * Every file also needs the artist's direct streaming permission: they own the recording and the song,
 * and give ONUS a free, non-exclusive permission to stream it on ONUS Radio, onus.social and the ONUS
 * apps, taken back by removing the file. They also say whether they belong to a songwriters' rights
 * group (migration 20261221050000_onus_stream_license.sql). Files added before Dec 21 2026 keep playing
 * until stream_license_grace_until.
 */
import { supabase } from "../supabase";
import { rows } from "./shared";

export const SONG_FILE_DAILY = 20;
/** ONUS admins have no daily limit: the allowance functions return 1000000 for them. */
export const SONG_FILE_NO_LIMIT_FLOOR = 100000;

/** True when the allowance means "no daily limit" (an ONUS admin). */
export function isNoDailyLimit(left: number | null | undefined): boolean {
  return typeof left === "number" && left >= SONG_FILE_NO_LIMIT_FLOOR;
}

export type SunoPlan = "pro" | "premier" | "platinum";
export const SUNO_PLANS: ReadonlyArray<{ value: SunoPlan; label: string }> = [
  { value: "pro", label: "Pro" },
  { value: "premier", label: "Premier" },
  { value: "platinum", label: "Platinum" },
];

/** The songwriters' rights group (performing rights organization) the artist belongs to, or none. */
export type ProGroup = "none" | "bmi" | "ascap" | "sesac" | "gmr" | "other";
export const PRO_GROUPS: ReadonlyArray<{ value: ProGroup; label: string }> = [
  { value: "none", label: "None" },
  { value: "bmi", label: "BMI" },
  { value: "ascap", label: "ASCAP" },
  { value: "sesac", label: "SESAC" },
  { value: "gmr", label: "GMR" },
  { value: "other", label: "Other" },
];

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
  /** The paid Suno plan the owner says this file was downloaded on. */
  suno_plan: SunoPlan | null;
  /** When the owner confirmed a paid plan download of their own song; null: not confirmed yet. */
  paid_download_confirmed_at: string | null;
  /** Older files keep playing until this time while they wait for the owner's confirmation. */
  radio_grace_until: string | null;
  /** When the owner gave ONUS the streaming permission for this file; null: not given yet. */
  stream_license_at: string | null;
  /** The songwriters' rights group the owner said they belong to. */
  pro_group: ProGroup | null;
  /** Older files keep playing until this time while they wait for the streaming permission. */
  stream_license_grace_until: string | null;
  /** Why the file waits for a look by ONUS before it plays. Missing on a database without the one box migration. */
  held_reason?: FileHeld | null;
  created_at: string;
}

export const songFileKeys = {
  all: ["song-file"] as const,
  forSong: (songId: string) => ["song-file", songId] as const,
  unconfirmed: ["song-file", "unconfirmed"] as const,
  unlicensed: ["song-file", "unlicensed"] as const,
};

/** What the song page and the owner's box read of a file. */
const SONG_FILE_SELECT =
  "id, song_id, uploader_id, status, on_radio, explicit, duration_ms, content_type, byte_size, car_r2_key, car_byte_size, suno_plan, paid_download_confirmed_at, radio_grace_until, stream_license_at, pro_group, stream_license_grace_until, held_reason, created_at";

/** The song's file: active for everyone, hidden too for its uploader (the table's rules decide). Names its columns, because some of the others are not for every reader. */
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

/**
 * The owner confirms one file is their own song (for Suno: downloaded with a paid plan download; other
 * tools: made on that tool's plan, or no plan for Another tool; song_file_confirm checks it), and
 * (with `license`) gives the streaming permission and their rights group in the same step.
 */
export async function confirmSongFile(trackId: string, plan: string | null, license = false, pro: ProGroup | null = null): Promise<SongFile> {
  const res = await supabase.rpc("song_file_confirm", { p_track: trackId, p_plan: plan, p_license: license, p_pro: pro });
  if (res.error) throw res.error;
  return res.data as SongFile;
}

/**
 * Confirms one new file from the owner's standing rights declaration (Settings, "Rights for all songs I
 * add"). The database reads the declaration itself and records it on the file
 * (song_file_confirm_standing, migration 20261221110000_onus_standing_rights.sql).
 */
export async function confirmSongFileStanding(trackId: string): Promise<SongFile> {
  const res = await supabase.rpc("song_file_confirm_standing", { p_track: trackId });
  if (res.error) throw res.error;
  return res.data as SongFile;
}

/* ------------------------------------------------------------------ standing rights declaration */

/** The owner's open standing rights declaration: one set of boxes for every song file they add while it is on. */
export interface StandingRights {
  id: string;
  user_id: string;
  plan: SunoPlan;
  pro_group: ProGroup;
  made_and_paid: boolean;
  stream_license: boolean;
  declared_at: string;
  revoked_at: string | null;
}

export const standingKeys = {
  mine: (uid: string) => ["standing-rights", uid] as const,
};

/** The caller's open declaration, or null when it is off (the table's rules show only their own rows). */
export async function fetchStandingRights(uid: string): Promise<StandingRights | null> {
  const list = rows<StandingRights>(
    await supabase.from("standing_rights").select("id, user_id, plan, pro_group, made_and_paid, stream_license, declared_at, revoked_at").eq("user_id", uid).is("revoked_at", null).limit(1),
  );
  return list[0] ?? null;
}

/** Turns the declaration on (both boxes must be ticked by the owner; the database checks again). */
export async function setStandingRights(plan: SunoPlan, pro: ProGroup, madeAndPaid: boolean, license: boolean): Promise<StandingRights> {
  const res = await supabase.rpc("set_standing_rights", { p_plan: plan, p_pro: pro, p_made_and_paid: madeAndPaid, p_license: license });
  if (res.error) throw res.error;
  return res.data as StandingRights;
}

/** Stops the declaration. Files already added keep their confirmation. */
export async function revokeStandingRights(): Promise<number> {
  const res = await supabase.rpc("revoke_standing_rights");
  if (res.error) throw res.error;
  return Number(res.data ?? 0);
}

export function planLabel(plan: string | null | undefined): string {
  return SUNO_PLANS.find((p) => p.value === plan)?.label ?? String(plan ?? "");
}

export function proLabel(pro: string | null | undefined): string {
  return PRO_GROUPS.find((p) => p.value === pro)?.label ?? String(pro ?? "");
}

/** The owner confirms every file of theirs that waits for it. Returns how many were confirmed. */
export async function confirmAllSongFiles(plan: SunoPlan): Promise<number> {
  const res = await supabase.rpc("song_file_confirm_all", { p_plan: plan });
  if (res.error) throw res.error;
  return Number(res.data ?? 0);
}

/** How many of this person's song files still need the paid plan confirmation, and the earliest grace end. */
export async function countUnconfirmedSongFiles(uid: string): Promise<{ count: number; graceUntil: string | null }> {
  const list = rows<Pick<SongFile, "id" | "radio_grace_until">>(
    await supabase.from("radio_tracks").select("id, radio_grace_until").eq("uploader_id", uid).neq("status", "removed").is("paid_download_confirmed_at", null).limit(500),
  );
  const graces = list.map((r) => r.radio_grace_until).filter((g): g is string => Boolean(g)).sort();
  return { count: list.length, graceUntil: graces[0] ?? null };
}

/** The owner gives the streaming permission for one file, with their rights group. */
export async function licenseSongFile(trackId: string, pro: ProGroup): Promise<SongFile> {
  const res = await supabase.rpc("song_file_license", { p_track: trackId, p_pro: pro });
  if (res.error) throw res.error;
  return res.data as SongFile;
}

/** The owner gives the streaming permission for every file of theirs that lacks it. Returns how many. */
export async function licenseAllSongFiles(pro: ProGroup): Promise<number> {
  const res = await supabase.rpc("song_file_license_all", { p_pro: pro });
  if (res.error) throw res.error;
  return Number(res.data ?? 0);
}

/** How many of this person's song files still need the streaming permission, and the earliest grace end. */
export async function countUnlicensedSongFiles(uid: string): Promise<{ count: number; graceUntil: string | null }> {
  const list = rows<Pick<SongFile, "id" | "stream_license_grace_until">>(
    await supabase.from("radio_tracks").select("id, stream_license_grace_until").eq("uploader_id", uid).neq("status", "removed").is("stream_license_at", null).limit(500),
  );
  const graces = list.map((r) => r.stream_license_grace_until).filter((g): g is string => Boolean(g)).sort();
  return { count: list.length, graceUntil: graces[0] ?? null };
}

async function accessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to add a song file.");
  return token;
}

/** Why a file waits for a check by ONUS before it plays on the radio or in the app. Its song is up either way. */
export type FileHeld = "other_name" | "name_taken" | "same_song";
export const HELD_WORDS: Record<FileHeld, string> = {
  other_name: "It's on your page. The file names another Suno account, so ONUS takes a look before it plays on the radio or in the app.",
  name_taken: "It's on your page. Another artist on ONUS uses the Suno name in this file, so ONUS takes a look before it plays on the radio or in the app.",
  same_song: "It's on your page. The same song is on another page too, so ONUS takes a look before it plays on the radio or in the app.",
};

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
export async function uploadSongFile(
  u: SongFileUpload,
): Promise<{ durationMs: number; carCopy: boolean; trackId: string | null; rightsNote: string | null; checking: boolean; held: FileHeld | null }> {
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
      let res: { error?: string; duration_ms?: number; car_copy?: boolean; track?: { id?: unknown } | null; rights_note?: unknown; checking?: unknown; held?: unknown } = {};
      try {
        res = JSON.parse(xhr.responseText) as typeof res;
      } catch {
        res = {};
      }
      if (xhr.status >= 200 && xhr.status < 300)
        resolve({
          durationMs: Number(res.duration_ms ?? u.durationMs ?? 0),
          carCopy: Boolean(res.car_copy),
          trackId: typeof res.track?.id === "string" ? res.track.id : null,
          rightsNote: typeof res.rights_note === "string" ? res.rights_note : null,
          checking: res.checking === true,
          held: res.held === "other_name" || res.held === "name_taken" || res.held === "same_song" ? res.held : null,
        });
      else reject(new Error(res.error ?? (xhr.status === 404 ? "Song files are not switched on yet." : "ONUS could not add the file just now. Try again in a minute.")));
    };
    xhr.send(body);
  });
}

/* ------------------------------------------------------------------ the "Add songs" box */

export interface MySongForFiles {
  id: string;
  title: string;
  suno_song_id: string | null;
  cover_url: string | null;
  cover_checked_at: string | null;
  created_at: string;
  made_with: string | null;
  ai_level: string | null;
  genres: string[] | null;
  style: string | null;
  credits: string | null;
  /** The song's page on another tool's or music site. */
  source_url: string | null;
  /** "active" or "hidden" when the song already has a file, null when it has none. */
  file_status: "active" | "hidden" | null;
}

export const bulkFileKeys = {
  songs: (uid: string) => ["song-file", "mine", uid] as const,
  allowance: (uid: string) => ["song-file", "allowance", uid] as const,
};

/** All of the person's ONUS songs, each marked with whether it already has a file. */
export async function listMySongsForFiles(uid: string): Promise<MySongForFiles[]> {
  const [songs, files] = await Promise.all([
    supabase.from("songs").select("id, title, suno_song_id, cover_url, cover_checked_at, created_at, made_with, ai_level, genres, style, credits, source_url").eq("owner_id", uid).order("created_at", { ascending: false }).limit(500),
    supabase.from("radio_tracks").select("song_id, status").eq("uploader_id", uid).neq("status", "removed").limit(1000),
  ]);
  const songRows = rows<Omit<MySongForFiles, "file_status">>(songs);
  const fileRows = rows<{ song_id: string | null; status: "active" | "hidden" }>(files);
  const status = new Map<string, "active" | "hidden">();
  for (const f of fileRows) if (f.song_id && status.get(f.song_id) !== "hidden") status.set(f.song_id, f.status);
  return songRows.map((s) => ({ ...s, file_status: status.get(s.id) ?? null }));
}

/** Files the person can still add today (20 in any 24 hours; ONUS admins get 1000000, see isNoDailyLimit). */
export async function fetchSongFileAllowance(): Promise<number> {
  const res = await supabase.rpc("song_file_allowance");
  if (res.error) throw res.error;
  return Math.max(0, Number(res.data ?? 0));
}

/** True for the server's "20 a day" refusal. */
export function isDailyLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? "");
  return /song files a day/i.test(msg);
}

/** True for the server's refusal to add a second file to a song. */
export function isAlreadyHasFileError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? "");
  return /already has a file|waiting for review/i.test(msg);
}
