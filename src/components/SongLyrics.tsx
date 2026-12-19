/**
 * The Lyrics section on a song page: collapsed by default, shown only when the lyrics are shared
 * (the database hides them otherwise). The owner also sees the Share my lyrics switch.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSongLyrics, lyricsKeys } from "../lib/features/lyrics";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import type { Song } from "../lib/types";
import { Toggle } from "./Field";
import { useToast } from "./Toast";

export function SongLyrics({ song, isOwner }: { song: Song; isOwner: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: lyricsKeys.song(song.id), queryFn: () => getSongLyrics(song.id) });
  const text = q.data?.lyrics?.trim() ?? "";
  const shared = song.share_lyrics !== false;
  if (!text && !isOwner) return null;
  if (!text && isOwner && shared) return null;

  const setShare = async (next: boolean) => {
    const { error } = await supabase.from("songs").update({ share_lyrics: next }).eq("id", song.id);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["song", song.id] });
    await qc.invalidateQueries({ queryKey: lyricsKeys.song(song.id) });
  };

  return (
    <section className="card p-5 sm:p-6">
      {text ? (
        <details className="group">
          <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-3">
            <h2 className="label">Lyrics</h2>
            <span className="text-sm text-accent-text group-open:hidden">Show</span>
            <span className="hidden text-sm text-accent-text group-open:inline">Hide</span>
          </summary>
          <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{text}</p>
        </details>
      ) : (
        <h2 className="label">Lyrics</h2>
      )}
      {isOwner ? (
        <div className="mt-4 border-t border-ink-600 pt-4">
          <Toggle
            checked={shared}
            onChange={(v) => void setShare(v)}
            label="Share my lyrics"
            description={shared ? "Anyone can read the lyrics on this page." : "Only you can see the lyrics."}
          />
        </div>
      ) : null}
    </section>
  );
}
