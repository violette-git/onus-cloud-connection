/**
 * The Lyrics section on a song page: collapsed by default, shown only when the lyrics are shared
 * (the database hides them otherwise). The owner types or pastes the lyrics (ONUS doesn't read them
 * from Suno), flips the Share my lyrics switch, and chooses whether the ONUS Radio hosts may read them.
 */
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { getSongLyrics, lyricsKeys, saveSongLyrics, setHostsMayUseLyrics } from "../lib/features/lyrics";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import type { Song } from "../lib/types";
import { Toggle } from "./Field";
import { HostsLyricsCheck, LyricsField } from "./LyricsField";
import { useToast } from "./Toast";
import { Button } from "./ui";

export function SongLyrics({ song, isOwner }: { song: Song; isOwner: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: lyricsKeys.song(song.id), queryFn: () => getSongLyrics(song.id) });
  const text = q.data?.lyrics?.trim() ?? "";
  const hasRow = Boolean(q.data);
  const shared = song.share_lyrics !== false;
  const hostsMay = song.hosts_may_use_lyrics === true;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingHosts, setSavingHosts] = useState(false);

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

  const setHosts = async (next: boolean) => {
    setSavingHosts(true);
    try {
      await setHostsMayUseLyrics(song.id, next);
      await refresh();
      toast.success(next ? "Saved. The radio hosts may read these lyrics." : "Saved. The radio hosts won't read these lyrics.");
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setSavingHosts(false);
    }
  };

  const open = () => {
    setDraft(text);
    setEditing(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveSongLyrics(song.id, draft, shared);
      await refresh();
      toast.success(draft.trim() ? "Lyrics saved." : "Saved as an instrumental.");
      setEditing(false);
    } catch (e) {
      toast.error(`Could not save the lyrics. ${friendlyError(e)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="lyrics-h">
      {editing ? (
        <>
          <h2 id="lyrics-h" className="label mb-3">
            Edit lyrics
          </h2>
          <LyricsField value={draft} onChange={setDraft} />
          <div className="mt-4 flex flex-wrap gap-3">
            <Button onClick={() => void save()} loading={saving}>
              Save lyrics
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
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
            {hasRow ? "Saved as an instrumental, no lyrics." : isOwner ? "No lyrics on this song yet. Paste them in from Suno yourself or type them." : "No lyrics on this song yet."}
          </p>
        </>
      )}
      {isOwner && !editing ? (
        <div className="mt-4 flex flex-wrap gap-3">
          <Button size="sm" variant="secondary" onClick={open}>
            <Pencil className="h-4 w-4" aria-hidden /> {text ? "Edit lyrics" : "Add lyrics"}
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
          <div className="mt-4">
            <HostsLyricsCheck checked={hostsMay} onChange={(v) => void setHosts(v)} disabled={savingHosts} />
          </div>
        </div>
      ) : null}
    </section>
  );
}
