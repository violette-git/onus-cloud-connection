/**
 * The Lyrics section on a song page: collapsed by default, shown only when the lyrics are shared
 * (the database hides them otherwise). The owner can edit the lyrics, fill them from the song's
 * Suno page, and flip the Share my lyrics switch.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil } from "lucide-react";
import { getSongLyrics, lyricsKeys, saveSongLyrics, sunoClipId } from "../lib/features/lyrics";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import type { Song } from "../lib/types";
import { Toggle } from "./Field";
import { LyricsField } from "./LyricsField";
import { useToast } from "./Toast";
import { Button } from "./ui";

export function SongLyrics({ song, isOwner }: { song: Song; isOwner: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: lyricsKeys.song(song.id), queryFn: () => getSongLyrics(song.id) });
  const text = q.data?.lyrics?.trim() ?? "";
  const hasRow = Boolean(q.data);
  const shared = song.share_lyrics !== false;
  const clipId = sunoClipId(song);
  // null: not editing. "edit": edit what is saved. "fill": start from the Suno page.
  const [mode, setMode] = useState<null | "edit" | "fill">(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  if (!isOwner && !text) return null;
  if (isOwner && q.isLoading) return null;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["song", song.id] });
    await qc.invalidateQueries({ queryKey: lyricsKeys.song(song.id) });
  };

  const setShare = async (next: boolean) => {
    const { error } = await supabase.from("songs").update({ share_lyrics: next }).eq("id", song.id);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    await refresh();
  };

  const open = (m: "edit" | "fill") => {
    setDraft(m === "edit" ? text : "");
    setMode(m);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveSongLyrics(song.id, draft, shared);
      await refresh();
      toast.success(draft.trim() ? "Lyrics saved." : "Saved as an instrumental.");
      setMode(null);
    } catch (e) {
      toast.error(`Could not save the lyrics. ${friendlyError(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="lyrics-h">
      {mode ? (
        <>
          <h2 id="lyrics-h" className="label mb-3">
            {mode === "fill" ? "Lyrics from Suno" : "Edit lyrics"}
          </h2>
          <LyricsField key={mode} clipId={clipId} value={draft} onChange={setDraft} autoFill={mode === "fill"} />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => void save()} loading={saving}>
              Save lyrics
            </Button>
            <Button variant="ghost" onClick={() => setMode(null)} disabled={saving}>
              Cancel
            </Button>
          </div>
        </>
      ) : text ? (
        <details className="group">
          <summary className="flex min-h-[32px] cursor-pointer list-none items-center justify-between gap-3">
            <h2 id="lyrics-h" className="label">
              Lyrics
            </h2>
            <span className="text-sm text-accent-text group-open:hidden">Show</span>
            <span className="hidden text-sm text-accent-text group-open:inline">Hide</span>
          </summary>
          <p className="mt-3 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{text}</p>
        </details>
      ) : (
        <>
          <h2 id="lyrics-h" className="label">
            Lyrics
          </h2>
          <p className="mt-2 text-sm text-fg-muted">
            {hasRow ? "Saved as an instrumental, no lyrics." : clipId ? "No lyrics on this song yet. Pull them from your Suno page or type them in." : "No lyrics on this song yet. Type them in."}
          </p>
        </>
      )}
      {isOwner && !mode ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {!hasRow && clipId && (
            <Button size="sm" onClick={() => open("fill")}>
              <Download className="h-4 w-4" aria-hidden /> Fill from Suno
            </Button>
          )}
          <Button size="sm" variant="secondary" onClick={() => open("edit")}>
            <Pencil className="h-4 w-4" aria-hidden /> {text ? "Edit lyrics" : "Type lyrics"}
          </Button>
        </div>
      ) : null}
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
