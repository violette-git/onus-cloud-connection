import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ListMusic, ListOrdered, Pencil, Play, Trash2, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { PLAYLIST_SELECT, PLAYLIST_SONG_SELECT } from "../lib/selects";
import type { Playlist, PlaylistSong, Song } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { useLikedSet, useSongStats } from "../hooks/useSocial";
import { CoverPlate } from "../components/CoverPlate";
import { Avatar } from "../components/Avatar";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { FormError, TextArea, TextField } from "../components/Field";
import { ShareButton } from "../components/ShareButton";
import { SongRow } from "../components/Songs";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SongListContext, useSongPlayer } from "../app/context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function EditPlaylist({ playlist, onDone }: { playlist: Playlist; onDone: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(playlist.title);
  const [description, setDescription] = useState(playlist.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give it a name.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.from("playlists").update({ title: title.trim(), description: description.trim() || null }).eq("id", playlist.id);
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["playlist", playlist.id] });
    await qc.invalidateQueries({ queryKey: ["profile-playlists"] });
    onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label="Playlist name" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.playlistTitle.max} showCount />
      <TextArea label="Description" optional rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={LIMITS.playlistDescription} showCount />
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save
        </Button>
      </div>
    </form>
  );
}

const iconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-md border border-ink-600 bg-ink-900 text-fg-muted transition-colors hover:border-ink-500 hover:text-fg disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

export default function PlaylistDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  // The phone app: tap-to-play rows, with a switch to the rows that move and remove songs.
  const app = useSongPlayer();
  const [sorting, setSorting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const valid = UUID.test(id);

  const q = useQuery({
    queryKey: ["playlist", id],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.from("playlists").select(PLAYLIST_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Playlist | null;
    },
  });
  const playlist = q.data;
  useTitle(playlist?.title);

  const songsQ = useQuery({
    queryKey: ["playlist-songs", id],
    enabled: valid && Boolean(playlist),
    queryFn: async () => {
      const { data, error } = await supabase.from("playlist_songs").select(PLAYLIST_SONG_SELECT).eq("playlist_id", id).order("position", { ascending: true }).limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as PlaylistSong[];
    },
  });
  const rows = (songsQ.data ?? []).filter((r): r is PlaylistSong & { song: Song } => Boolean(r.song));
  const ids = rows.map((r) => r.song_id);
  const stats = useSongStats(ids);
  const liked = useLikedSet("song", ids);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!playlist) return <Missing />;
  const isOwner = user?.id === playlist.owner_id;

  const refreshSongs = () => qc.invalidateQueries({ queryKey: ["playlist-songs", id] });

  /** Swap two neighbours. Goes through a free slot so a unique position rule never trips. */
  const move = async (index: number, dir: -1 | 1) => {
    const a = rows[index];
    const b = rows[index + dir];
    if (!a || !b) return;
    setWorking(true);
    const free = Math.max(...rows.map((r) => r.position)) + 1;
    const steps = [
      () => supabase.from("playlist_songs").update({ position: free }).eq("playlist_id", id).eq("song_id", a.song_id),
      () => supabase.from("playlist_songs").update({ position: a.position }).eq("playlist_id", id).eq("song_id", b.song_id),
      () => supabase.from("playlist_songs").update({ position: b.position }).eq("playlist_id", id).eq("song_id", a.song_id),
    ];
    for (const step of steps) {
      const { error } = await step();
      if (error) {
        toast.error(`Could not move the song. ${friendlyError(error)}`);
        break;
      }
    }
    await refreshSongs();
    setWorking(false);
  };

  const removeSong = async (songId: string, title: string) => {
    setWorking(true);
    const position = rows.find((r) => r.song_id === songId)?.position;
    const { error } = await supabase.from("playlist_songs").delete().eq("playlist_id", id).eq("song_id", songId);
    if (error) toast.error(`Could not remove the song. ${friendlyError(error)}`);
    else
      // Removing has no confirm step, so it can be undone from the message (COGA: make it easy to undo).
      toast.success(`Removed ${title} from this playlist.`, {
        label: "Undo",
        onClick: () => {
          void (async () => {
            const res = await supabase.from("playlist_songs").insert({ playlist_id: id, song_id: songId, position: position ?? 1 });
            if (res.error) toast.error(`Could not put the song back. ${friendlyError(res.error)}`);
            await refreshSongs();
          })();
        },
      });
    await refreshSongs();
    setWorking(false);
  };

  const deletePlaylist = async () => {
    setBusy(true);
    setDeleteError(null);
    const { error } = await supabase.from("playlists").delete().eq("id", playlist.id);
    setBusy(false);
    if (error) {
      setDeleteError(friendlyError(error));
      return;
    }
    toast.success("Playlist deleted.");
    await qc.invalidateQueries({ queryKey: ["profile-playlists"] });
    await qc.invalidateQueries({ queryKey: ["my-playlists"] });
    navigate(playlist.owner ? `/u/${playlist.owner.handle}?tab=playlists` : "/");
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        {playlist.owner && (
          <Breadcrumbs trail={[{ to: `/u/${playlist.owner.handle}?tab=playlists`, label: `${displayName(playlist.owner)}'s playlists` }]} current={playlist.title} />
        )}
        <header className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end">
          {/* The playlist's own plate, from its id: the same one its card on the profile shows. */}
          <CoverPlate seed={playlist.id} title={playlist.title} className="w-24" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow mb-1">Playlist</p>
            <h1 className="normal-case break-words text-3xl font-extrabold leading-tight sm:text-4xl">{playlist.title}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-subtle">
              {playlist.owner && (
                <Link to={`/u/${playlist.owner.handle}`} className="flex items-center gap-1.5 hover:text-fg-soft">
                  <Avatar profile={playlist.owner} size="xs" /> {displayName(playlist.owner)}
                </Link>
              )}
              <span>
                {rows.length} {rows.length === 1 ? "song" : "songs"}
              </span>
            </div>
          </div>
        </header>
        {playlist.description && <p className="mt-5 max-w-2xl whitespace-pre-line break-words text-fg-soft">{playlist.description}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          {app && rows.length > 0 && (
            <Button size="sm" onClick={() => void app.playSongs(rows.map((r) => r.song), null, playlist.title)}>
              <Play className="h-4 w-4 fill-current" aria-hidden /> Play
            </Button>
          )}
          {app && isOwner && rows.length > 0 && (
            <Button variant="secondary" size="sm" onClick={() => setSorting((v) => !v)} aria-pressed={sorting}>
              <ListOrdered className="h-4 w-4" aria-hidden /> {sorting ? "Done" : "Move or remove"}
            </Button>
          )}
          <ShareButton path={`/playlists/${playlist.id}`} />
          {isOwner && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit
              </Button>
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
                <Trash2 className="h-4 w-4" aria-hidden /> Delete playlist
              </Button>
            </>
          )}
        </div>

        <div className="mt-8">
          {songsQ.isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading songs">
              {[0, 1, 2].map((i) => (
                <div key={i} className="skeleton h-[68px] w-full" />
              ))}
            </div>
          ) : songsQ.isError ? (
            <ErrorState error={songsQ.error} onRetry={() => songsQ.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<ListMusic className="h-5 w-5" aria-hidden />}
              title="This playlist is empty"
              body={isOwner ? "Open any song on ONUS and choose Add to playlist." : undefined}
              action={isOwner ? <ButtonLink to="/explore">Explore songs</ButtonLink> : undefined}
            />
          ) : app && !sorting ? (
            <app.Rows songs={rows.map((r) => r.song)} from={playlist.title} />
          ) : (
            <SongListContext.Provider value={{ songs: rows.map((r) => r.song), from: playlist.title }}>
            <ol className="space-y-3">
              {rows.map((r, i) => (
                <li key={r.song_id}>
                  <SongRow
                    song={r.song}
                    stats={stats.data?.get(r.song_id)}
                    liked={liked.data?.has(r.song_id)}
                    rank={i + 1}
                    actions={
                      isOwner ? (
                        <div className="flex items-center gap-1">
                          <button type="button" className={iconBtn} disabled={working || i === 0} onClick={() => void move(i, -1)} aria-label={`Move ${r.song.title} up`} data-tip="Move up" data-tip-pos="top">
                            <ArrowUp className="h-4 w-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            className={iconBtn}
                            disabled={working || i === rows.length - 1}
                            onClick={() => void move(i, 1)}
                            aria-label={`Move ${r.song.title} down`}
                            data-tip="Move down"
                            data-tip-pos="top"
                          >
                            <ArrowDown className="h-4 w-4" aria-hidden />
                          </button>
                          <button type="button" className={iconBtn} disabled={working} onClick={() => void removeSong(r.song_id, r.song.title)} aria-label={`Remove ${r.song.title}`} data-tip="Remove from playlist" data-tip-pos="top" data-tip-align="end">
                            <X className="h-4 w-4" aria-hidden />
                          </button>
                        </div>
                      ) : undefined
                    }
                  />
                </li>
              ))}
            </ol>
            </SongListContext.Provider>
          )}
        </div>
      </div>
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit playlist">
        <EditPlaylist playlist={playlist} onDone={() => setEditing(false)} />
      </Modal>
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setDeleteError(null);
        }}
        onConfirm={() => void deletePlaylist()}
        title="Delete this playlist?"
        description="The songs stay on ONUS. Only the playlist goes away."
        confirmLabel="Delete playlist"
        danger
        loading={busy}
        error={deleteError}
      />
    </div>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <EmptyState
        icon={<ListMusic className="h-5 w-5" aria-hidden />}
        title="Playlist not found"
        body="It may have been deleted, or the link is wrong."
        action={<ButtonLink to="/explore">Explore songs</ButtonLink>}
      />
    </div>
  );
}
