import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, DoorOpen, ExternalLink, GitFork, Lock, Music2, Play, Trash2, Unlock, Upload } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { displayName, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { measureDuration } from "../lib/features/radio";
import { COLLAB_LIMITS, COLLAB_ROLES, roleLabel } from "../lib/features/collabLogic";
import {
  addLinkTake,
  decideTake,
  deleteRoom,
  getRoom,
  listForks,
  listTakes,
  loadPrivateTakeAudio,
  roomKeys,
  takeAudioUrl,
  takeInputError,
  updateRoom,
  uploadFileTake,
  withdrawTake,
} from "../lib/features/collabRooms";
import type { CollabRoom, CollabTake } from "../lib/types";
import { Avatar } from "../components/Avatar";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PlainSelect, SongCredits } from "../components/CollabFinding";
import { ConfirmDialog } from "../components/Dialog";
import { Segmented } from "../components/Filters";
import { FormError, TextArea, TextField, Toggle } from "../components/Field";
import { SongPicker } from "../components/SongPicker";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { RoomCard } from "./Rooms";
import { Badge, Button, ButtonLink } from "../components/ui";
import { MadeTags } from "../components/MadeTags";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCEPT = "audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,.mp3,.m4a,.wav";

function minutes(ms: number | null): string | null {
  if (!ms) return null;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** How a take sounds: links open on their own site (never embedded); files play here. */
function TakeAudio({ take }: { take: CollabTake }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => void (url && url.startsWith("blob:") && URL.revokeObjectURL(url)), [url]);
  if (take.link_url)
    return (
      <a href={take.link_url} target="_blank" rel="noopener noreferrer nofollow" className="btn-quiet">
        <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Open take
      </a>
    );
  if (take.status === "accepted") return <audio controls preload="none" src={takeAudioUrl(take) ?? undefined} className="w-full" aria-label={`Take by ${displayName(take.author)}`} />;
  if (url) return <audio controls autoPlay src={url} className="w-full" aria-label={`Take by ${displayName(take.author)}`} />;
  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        size="sm"
        variant="secondary"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            setUrl(await loadPrivateTakeAudio(take));
          } catch (e) {
            setErr(friendlyError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Play className="h-3.5 w-3.5" aria-hidden /> Listen
      </Button>
      {err && <span className="text-xs text-danger">{err}</span>}
    </div>
  );
}

function TakeRow({ take, actions }: { take: CollabTake; actions?: ReactNode }) {
  return (
    <li className="rounded-card border border-ink-600 bg-ink-900 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link to={take.author ? `/u/${take.author.handle}` : "#"} className="flex min-w-0 items-center gap-2 hover:opacity-90">
          <Avatar profile={take.author} size="sm" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium">{displayName(take.author)}</span>
            <span className="block text-xs text-fg-subtle">
              {roleLabel(take.role)} · {timeAgo(take.created_at)}
              {take.r2_key && minutes(take.duration_ms) ? ` · ${minutes(take.duration_ms)}` : ""}
            </span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          {take.status === "pending" && <Badge tone="warn">Waiting</Badge>}
          {take.status === "accepted" && <Badge tone="success">Accepted</Badge>}
          {take.status === "archived" && <Badge>Archived</Badge>}
        </div>
      </div>
      {take.note && <p className="mt-3 whitespace-pre-line break-words text-sm text-fg-soft">{take.note}</p>}
      <div className="mt-3">
        <TakeAudio take={take} />
      </div>
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </li>
  );
}

function AddTakeForm({ room, userId, onDone }: { room: CollabRoom; userId: string; onDone: () => void }) {
  const [mode, setMode] = useState<"link" | "file">("link");
  const [role, setRole] = useState("");
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!role) return setError("Pick what your take is, like Vocalist or Producer.");
    setBusy(true);
    try {
      if (mode === "link") {
        const problem = takeInputError({ role, link, note });
        if (problem) throw new Error(problem);
        await addLinkTake(userId, room.id, { role, link, note });
      } else {
        if (!file) throw new Error("Choose an mp3, m4a or wav file.");
        const secs = await measureDuration(file);
        setProgress(0);
        await uploadFileTake({ roomId: room.id, role, note, file, durationMs: secs ? secs * 1000 : null, onProgress: setProgress });
      }
      setLink("");
      setNote("");
      setFile(null);
      onDone();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <h3 className="font-semibold">Add a take</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <PlainSelect label="Your take is" value={role} onChange={setRole} options={COLLAB_ROLES} anyLabel="Pick one" />
        <Segmented
          label="Send it as"
          options={[
            { key: "link", label: "A link" },
            { key: "file", label: "A file" },
          ]}
          value={mode}
          onChange={setMode}
        />
      </div>
      {mode === "link" ? (
        <TextField
          label="Link to your take"
          type="url"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          maxLength={COLLAB_LIMITS.takeLink}
          placeholder="https://..."
          hint="Any https link, like a Suno song, a SoundCloud track or a shared folder. People open it on that site."
        />
      ) : (
        <div>
          <label htmlFor="take-file" className="field-label">
            Audio file
          </label>
          <input id="take-file" type="file" accept={ACCEPT} className="input py-2" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <p className="field-hint">An mp3 or m4a up to 20 MB, or a wav up to 64 MB. From 1 second to 15 minutes. Only the room owner hears it until they accept it.</p>
        </div>
      )}
      <TextArea label="Note" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={COLLAB_LIMITS.takeNote} showCount rows={3} placeholder="What you did, which part it fits." />
      {progress !== null && (
        <p className="text-sm text-fg-muted" role="status">
          Uploading {Math.round(progress * 100)}%
        </p>
      )}
      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          <Upload className="h-4 w-4" aria-hidden /> Add take
        </Button>
      </div>
    </form>
  );
}

function OwnerTools({ room, onChanged }: { room: CollabRoom; onChanged: () => void }) {
  const navigate = useNavigate();
  const [songId, setSongId] = useState(room.song_id ?? "");
  const [confirm, setConfirm] = useState(false);
  const save = useMutation({ mutationFn: (patch: Parameters<typeof updateRoom>[1]) => updateRoom(room.id, patch), onSuccess: onChanged });
  const remove = useMutation({ mutationFn: () => deleteRoom(room.id), onSuccess: () => navigate("/rooms") });
  return (
    <section className="card space-y-4 p-5">
      <p className="label">Your room</p>
      <SongPicker value={songId} onChange={setSongId} label="The song this room is for" />
      {songId !== (room.song_id ?? "") && (
        <Button size="sm" onClick={() => save.mutate({ songId: songId || null })} loading={save.isPending}>
          Save song
        </Button>
      )}
      <p className="text-xs text-fg-subtle">When the room has a song, everyone whose take you accept gets credit on it.</p>
      <Toggle checked={room.allow_forks} onChange={(v) => save.mutate({ allowForks: v })} label="Let people remix this (forks)" />
      {room.status === "open" ? (
        <Button variant="secondary" className="w-full" onClick={() => save.mutate({ status: "closed" })}>
          <Lock className="h-4 w-4" aria-hidden /> Close room
        </Button>
      ) : (
        <Button variant="secondary" className="w-full" onClick={() => save.mutate({ status: "open" })}>
          <Unlock className="h-4 w-4" aria-hidden /> Reopen room
        </Button>
      )}
      <Button variant="ghost" className="w-full text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setConfirm(true)}>
        <Trash2 className="h-4 w-4" aria-hidden /> Delete room
      </Button>
      <FormError message={save.isError ? friendlyError(save.error) : null} />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => remove.mutate()}
        title="Delete this room?"
        description="The room and every take in it are removed for everyone. Credits already on your song stay. This cannot be undone."
        confirmLabel="Delete room"
        danger
        loading={remove.isPending}
        error={remove.isError ? friendlyError(remove.error) : null}
      />
    </section>
  );
}

/** /rooms/:id */
export default function RoomDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const qc = useQueryClient();
  const valid = UUID.test(id);
  const roomQ = useQuery({ queryKey: roomKeys.detail(id), enabled: valid, queryFn: () => getRoom(id) });
  const room = roomQ.data;
  useTitle(room?.title);
  const takesQ = useQuery({ queryKey: roomKeys.takes(id, user?.id), enabled: Boolean(room), queryFn: () => listTakes(id) });
  const forksQ = useQuery({ queryKey: roomKeys.forks(id), enabled: Boolean(room), queryFn: () => listForks(id) });
  const [showArchived, setShowArchived] = useState(false);
  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: roomKeys.detail(id) }),
      qc.invalidateQueries({ queryKey: ["collab-rooms", "takes", id] }),
      qc.invalidateQueries({ queryKey: ["song-credits"] }),
      qc.invalidateQueries({ queryKey: ["collab-rooms", "list"] }),
    ]);
  const decide = useMutation({ mutationFn: (v: { id: string; status: "accepted" | "archived" }) => decideTake(v.id, v.status), onSuccess: refresh });
  const withdraw = useMutation({ mutationFn: (t: CollabTake) => withdrawTake(t), onSuccess: refresh });

  if (!valid) return <Missing />;
  if (roomQ.isLoading) return <PageLoading />;
  if (roomQ.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={roomQ.error} onRetry={() => roomQ.refetch()} />
      </div>
    );
  if (!room) return <Missing />;

  const isOwner = user?.id === room.owner_id;
  const takes = takesQ.data ?? [];
  const accepted = takes.filter((t) => t.status === "accepted");
  const waiting = takes.filter((t) => t.status === "pending");
  const archived = takes.filter((t) => t.status === "archived");
  const mineWaiting = waiting.filter((t) => t.author_id === user?.id);
  const actionError = decide.isError ? friendlyError(decide.error) : withdraw.isError ? friendlyError(withdraw.error) : null;

  return (
    <div className="container-onus py-10 sm:py-14">
      <Breadcrumbs trail={[{ to: "/rooms", label: "Rooms" }]} current={room.title} />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              {room.status === "open" ? <Badge tone="accent">Open</Badge> : <Badge>Closed</Badge>}
              {room.forked_from && (
                <Link to={`/rooms/${room.forked_from}`} className="inline-flex items-center gap-1 text-sm text-fg-subtle hover:text-fg">
                  <GitFork className="h-3.5 w-3.5" aria-hidden /> Remixed from another room
                </Link>
              )}
            </div>
            <h1 className="normal-case mt-3 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{room.title}</h1>
          </header>

          <section className="card p-5 sm:p-6">
            <p className="label">The brief</p>
            <p className="mt-3 whitespace-pre-line break-words text-fg-soft">{room.brief}</p>
            {room.song && (
              <Link to={`/songs/${room.song.id}`} className="link mt-4 inline-flex items-center gap-1.5 text-sm">
                <Music2 className="h-4 w-4" aria-hidden /> Hear the song: {room.song.title}
              </Link>
            )}
            {room.song && (
              <MadeTags id={room.song.id} song={room.song} className="ml-2 align-middle" />
            )}
          </section>

          <FormError message={actionError} />

          <section aria-labelledby="accepted-h">
            <h2 id="accepted-h" className="text-lg font-[750]">
              Accepted takes {accepted.length > 0 && <span className="text-sm font-normal text-fg-subtle">{accepted.length}</span>}
            </h2>
            {takesQ.isLoading ? (
              <div className="skeleton mt-4 h-24 w-full" />
            ) : accepted.length === 0 ? (
              <p className="mt-3 text-sm text-fg-muted">No accepted takes yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {accepted.map((t) => (
                  <TakeRow
                    key={t.id}
                    take={t}
                    actions={
                      isOwner ? (
                        <Button size="sm" variant="ghost" onClick={() => decide.mutate({ id: t.id, status: "archived" })}>
                          Archive
                        </Button>
                      ) : undefined
                    }
                  />
                ))}
              </ul>
            )}
          </section>

          {isOwner && (
            <section aria-labelledby="waiting-h">
              <h2 id="waiting-h" className="text-lg font-[750]">
                Waiting for you {waiting.length > 0 && <span className="text-sm font-normal text-fg-subtle">{waiting.length}</span>}
              </h2>
              <p className="mt-1 text-sm text-fg-muted">Only you and each take's author can see these. Accept the ones you use and archive the rest. Archiving is final.</p>
              {waiting.length === 0 ? (
                <p className="mt-3 text-sm text-fg-muted">Nothing waiting.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {waiting.map((t) => (
                    <TakeRow
                      key={t.id}
                      take={t}
                      actions={
                        <>
                          <Button size="sm" onClick={() => decide.mutate({ id: t.id, status: "accepted" })} loading={decide.isPending && decide.variables?.id === t.id}>
                            <Check className="h-3.5 w-3.5" aria-hidden /> Accept
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => decide.mutate({ id: t.id, status: "archived" })}>
                            Archive
                          </Button>
                        </>
                      }
                    />
                  ))}
                </ul>
              )}
              {archived.length > 0 && (
                <div className="mt-4">
                  <button type="button" className="link text-sm" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}>
                    {showArchived ? "Hide" : "Show"} archived takes ({archived.length})
                  </button>
                  {showArchived && (
                    <ul className="mt-3 space-y-3">
                      {archived.map((t) => (
                        <TakeRow key={t.id} take={t} />
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          )}

          {!isOwner && mineWaiting.length > 0 && (
            <section aria-labelledby="mine-h">
              <h2 id="mine-h" className="text-lg font-[750]">
                Your takes waiting
              </h2>
              <p className="mt-1 text-sm text-fg-muted">The room owner sees these. You can remove one until they decide.</p>
              <ul className="mt-4 space-y-3">
                {mineWaiting.map((t) => (
                  <TakeRow
                    key={t.id}
                    take={t}
                    actions={
                      <Button size="sm" variant="ghost" onClick={() => withdraw.mutate(t)} loading={withdraw.isPending && withdraw.variables?.id === t.id}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                      </Button>
                    }
                  />
                ))}
              </ul>
            </section>
          )}

          {room.status === "open" && (
            <section className="card p-5 sm:p-6">
              {user ? (
                <AddTakeForm room={room} userId={user.id} onDone={() => void refresh()} />
              ) : (
                <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-fg-muted">Sign in to add your take to this room.</p>
                  <ButtonLink to={`/auth?next=${encodeURIComponent(location.pathname)}`} size="sm">
                    Sign in
                  </ButtonLink>
                </div>
              )}
            </section>
          )}

          {(forksQ.data?.length ?? 0) > 0 && (
            <section aria-labelledby="forks-h">
              <h2 id="forks-h" className="text-lg font-[750]">
                Remixes of this room
              </h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {forksQ.data!.map((r) => (
                  <RoomCard key={r.id} room={r} />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="card p-5">
            <p className="label">Room owner</p>
            <Link to={room.owner ? `/u/${room.owner.handle}` : "#"} className="mt-3 flex items-center gap-3 rounded-md hover:opacity-90">
              <Avatar profile={room.owner} size="md" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{displayName(room.owner)}</span>
                {room.owner && <span className="block truncate text-xs text-fg-subtle">@{room.owner.handle}</span>}
              </span>
            </Link>
            {room.allow_forks && user && !isOwner && (
              <ButtonLink to={`/rooms/new?fork=${room.id}`} variant="secondary" className="mt-4 w-full">
                <GitFork className="h-4 w-4" aria-hidden /> Fork this room
              </ButtonLink>
            )}
          </section>
          {room.song_id && <SongCredits songId={room.song_id} viewerId={user?.id} />}
          {isOwner && <OwnerTools room={room} onChanged={() => void refresh()} />}
        </aside>
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <Breadcrumbs trail={[{ to: "/rooms", label: "Rooms" }]} />
      <EmptyState
        className="mt-6"
        icon={<DoorOpen className="h-5 w-5" aria-hidden />}
        title="Room not found"
        body="It may have been deleted, or the link is wrong."
        action={<ButtonLink to="/rooms">Browse rooms</ButtonLink>}
      />
    </div>
  );
}
