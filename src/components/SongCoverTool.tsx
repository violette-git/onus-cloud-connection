/** The artist's own cover on their song page: choose a picture, or take the one there is off. */
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { friendlyError } from "../lib/errors";
import { changeSongCover, clearSongCover } from "../lib/features/songCover";
import type { Song } from "../lib/types";
import { SongCoverPlate } from "./CoverPlate";
import { useToast } from "./Toast";
import { Button } from "./ui";

export function SongCoverTool({ song }: { song: Song }) {
  const input = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<"change" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: "change" | "remove", job: () => Promise<void>, done: string) => {
    setBusy(what);
    setError(null);
    try {
      await job();
      toast.success(done);
      void qc.invalidateQueries(); // the cover sits next to the song in many lists
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label="Cover" className="mb-6 flex items-center gap-4 border-b border-ink-600 pb-6 max-[400px]:flex-col max-[400px]:items-start">
      <SongCoverPlate song={song} title={song.title} tags={false} className="w-20 shrink-0" />
      <div className="min-w-0 flex-1">
        <input
          ref={input}
          type="file"
          accept="image/*"
          className="hidden"
          tabIndex={-1}
          aria-hidden
          data-testid="pick-cover"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void run("change", () => changeSongCover(song.id, file), "The new cover is up.");
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" className="h-11" loading={busy === "change"} disabled={busy !== null} onClick={() => input.current?.click()}>
            <ImagePlus className="h-4 w-4" aria-hidden /> {song.cover_url ? "Change cover" : "Add a cover"}
          </Button>
          {song.cover_url ? (
            <Button variant="secondary" size="sm" className="h-11" loading={busy === "remove"} disabled={busy !== null} onClick={() => void run("remove", () => clearSongCover(song.id), "The cover is off.")}>
              <Trash2 className="h-4 w-4" aria-hidden /> Take cover off
            </Button>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {error}
          </p>
        ) : (
          <p className="mt-2 text-sm text-fg-muted">Everyone can see it. ONUS uses the middle square of the picture.</p>
        )}
      </div>
    </section>
  );
}
