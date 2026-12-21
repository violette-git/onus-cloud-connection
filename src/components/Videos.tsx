import { useId, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Video as VideoIcon } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { AI_LEVELS } from "../lib/tools";
import type { VideoRow, VideoTool } from "../lib/types";
import { VIDEO_TOOLS, addVideo, fetchSongVideos, parseVideoLink, videoKeys } from "../lib/features/videos";
import { Modal } from "./Dialog";
import { FieldShell, FormError, TextField } from "./Field";
import { SongPicker } from "./SongPicker";
import { useToast } from "./Toast";
import { VideoEmbed } from "./VideoEmbed";
import { Button } from "./ui";

/** One line on where AI video tools fit: their videos play from wherever the artist posted them. */
export const VIDEO_TOOLS_NOTE =
  "Made it with Flow, Runway or Luma? Post it on YouTube, TikTok or Vimeo first, then paste that link here. It plays from there.";

function VideoForm({ onDone, songId }: { onDone: () => void; songId?: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const toolId = useId();
  const levelId = useId();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [song, setSong] = useState(songId ?? "");
  const [madeWith, setMadeWith] = useState<VideoTool | "">("");
  const [aiLevel, setAiLevel] = useState<VideoRow["ai_level"] | "">("");
  const [errors, setErrors] = useState<{ url?: string; title?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseVideoLink(url);
    const next: typeof errors = {};
    if (!parsed.ok) next.url = parsed.error;
    if (!title.trim()) next.title = "Give the video a title.";
    setErrors(next);
    if (Object.keys(next).length || !user) return;
    setBusy(true);
    setServerError(null);
    try {
      await addVideo(user.id, { title, link: url, songId: song || null, madeWith: madeWith || null, aiLevel: aiLevel || null });
    } catch (err) {
      setBusy(false);
      const code = (err as { code?: string })?.code;
      setServerError(code === "23505" ? "You already added this video." : friendlyError(err));
      return;
    }
    setBusy(false);
    toast.success("Video added.");
    await qc.invalidateQueries({ queryKey: ["profile-videos"] });
    await qc.invalidateQueries({ queryKey: videoKeys.all });
    await qc.invalidateQueries({ queryKey: ["my-videos"] });
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField
        label="Video link"
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value);
          if (errors.url) setErrors((x) => ({ ...x, url: undefined }));
        }}
        onBlur={() => {
          if (!url.trim()) return;
          const parsed = parseVideoLink(url);
          setErrors((x) => ({ ...x, url: parsed.ok ? undefined : parsed.error }));
        }}
        placeholder="https://www.youtube.com/watch?v=..."
        error={errors.url}
        hint="A YouTube, TikTok or Vimeo link. It plays with that site's own player."
      />
      <p className="text-sm text-fg-muted">{VIDEO_TOOLS_NOTE}</p>
      <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.videoTitle.max} showCount error={errors.title} />
      <SongPicker value={song} onChange={setSong} label="Which song is this for?" />
      <FieldShell label="Made with" id={toolId} optional hint="The video tool you used, if any.">
        <select id={toolId} className="input h-10 py-0" value={madeWith} onChange={(e) => setMadeWith(e.target.value as VideoTool | "")}>
          <option value="">Not saying</option>
          {VIDEO_TOOLS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </FieldShell>
      <FieldShell label="AI label" id={levelId} optional hint={AI_LEVELS.find((l) => l.id === aiLevel)?.help ?? "How much of the video AI made. Same labels as songs."}>
        <select id={levelId} className="input h-10 py-0" value={aiLevel ?? ""} onChange={(e) => setAiLevel((e.target.value || "") as VideoRow["ai_level"] | "")}>
          <option value="">Not saying</option>
          {AI_LEVELS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </FieldShell>
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Add video
        </Button>
      </div>
    </form>
  );
}

export function AddVideoButton({ songId, label = "Add video" }: { songId?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> {label}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a video">
        <VideoForm onDone={() => setOpen(false)} songId={songId} />
      </Modal>
    </>
  );
}

/** Videos linked to a song, on its page. Hidden when there are none (owners get a button to add one). */
export function SongVideos({ songId, isOwner }: { songId: string; isOwner: boolean }) {
  const q = useQuery({ queryKey: videoKeys.forSong(songId), queryFn: () => fetchSongVideos(songId), retry: false });
  const list = q.data ?? [];
  if (q.isLoading || q.isError) return null;
  if (!list.length && !isOwner) return null;
  return (
    <section aria-labelledby="song-videos-h" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="song-videos-h" className="label flex items-center gap-2">
          <VideoIcon className="h-4 w-4" aria-hidden /> {list.length === 1 ? "Video" : "Videos"}
        </h2>
        {isOwner && <AddVideoButton songId={songId} label="Add a video for this song" />}
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-fg-muted">No video for this song yet. Add one from YouTube, TikTok or Vimeo.</p>
      ) : (
        <ul className="grid gap-6 lg:grid-cols-2">
          {list.map((v) => (
            <li key={v.id} className="min-w-0">
              <VideoEmbed video={v} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
