import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ListMusic, Plus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { myPlaylists } from "../lib/features/sharedPlaylists";
import { displayName } from "../lib/format";
import type { MyPlaylist, Playlist } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { useSignInRedirect } from "../hooks/useSocial";
import { Modal } from "./Dialog";
import { FormError, TextArea, TextField } from "./Field";
import { ErrorState } from "./States";
import { useToast } from "./Toast";
import { Button, cx } from "./ui";

/** Your own playlists and the ones you build with a friend, for adding songs and playing. Open invites are in `asked`. */
export function useMyPlaylists(enabled = true) {
  const q = useAllMyPlaylists(enabled);
  return { ...q, data: q.data?.filter((p) => p.state !== "asked"), asked: q.data?.filter((p) => p.state === "asked") ?? [] };
}

/** "with Ada" on someone else's list, "with friends" on yours. */
export const togetherLine = (p: MyPlaylist): string | null => (p.state === "mine" ? (p.people ? "Built with friends" : null) : `${displayName({ handle: p.owner_handle, display_name: p.owner_name, avatar_url: null })}'s, built together`);

function useAllMyPlaylists(enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-playlists", user?.id],
    enabled: Boolean(user) && enabled,
    queryFn: async () => sortPlaylists(await myPlaylists()),
  });
}

/** Newest first when the table has created_at, otherwise by title. */
export function sortPlaylists<P extends Pick<Playlist, "title" | "created_at">>(list: P[]): P[] {
  return [...list].sort((a, b) => (a.created_at && b.created_at ? b.created_at.localeCompare(a.created_at) : a.title.localeCompare(b.title)));
}

/** Append a song to the end of a playlist. */
export async function addSongToPlaylist(playlistId: string, songId: string) {
  const last = await supabase.from("playlist_songs").select("position").eq("playlist_id", playlistId).order("position", { ascending: false }).limit(1);
  if (last.error) return last.error;
  const rows = (last.data ?? []) as Array<{ position: number }>;
  const position = rows.length ? (rows[0]?.position ?? 0) + 1 : 1;
  const { error } = await supabase.from("playlist_songs").insert({ playlist_id: playlistId, song_id: songId, position });
  return error;
}

/** Create a playlist. Returns its id. */
export function PlaylistForm({ onCreated, album = false, submitLabel = album ? "Create album" : "Create playlist" }: { onCreated: (id: string) => void; album?: boolean; submitLabel?: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [errors, setErrors] = useState<{ title?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (t.length < LIMITS.playlistTitle.min) {
      setErrors({ title: "Give it a name." });
      return;
    }
    setErrors({});
    setBusy(true);
    setServerError(null);
    const { data, error } = await supabase
      .from("playlists")
      .insert({ owner_id: user!.id, title: t, description: description.trim() || null, ...(album ? { kind: "album" } : {}) })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      setServerError(friendlyError(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["my-playlists"] });
    await qc.invalidateQueries({ queryKey: ["profile-playlists"] });
    await qc.invalidateQueries({ queryKey: ["profile-albums"] });
    onCreated((data as { id: string }).id);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextField label={album ? "Album name" : "Playlist name"} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.playlistTitle.max} showCount error={errors.title} />
      <TextArea
        label={album ? "Liner notes" : "Description"}
        optional
        rows={3}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={LIMITS.playlistDescription}
        showCount
      />
      <FormError message={serverError} />
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function NewPlaylistButton({ className, album = false }: { className?: string; album?: boolean }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)} className={className}>
        <Plus className="h-4 w-4" aria-hidden /> {album ? "New album" : "New playlist"}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={album ? "New album" : "New playlist"} description={album ? "Your own songs, in the order you want them heard." : "Collect songs from anyone on ONUS, in the order you like."}>
        <PlaylistForm
          album={album}
          onCreated={(id) => {
            setOpen(false);
            navigate(`/playlists/${id}`);
          }}
        />
      </Modal>
    </>
  );
}

/** Any signed-in person can add any song to their own playlists. */
export function AddToPlaylistButton({ songId, songTitle }: { songId: string; songTitle: string }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const lists = useMyPlaylists(open);

  const add = async (playlist: MyPlaylist) => {
    setBusyId(playlist.id);
    setError(null);
    const err = await addSongToPlaylist(playlist.id, songId);
    setBusyId(null);
    if (err && err.code === "23505") {
      setAdded((s) => new Set(s).add(playlist.id));
      setError(`Already in ${playlist.title}.`);
      return;
    }
    if (err) {
      setError(friendlyError(err));
      return;
    }
    setAdded((s) => new Set(s).add(playlist.id));
    toast.success(`Added to ${playlist.title}.`);
    await qc.invalidateQueries({ queryKey: ["playlist-songs", playlist.id] });
  };

  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => (user ? setOpen(true) : toSignIn())}>
        <ListMusic className="h-4 w-4" aria-hidden /> Add to playlist
      </Button>
      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setCreating(false);
          setError(null);
        }}
        title="Add to playlist"
        description={`Pick one of your playlists for "${songTitle}".`}
      >
        {creating ? (
          <PlaylistForm
            submitLabel="Create and add"
            onCreated={async (id) => {
              setCreating(false);
              const err = await addSongToPlaylist(id, songId);
              if (err) setError(friendlyError(err));
              else {
                setAdded((s) => new Set(s).add(id));
                toast.success("Playlist created and song added.");
              }
            }}
          />
        ) : lists.isLoading ? (
          <div className="space-y-2" aria-busy="true">
            <div className="skeleton h-11 w-full" />
            <div className="skeleton h-11 w-full" />
          </div>
        ) : lists.isError ? (
          <ErrorState compact error={lists.error} onRetry={() => lists.refetch()} />
        ) : (
          <div className="space-y-3">
            {(lists.data ?? []).length === 0 ? (
              <p className="text-sm text-fg-muted">You do not have any playlists yet.</p>
            ) : (
              <ul className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {(lists.data ?? []).map((p) => {
                  const done = added.has(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => void add(p)}
                        disabled={done || busyId !== null}
                        className={cx(
                          "flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:cursor-default",
                          done ? "border-accent/40 bg-accent-soft text-accent-text" : "border-ink-600 bg-ink-900 text-fg-soft hover:border-ink-500 hover:text-fg",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate">{p.title}</span>
                          {togetherLine(p) && <span className="block truncate text-xs text-fg-muted">{togetherLine(p)}</span>}
                        </span>
                        {done ? <Check className="h-4 w-4 shrink-0" aria-label="Added" /> : busyId === p.id ? <span className="text-xs text-fg-subtle">Adding...</span> : <Plus className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <Button variant="ghost" size="sm" onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden /> New playlist
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
