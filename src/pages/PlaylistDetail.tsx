import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ListMusic, ListOrdered, Pencil, Play, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { PLAYLIST_SELECT, PLAYLIST_SONG_SELECT } from "../lib/selects";
import type { Playlist, PlaylistSong, Song } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { releaseText } from "../lib/features/new/tools";
import { displayName } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { useLikedSet, useSongStats } from "../hooks/useSocial";
import { CoverPlate, SongCoverPlate } from "../components/CoverPlate";
import { Avatar } from "../components/Avatar";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { FormError, TextArea, TextField } from "../components/Field";
import { addSongToPlaylist } from "../components/Playlists";
import { ReportButton } from "../components/ReportButton";
import { PlaylistPeople } from "../components/together/PlaylistPeople";
import { ShareButton } from "../components/ShareButton";
import { SongRow } from "../components/Songs";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { SongListContext, useSongPlayer } from "../app/context";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function EditPlaylist({ playlist, songs, onDone }: { playlist: Playlist; songs: Song[]; onDone: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(playlist.title);
  const [description, setDescription] = useState(playlist.description ?? "");
  const [released, setReleased] = useState(playlist.released_on ?? "");
  const [cover, setCover] = useState(playlist.cover_song_id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const album = playlist.kind === "album";
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Give it a name.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.from("playlists").update({ title: title.trim(), description: description.trim() || null, ...(album ? { released_on: released || null, cover_song_id: cover || null } : {}) }).eq("id", playlist.id);
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["playlist", playlist.id] });
    await qc.invalidateQueries({ queryKey: ["profile-playlists"] });
    await qc.invalidateQueries({ queryKey: ["profile-albums"] });
    onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label={album ? "Album name" : "Playlist name"} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.playlistTitle.max} showCount />
      <TextArea label={album ? "Liner notes" : "Description"} optional rows={album ? 5 : 3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={LIMITS.playlistDescription} showCount />
      {album && (
        <>
          <TextField label="Release day" optional type="date" value={released} onChange={(e) => setReleased(e.target.value)} className="[color-scheme:dark]" />
          <label className="block text-sm font-semibold">
            Cover
            <select value={cover} onChange={(e) => setCover(e.target.value)} className="mt-1 h-12 w-full rounded border-[1.5px] border-line bg-ink-900 px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
              <option value="">The first song's cover</option>
              {songs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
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

/** The owner's songs that are not on the album yet. */
function AddOwnSongs({ albumId, has, onAdded }: { albumId: string; has: Set<string>; onAdded: () => Promise<unknown> }) {
  const { user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["my-song-titles", user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select("id, title").eq("owner_id", user!.id).order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; title: string }>;
    },
  });
  const left = (q.data ?? []).filter((s) => !has.has(s.id));
  const add = async (id: string) => {
    setBusy(id);
    const err = await addSongToPlaylist(albumId, id);
    if (err) toast.error(friendlyError(err));
    else await onAdded();
    setBusy(null);
  };
  if (q.isLoading) return <PageLoading />;
  if (q.isError) return <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />;
  if (!left.length) return <p className="text-sm text-fg-muted">Every song of yours is on this album.</p>;
  return (
    <ul className="max-h-[50vh] divide-y divide-ink-600 overflow-y-auto border-y border-ink-600">
      {left.map((s) => (
        <li key={s.id} className="flex items-center gap-3 py-1.5 pr-1">
          <span className="min-w-0 flex-1 break-words text-sm">{s.title}</span>
          <Button variant="secondary" size="sm" className="!min-h-[44px]" loading={busy === s.id} disabled={busy !== null} onClick={() => void add(s.id)} aria-label={`Add ${s.title}`}>
            Add
          </Button>
        </li>
      ))}
    </ul>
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
  const [adding, setAdding] = useState(false);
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
  const isIn = Boolean(user && playlist.people?.some((p) => p.state === "in" && p.user?.id === user.id));
  /** The owner takes any song out, a friend who builds along only their own. */
  const canRemove = (r: PlaylistSong) => isOwner || (isIn && r.added_by === user?.id);
  const shared = Boolean(playlist.people?.some((p) => p.state === "in"));
  const album = playlist.kind === "album";
  const thing = album ? "album" : "playlist";
  const coverSong = album ? (rows.find((r) => r.song_id === playlist.cover_song_id) ?? rows[0])?.song : undefined;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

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
      toast.success(`Removed ${title} from this ${thing}.`, {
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
    toast.success(album ? "Album deleted." : "Playlist deleted.");
    await qc.invalidateQueries({ queryKey: ["profile-albums"] });
    await qc.invalidateQueries({ queryKey: ["profile-playlists"] });
    await qc.invalidateQueries({ queryKey: ["my-playlists"] });
    navigate(playlist.owner ? `/u/${playlist.owner.handle}${album ? "" : "?tab=playlists"}` : "/");
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        {playlist.owner && (
          <Breadcrumbs trail={[{ to: `/u/${playlist.owner.handle}${album ? "" : "?tab=playlists"}`, label: album ? displayName(playlist.owner) : `${displayName(playlist.owner)}'s playlists` }]} current={playlist.title} />
        )}
        <header className="mt-6 flex flex-col gap-5 sm:flex-row sm:items-end">
          {/* The playlist's own plate, from its id: the same one its card on the profile shows. */}
          {coverSong ? <SongCoverPlate song={coverSong} title={playlist.title} tags={false} className="w-44 sm:w-52" /> : <CoverPlate seed={playlist.id} title={playlist.title} className={album ? "w-44 sm:w-52" : "w-24"} />}
          <div className="min-w-0 flex-1">
            <p className="eyebrow mb-1">{album ? "Album" : "Playlist"}</p>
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
              {album && playlist.released_on && <span>{releaseText(playlist.released_on, today)}</span>}
            </div>
          </div>
        </header>
        {playlist.description && <p className="mt-5 max-w-2xl whitespace-pre-line break-words text-fg-soft">{playlist.description}</p>}
        <PlaylistPeople playlist={playlist} viewer={user?.id} />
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
              {album && (
                <Button size="sm" onClick={() => setAdding(true)}>
                  <Plus className="h-4 w-4" aria-hidden /> Add your songs
                </Button>
              )}
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit
              </Button>
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
                <Trash2 className="h-4 w-4" aria-hidden /> Delete {thing}
              </Button>
            </>
          )}
          {!isOwner && <ReportButton targetType="playlist" targetId={playlist.id} className="ml-auto" />}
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
              title={album ? "No songs on it yet" : "This playlist is empty"}
              body={(isOwner || isIn) && !album ? "Open any song on ONUS and choose Add to playlist." : undefined}
              action={isOwner && album ? <Button onClick={() => setAdding(true)}>Add your songs</Button> : isOwner || isIn ? <ButtonLink to="/explore">Explore songs</ButtonLink> : undefined}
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
                      canRemove(r) || (shared && r.adder) ? (
                        <div className="flex items-center gap-1">
                          {shared && r.adder && (
                            <Link to={`/u/${r.adder.handle}`} className="mr-1 inline-flex min-h-8 items-center gap-1.5 text-xs text-fg-muted hover:text-fg" aria-label={`Added by ${displayName(r.adder)}`} data-tip={`Added by ${displayName(r.adder)}`} data-tip-pos="top" data-tip-align="end">
                              <Avatar profile={r.adder} size="xs" />
                              <span className="sm:sr-only">Added by {displayName(r.adder)}</span>
                            </Link>
                          )}
                          {isOwner && (
                            <>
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
                            </>
                          )}
                          {canRemove(r) && (
                          <button type="button" className={iconBtn} disabled={working} onClick={() => void removeSong(r.song_id, r.song.title)} aria-label={`Remove ${r.song.title}`} data-tip={`Remove from ${thing}`} data-tip-pos="top" data-tip-align="end">
                            <X className="h-4 w-4" aria-hidden />
                          </button>
                          )}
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
      <Modal open={editing} onClose={() => setEditing(false)} title={album ? "Edit album" : "Edit playlist"}>
        <EditPlaylist playlist={playlist} songs={rows.map((r) => r.song)} onDone={() => setEditing(false)} />
      </Modal>
      <Modal open={adding} onClose={() => setAdding(false)} title="Add your songs" description="An album holds your own songs. New ones go to the end.">
        <AddOwnSongs albumId={playlist.id} has={new Set(ids)} onAdded={refreshSongs} />
      </Modal>
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setDeleteError(null);
        }}
        onConfirm={() => void deletePlaylist()}
        title={`Delete this ${thing}?`}
        description={`The songs stay on ONUS. Only the ${thing} goes away.`}
        confirmLabel={`Delete ${thing}`}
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
