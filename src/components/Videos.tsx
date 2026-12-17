import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { parseYouTubeId } from "../lib/youtube";
import { Modal } from "./Dialog";
import { FormError, TextField } from "./Field";
import { useToast } from "./Toast";
import { Button } from "./ui";

function VideoForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [errors, setErrors] = useState<{ url?: string; title?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const id = parseYouTubeId(url);
    const next: typeof errors = {};
    if (!id) next.url = "Use a YouTube link: youtube.com/watch?v=..., youtu.be/... or youtube.com/shorts/...";
    if (!title.trim()) next.title = "Give the video a title.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    const { error } = await supabase.from("videos").insert({ owner_id: user!.id, title: title.trim(), youtube_id: id });
    setBusy(false);
    if (error) {
      setServerError(error.code === "23505" ? "You already added this video." : friendlyError(error));
      return;
    }
    toast.success("Video added.");
    await qc.invalidateQueries({ queryKey: ["profile-videos"] });
    onDone();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField
        label="YouTube link"
        type="url"
        inputMode="url"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        placeholder="https://www.youtube.com/watch?v=..."
        error={errors.url}
        hint="Music videos, visualizers, shorts. It plays with YouTube's privacy-enhanced player."
      />
      <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.videoTitle.max} showCount error={errors.title} />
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

export function AddVideoButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" aria-hidden /> Add video
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Add a YouTube video">
        <VideoForm onDone={() => setOpen(false)} />
      </Modal>
    </>
  );
}
