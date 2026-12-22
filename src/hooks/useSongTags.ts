import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";

/** The three song fields the model and AI tags need. */
export interface SongTagFields {
  made_with?: string | null;
  model_version?: string | null;
  ai_level?: string | null;
}

type Row = { id: string; made_with: string | null; model_version: string | null; ai_level: string | null };

/** True when the object already carries the tag fields (a full songs row), so no lookup is needed. */
export function hasTagFields(song: object | null | undefined): song is SongTagFields {
  return !!song && ("model_version" in song || "ai_level" in song);
}

// Batches lookups made in the same moment (a list of covers) into one request.
let queue: { id: string; done: (r: Row | null) => void; fail: (e: unknown) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function flush() {
  const batch = queue;
  queue = [];
  timer = null;
  const ids = [...new Set(batch.map((b) => b.id))];
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    supabase
      .from("songs")
      .select("id, made_with, model_version, ai_level")
      .in("id", part)
      .then(({ data, error }) => {
        const byId = new Map(((data ?? []) as Row[]).map((r) => [r.id, r]));
        for (const b of batch) if (part.includes(b.id)) (error ? b.fail(error) : b.done(byId.get(b.id) ?? null));
      });
  }
}

function loadTags(id: string): Promise<Row | null> {
  if (!UUID.test(id)) return Promise.resolve(null);
  return new Promise((done, fail) => {
    queue.push({ id, done, fail });
    if (!timer) timer = setTimeout(flush, 0);
  });
}

/**
 * The model and AI tag fields for a song. Uses what the caller already has when it carries them,
 * and otherwise looks them up by id (radio, players, notifications pass only an id).
 */
export function useSongTags(id: string | null | undefined, known?: object | null): SongTagFields | null {
  const have = hasTagFields(known);
  const q = useQuery({
    queryKey: ["song-tags", id],
    queryFn: () => loadTags(id!),
    enabled: !!id && !have,
    staleTime: 10 * 60_000,
    retry: false,
  });
  if (have) return known as SongTagFields;
  return q.data ?? null;
}
