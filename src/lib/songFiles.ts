/** Which songs have their own confirmed file on ONUS, so ONUS's own player can play, pause and show them. */
import { useQuery } from "@tanstack/react-query";
import { audioUrl } from "./features/radio";
import { supabase } from "./supabase";

export interface PlayableFile {
  r2_key: string;
  car_r2_key: string | null;
  content_type: string;
  paid_download_confirmed_at: string | null;
  radio_grace_until: string | null;
  stream_license_at: string | null;
  stream_license_grace_until: string | null;
}

/** Same rule as radio_track_cleared(): confirmed by its owner (or still in its grace period) before it streams on ONUS. */
export function fileCleared(f: PlayableFile, now = Date.now()): boolean {
  const live = (at: string | null) => !!at && Date.parse(at) > now;
  return (!!f.paid_download_confirmed_at || live(f.radio_grace_until)) && (!!f.stream_license_at || live(f.stream_license_grace_until));
}

/** The address of the newest confirmed file of each song that has one. The smaller copy when a song has two. */
async function fetchFiles(ids: string[]): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from("radio_tracks")
    .select("song_id, r2_key, car_r2_key, content_type, paid_download_confirmed_at, radio_grace_until, stream_license_at, stream_license_grace_until")
    .in("song_id", ids)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const out = new Map<string, string>();
  for (const f of (data ?? []) as (PlayableFile & { song_id: string })[]) {
    if (!out.has(f.song_id) && fileCleared(f)) out.set(f.song_id, audioUrl(f.car_r2_key ?? f.r2_key));
  }
  return out;
}

/* A page of songs asks once for all its rows: the ids asked for in the same moment go out together. */
let waiting: { ids: Set<string>; answer: Promise<Map<string, string>> } | null = null;
const MOST = 80;
export async function loadSongFile(id: string): Promise<string | null> {
  if (!waiting || waiting.ids.size >= MOST) {
    const ids = new Set<string>();
    const mine = {
      ids,
      answer: new Promise<void>((go) => setTimeout(go, 20)).then(() => {
        if (waiting === mine) waiting = null;
        return fetchFiles([...ids]);
      }),
    };
    waiting = mine;
  }
  waiting.ids.add(id);
  return (await waiting.answer).get(id) ?? null;
}

const isId = (id: string | null | undefined): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);

/* The key starts like the song page's own file query, so a new file refreshes both, but must not equal it: that one holds the whole row. */
/** The address of a song's own file, null when it has none, undefined until that is known. */
export function useSongFile(id: string | null | undefined): string | null | undefined {
  const q = useQuery({ queryKey: ["song-file", "address", id ?? ""], queryFn: () => loadSongFile(id!), enabled: isId(id), staleTime: 5 * 60_000, retry: 1 });
  return isId(id) ? (q.isError ? null : q.data) : null;
}
