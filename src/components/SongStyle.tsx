/**
 * The Style line on a song page: the song's Suno style prompt, collapsed by default. The owner can
 * edit the style and the genres together ("Edit style and genres"), refill the style from the song's
 * Suno page, and pick genres from the style when the auto-picked ones turned out wrong.
 */
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Tags } from "lucide-react";
import { supabase } from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { GENRE_PRESETS, LIMITS } from "../lib/constants";
import { pickGenres } from "../lib/genres";
import { STYLE_MAX, sunoClipId } from "../lib/features/lyrics";
import type { Song } from "../lib/types";
import { ChipInput } from "./ChipInput";
import { Modal } from "./Dialog";
import { FormError } from "./Field";
import { StyleField } from "./StyleField";
import { useToast } from "./Toast";
import { Button } from "./ui";

export function SongStyle({ song, isOwner }: { song: Song; isOwner: boolean }) {
  const [editing, setEditing] = useState(false);
  const style = song.style?.trim() ?? "";
  if (!style && !isOwner) return null;
  return (
    <div className="mt-3">
      {style ? (
        <details className="group text-sm">
          <summary className="inline-flex min-h-[28px] cursor-pointer list-none items-center gap-1.5 text-fg-muted hover:text-fg-soft">
            <span className="font-medium">Style</span>
            <span className="text-accent-text group-open:hidden">Show</span>
            <span className="hidden text-accent-text group-open:inline">Hide</span>
          </summary>
          <p className="mt-1 break-words text-sm leading-relaxed text-fg-muted">{style}</p>
        </details>
      ) : null}
      {isOwner ? (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="mt-1 inline-flex min-h-[32px] items-center gap-1.5 text-sm text-accent-text hover:underline"
        >
          <Tags className="h-3.5 w-3.5" aria-hidden /> Edit style and genres
        </button>
      ) : null}
      {isOwner ? (
        <Modal open={editing} onClose={() => setEditing(false)} title="Edit style and genres">
          {editing ? <StyleGenresForm song={song} onDone={() => setEditing(false)} /> : null}
        </Modal>
      ) : null}
    </div>
  );
}

function StyleGenresForm({ song, onDone }: { song: Song; onDone: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const clipId = sunoClipId(song);
  const [style, setStyle] = useState(song.style ?? "");
  const [genres, setGenres] = useState<string[]>(song.genres ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const suggested = pickGenres(style, GENRE_PRESETS);
  const same = suggested.length > 0 && suggested.join("|") === genres.join("|");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: err } = await supabase
      .from("songs")
      .update({ style: style.trim().slice(0, STYLE_MAX) || null, genres })
      .eq("id", song.id);
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    toast.success("Style and genres saved.");
    await qc.invalidateQueries({ queryKey: ["song", song.id] });
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <StyleField clipId={clipId} value={style} onChange={setStyle} autoFill={false} />
      <div>
        <ChipInput
          label="Genres"
          optional
          value={genres}
          onChange={setGenres}
          presets={GENRE_PRESETS}
          max={LIMITS.songGenres}
          maxLength={LIMITS.tagLength}
        />
        {suggested.length > 0 && !same ? (
          <button
            type="button"
            onClick={() => setGenres(suggested)}
            className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 text-sm text-accent-text hover:underline"
          >
            Use genres from the style: {suggested.join(", ")}
          </button>
        ) : null}
      </div>
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save style and genres
        </Button>
      </div>
    </form>
  );
}
