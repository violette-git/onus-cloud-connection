import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { friendlyError } from "../lib/errors";
import { COLLAB_LIMITS } from "../lib/features/collabLogic";
import { createRoom, getRoom, roomInputError, roomKeys } from "../lib/features/collabRooms";
import { PageHeader } from "../components/Cards";
import { FormError, RequiredNote, TextArea, TextField, Toggle, focusFirstInvalid } from "../components/Field";
import { SongPicker } from "../components/SongPicker";
import { Button } from "../components/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** /rooms/new, also /rooms/new?post=<collab post> and /rooms/new?fork=<room>. */
export default function RoomNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const postId = UUID.test(params.get("post") ?? "") ? params.get("post") : null;
  const forkId = UUID.test(params.get("fork") ?? "") ? params.get("fork") : null;
  const parent = useQuery({ queryKey: roomKeys.detail(forkId ?? ""), enabled: Boolean(forkId), queryFn: () => getRoom(forkId!) });
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [songId, setSongId] = useState("");
  const [allowForks, setAllowForks] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const forkOk = !forkId || parent.data?.allow_forks;

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = { title, brief, songId: songId || null, collabPostId: postId, allowForks, forkedFrom: forkId };
    const problem = roomInputError(input);
    setError(problem);
    if (problem) {
      focusFirstInvalid(e.currentTarget);
      return;
    }
    setBusy(true);
    try {
      const { id } = await createRoom(user!.id, input);
      await qc.invalidateQueries({ queryKey: roomKeys.all });
      navigate(`/rooms/${id}`);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          eyebrow={forkId ? "Remix a room" : "New room"}
          title={forkId ? "Start your own version" : "Open a room"}
          description={
            forkId
              ? `A fork is your own room that starts from ${parent.data ? `"${parent.data.title}"` : "another room"}. The first room stays as it is.`
              : "Say what your song needs. People add takes as links or files, and you accept the ones you use. Accepted takes get credit on your song."
          }
        />
        <form onSubmit={submit} noValidate className="card mt-10 space-y-7 p-6 sm:p-8">
          <RequiredNote />
          {!forkOk && parent.data && <FormError message="This room's owner has not allowed forks." />}
          <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={COLLAB_LIMITS.roomTitle.max} showCount placeholder="Bayou soul ballad, needs a real vocal" />
          <TextArea
            label="Brief"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            maxLength={COLLAB_LIMITS.roomBrief.max}
            showCount
            rows={6}
            placeholder="What the song is, what you need (a vocal on the chorus, a bass line), the key and tempo if you know them."
          />
          <SongPicker value={songId} onChange={setSongId} label="The song this room is for" />
          <Toggle checked={allowForks} onChange={setAllowForks} label="Let people remix this (forks)" description="Others can start their own room from this one. Your room and its takes stay yours." />
          <FormError message={error} />
          <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-6 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy} disabled={!forkOk}>
              Open room
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
