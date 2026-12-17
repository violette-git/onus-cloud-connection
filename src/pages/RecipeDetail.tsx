import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, GitFork, Music2, Pencil, Plus, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { SONG_SELECT } from "../lib/selects";
import type { Recipe, Song } from "../lib/types";
import { displayName, formatDate } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import {
  addSongToRecipe,
  deleteRecipe,
  forkRecipe,
  getForkDiff,
  getRecipe,
  getRecipeStats,
  listForkDiffs,
  listRecipeSongs,
  listRecipes,
  recipeKeys,
  removeSongFromRecipe,
  updateRecipe,
} from "../lib/features/recipes";
import { plural } from "../lib/features/familyRecipeRelayWords";
import { Avatar } from "../components/Avatar";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { FormError, TextField, focusFirstInvalid } from "../components/Field";
import { CopyButton, ForkDiffView, RecipeForm, recipeToForm } from "../components/Recipes";
import { ShareButton } from "../components/ShareButton";
import { SongPicker } from "../components/SongPicker";
import { SongRow } from "../components/Songs";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Tag } from "../components/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Section({ id, title, actions, children }: { id: string; title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card p-5 sm:p-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold uppercase tracking-wide text-fg-subtle">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export default function RecipeDetail() {
  const { id = "" } = useParams();
  const valid = UUID.test(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [params, setParams] = useSearchParams();

  const q = useQuery({ queryKey: recipeKeys.detail(id), enabled: valid, queryFn: () => getRecipe(id) });
  const recipe = q.data;
  useTitle(recipe?.title);
  const isAuthor = Boolean(user && recipe && recipe.author_id === user.id);
  const editing = isAuthor && params.get("edit") === "1";

  const stats = useQuery({ queryKey: recipeKeys.stats([id]), enabled: valid && Boolean(recipe), queryFn: () => getRecipeStats([id]) });
  const parentId = recipe?.parent_recipe_id ?? null;
  const parent = useQuery({ queryKey: recipeKeys.detail(parentId ?? "none"), enabled: Boolean(parentId), queryFn: () => getRecipe(parentId!) });
  const myDiff = useQuery({ queryKey: recipeKeys.forkDiff(id), enabled: Boolean(parentId), queryFn: () => getForkDiff(id) });
  const songs = useQuery({ queryKey: recipeKeys.songs(id), enabled: valid && Boolean(recipe), queryFn: () => listRecipeSongs(id) });
  const forks = useQuery({
    queryKey: recipeKeys.forkDiffs(id),
    enabled: valid && Boolean(recipe),
    queryFn: async () => {
      const [diffs, list] = await Promise.all([listForkDiffs(id), listRecipes({ parentId: id, limit: 50 })]);
      return { diffs, recipes: new Map(list.map((r) => [r.id, r])) };
    },
  });
  const sourceSong = useQuery({
    queryKey: ["song", recipe?.source_song_id ?? "none"],
    enabled: Boolean(recipe?.source_song_id),
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("id", recipe!.source_song_id!).maybeSingle();
      if (error) throw error;
      return data as Song | null;
    },
  });

  const [forkOpen, setForkOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const setEditing = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set("edit", "1");
    else next.delete("edit");
    setParams(next, { replace: true });
  };

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/recipes", label: "Prompt recipes" }]} />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!recipe) return <Missing />;

  const s = stats.data?.get(recipe.id);
  const tags = recipe.structure_tags ?? [];
  const refreshAll = () => qc.invalidateQueries({ queryKey: recipeKeys.all });

  const remove = async () => {
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await deleteRecipe(recipe.id);
      toast.success("Recipe removed.");
      await refreshAll();
      navigate("/recipes");
    } catch (err) {
      setDeleteError(friendlyError(err));
    } finally {
      setDeleteBusy(false);
    }
  };

  if (editing) {
    return (
      <div className="container-onus py-12 sm:py-16">
        <Breadcrumbs
          trail={[
            { to: "/make", label: "Make" }, { to: "/recipes", label: "Prompt recipes" },
            { to: `/recipes/${recipe.id}`, label: recipe.title },
          ]}
          current="Edit"
        />
        <div className="mx-auto mt-6 max-w-2xl">
          <h1 className="text-3xl font-semibold">Edit your recipe</h1>
          <div className="card mt-8 p-6 sm:p-8">
            <RecipeForm
              initial={recipeToForm(recipe)}
              draftName={`recipe-edit:${recipe.id}`}
              submitLabel="Save changes"
              intro={
                recipe.parent_recipe_id
                  ? "This is your copy. Change the prompt, tags or notes to make it your own. The original's page shows what you changed."
                  : undefined
              }
              onCancel={() => setEditing(false)}
              onSubmit={async (v, clearDraft) => {
                try {
                  await updateRecipe(recipe.id, {
                    title: v.title,
                    stylePrompt: v.stylePrompt,
                    structureTags: v.structureTags,
                    notes: v.notes,
                    sourceSongId: v.sourceSongId || null,
                    shareLyrics: v.shareLyrics,
                    lyrics: v.shareLyrics ? v.lyrics : null,
                  });
                  clearDraft();
                  await refreshAll();
                  toast.success("Recipe saved.");
                  setEditing(false);
                  return null;
                } catch (err) {
                  return friendlyError(err);
                }
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  const songList = songs.data ?? [];
  const forkList = forks.data?.diffs ?? [];

  return (
    <div className="container-onus py-10 sm:py-14">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/recipes", label: "Prompt recipes" }]} current={recipe.title} />
      <div className="mx-auto mt-6 max-w-3xl space-y-6">
        <header>
          <p className="eyebrow mb-2">Prompt recipe</p>
          <h1 className="break-words text-3xl font-semibold leading-tight sm:text-4xl">{recipe.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            {recipe.author && (
              <Link to={`/u/${recipe.author.handle}`} className="flex items-center gap-2 rounded-full border border-ink-600 bg-ink-900 py-1 pl-1 pr-3 text-sm hover:border-ink-500">
                <Avatar profile={recipe.author} size="xs" />
                <span className="font-medium text-fg-soft">{displayName(recipe.author)}</span>
              </Link>
            )}
            <span className="text-sm text-fg-subtle">Shared {formatDate(recipe.created_at)}</span>
            {s && (
              <span className="text-sm text-fg-subtle">
                Yield: {plural(s.yield_count, "song")} made · {plural(s.fork_count, "fork")}
              </span>
            )}
          </div>
          {parentId && (
            <p className="mt-3 flex flex-wrap items-center gap-1.5 text-sm text-fg-soft">
              <GitFork className="h-4 w-4 text-fg-subtle" aria-hidden />
              {parent.data ? (
                <>
                  A fork of{" "}
                  <Link to={`/recipes/${parent.data.id}`} className="link">
                    {parent.data.title}
                  </Link>{" "}
                  by {displayName(parent.data.author)}
                </>
              ) : (
                "A fork of another recipe"
              )}
            </p>
          )}
        </header>

        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <Button onClick={() => setForkOpen(true)}>
              <GitFork className="h-4 w-4" aria-hidden /> Fork this recipe
            </Button>
          ) : (
            <ButtonLink to={`/auth?next=${encodeURIComponent(`/recipes/${recipe.id}`)}`}>
              <GitFork className="h-4 w-4" aria-hidden /> Sign in to fork
            </ButtonLink>
          )}
          {user && (
            <Button
              variant="secondary"
              onClick={() => {
                setAdding(true);
                window.setTimeout(() => document.getElementById("recipe-songs")?.scrollIntoView({ block: "start" }), 0);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden /> I made a song from this
            </Button>
          )}
          <ShareButton path={`/recipes/${recipe.id}`} />
          {isAuthor && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" aria-hidden /> Edit
              </Button>
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
                <Trash2 className="h-4 w-4" aria-hidden /> Remove
              </Button>
            </>
          )}
        </div>

        <Section id="style-h" title="Style prompt" actions={<CopyButton text={recipe.style_prompt} what="Style prompt" />}>
          <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-fg">{recipe.style_prompt}</p>
        </Section>

        <Section id="tags-h" title="Structure tags" actions={tags.length > 0 ? <CopyButton text={tags.join("\n")} what="Structure tags" /> : undefined}>
          {tags.length > 0 ? (
            <ol className="flex flex-wrap gap-1.5" aria-label="Section tags in order">
              {tags.map((t, i) => (
                <li key={`${t}-${i}`}>
                  <Tag>{t}</Tag>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-fg-muted">No structure tags were shared.</p>
          )}
        </Section>

        {recipe.notes && (
          <Section id="notes-h" title="Notes">
            <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-fg-soft">{recipe.notes}</p>
          </Section>
        )}

        {recipe.share_lyrics && recipe.lyrics ? (
          <Section id="lyrics-h" title="Lyrics" actions={<CopyButton text={recipe.lyrics} what="Lyrics" />}>
            <p className="whitespace-pre-line break-words text-[15px] leading-relaxed text-fg-soft">{recipe.lyrics}</p>
          </Section>
        ) : (
          <p className="text-sm text-fg-muted">The lyrics stay with the author. This recipe shares the style and structure only.</p>
        )}

        {recipe.source_song_id && sourceSong.data && (
          <section aria-labelledby="source-h">
            <h2 id="source-h" className="mb-3 text-sm font-semibold uppercase tracking-wide text-fg-subtle">
              The song this recipe made
            </h2>
            <SongRow song={sourceSong.data} />
          </section>
        )}

        {parentId && myDiff.data && (
          <Section id="diff-h" title={`What changed from ${parent.data?.title ?? "the original"}`}>
            <ForkDiffView diff={myDiff.data} />
          </Section>
        )}

        <section id="recipe-songs" aria-labelledby="yield-h" className="scroll-mt-24">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="yield-h" className="text-lg font-semibold">
              Songs made from this recipe <span className="text-sm font-normal text-fg-subtle">({songList.length})</span>
            </h2>
            {user && !adding && (
              <button type="button" className="btn-quiet" onClick={() => setAdding(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> I made a song from this
              </button>
            )}
          </div>
          {adding && user && (
            <AddSongForm recipe={recipe} onDone={() => setAdding(false)} />
          )}
          {songs.isLoading ? (
            <div className="skeleton h-16 w-full" aria-busy="true" />
          ) : songs.isError ? (
            <ErrorState compact error={songs.error} onRetry={() => songs.refetch()} />
          ) : songList.length === 0 ? (
            <EmptyState
              icon={<Music2 className="h-5 w-5" aria-hidden />}
              title="No songs yet"
              body="Made a song with this recipe? Add it here. Your song then credits the recipe's author."
            />
          ) : (
            <ul className="space-y-3">
              {songList.map((rs) =>
                rs.song ? (
                  <li key={rs.song_id}>
                    <SongRow
                      song={rs.song}
                      actions={
                        user && rs.added_by === user.id ? <RemoveSongButton recipeId={recipe.id} songId={rs.song_id} title={rs.song.title} /> : undefined
                      }
                    />
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </section>

        <section aria-labelledby="forks-h">
          <h2 id="forks-h" className="mb-1 text-lg font-semibold">
            Forks <span className="text-sm font-normal text-fg-subtle">({forkList.length})</span>
          </h2>
          <p className="mb-3 text-sm text-fg-muted">A fork is someone's own copy of this recipe. Each one says what it changed.</p>
          {forks.isLoading ? (
            <div className="skeleton h-16 w-full" aria-busy="true" />
          ) : forks.isError ? (
            <ErrorState compact error={forks.error} onRetry={() => forks.refetch()} />
          ) : forkList.length === 0 ? (
            <p className="rounded-card border border-dashed border-ink-500 px-4 py-6 text-center text-sm text-fg-muted">
              No forks yet. Fork it to try your own version. Yours will credit {displayName(recipe.author)}.
            </p>
          ) : (
            <ul className="space-y-3">
              {forkList.map((d) => {
                const fr = forks.data?.recipes.get(d.fork_id);
                return (
                  <li key={d.fork_id} className="card p-4 sm:p-5">
                    <h3 className="font-semibold">
                      <Link to={`/recipes/${d.fork_id}`} className="underline decoration-fg-subtle/40 underline-offset-4 hover:decoration-fg">
                        {d.fork_title}
                      </Link>
                    </h3>
                    <p className="mb-3 mt-0.5 text-xs text-fg-muted">
                      by {fr ? displayName(fr.author) : "a member"} · forked {formatDate(d.forked_at)}
                    </p>
                    <ForkDiffView diff={d} />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <ForkDialog key={recipe.id} recipe={recipe} open={forkOpen} onClose={() => setForkOpen(false)} />
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setDeleteError(null);
        }}
        onConfirm={() => void remove()}
        title="Remove this recipe?"
        description="The recipe is removed from ONUS. Forks of it stay, but no longer link back. Songs made from it stay on ONUS. You cannot undo this."
        confirmLabel="Remove recipe"
        danger
        loading={deleteBusy}
        error={deleteError}
      />
    </div>
  );
}

function ForkDialog({ recipe, open, onClose }: { recipe: Recipe; open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(`Fork of ${recipe.title}`.slice(0, 90));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setError("Give your copy a name of at least 3 characters.");
      focusFirstInvalid(e.currentTarget);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const newId = await forkRecipe(recipe.id, title);
      await qc.invalidateQueries({ queryKey: recipeKeys.all });
      toast.success(`Your copy is ready. It credits ${displayName(recipe.author)}. Change what you like, then save.`);
      onClose();
      navigate(`/recipes/${newId}?edit=1`);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Fork this recipe?"
      description="You get your own copy of the style prompt, tags and notes to change. Lyrics are not copied. Your copy says it came from this recipe, and the author is told."
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <TextField label="Name for your copy" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} showCount error={error} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            Not now
          </Button>
          <Button type="submit" loading={busy}>
            <GitFork className="h-4 w-4" aria-hidden /> Make my copy
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function AddSongForm({ recipe, onDone }: { recipe: Recipe; onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [songId, setSongId] = useState("");
  const [pickError, setPickError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!songId) {
      setPickError("Pick the song you made with this recipe.");
      focusFirstInvalid(e.currentTarget);
      return;
    }
    setPickError(null);
    setBusy(true);
    setError(null);
    try {
      await addSongToRecipe(user!.id, recipe.id, songId);
      await qc.invalidateQueries({ queryKey: recipeKeys.all });
      toast.success(`Added. Your song now credits ${displayName(recipe.author)}.`);
      onDone();
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      setError(code === "23505" ? "That song is already listed under this recipe." : friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="card mb-4 space-y-4 p-5">
      <SongPicker value={songId} onChange={setSongId} label="Which of your songs?" required error={pickError} />
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Add my song
        </Button>
      </div>
    </form>
  );
}

function RemoveSongButton({ recipeId, songId, title }: { recipeId: string; songId: string; title: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    try {
      await removeSongFromRecipe(recipeId, songId);
      await qc.invalidateQueries({ queryKey: recipeKeys.all });
      toast.success("Song taken off this recipe.", {
        label: "Undo",
        onClick: () =>
          void addSongToRecipe(user!.id, recipeId, songId)
            .then(() => qc.invalidateQueries({ queryKey: recipeKeys.all }))
            .catch((err) => toast.error(friendlyError(err))),
      });
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="btn-quiet btn-quiet-danger" onClick={() => void remove()} disabled={busy}>
      Take off<span className="sr-only"> {title} from this recipe</span>
    </button>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/recipes", label: "Prompt recipes" }]} />
      <EmptyState
        className="mt-6"
        icon={<BookOpen className="h-5 w-5" aria-hidden />}
        title="Recipe not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/recipes">See all recipes</ButtonLink>}
      />
    </div>
  );
}
