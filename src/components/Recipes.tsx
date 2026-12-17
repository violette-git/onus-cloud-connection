import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Copy, GitFork, Minus, Plus, Sprout } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import type { Recipe, RecipeForkDiff, RecipeStats, Song } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { listRecipesForSong, recipeKeys } from "../lib/features/recipes";
import { plural } from "../lib/features/familyRecipeRelayWords";
import { useDraft } from "../hooks/useDraft";
import { Avatar } from "./Avatar";
import { ChipInput } from "./ChipInput";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, Toggle, focusFirstInvalid } from "./Field";
import { SongPicker } from "./SongPicker";
import { useToast } from "./Toast";
import { Button, ButtonLink, Tag, cx } from "./ui";

export const RECIPE_LIMITS = { title: 90, style: 1000, tags: 40, tagLength: 40, notes: 2000, lyrics: 10000 } as const;

/** Common Suno section tags, in square brackets as Suno reads them. */
export const STRUCTURE_PRESETS = ["[Intro]", "[Verse]", "[Pre-Chorus]", "[Chorus]", "[Bridge]", "[Breakdown]", "[Instrumental]", "[Outro]", "[End]"] as const;

/** Copy text and say so. */
export function useCopy() {
  const toast = useToast();
  return async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied. Paste it into Suno.`);
    } catch {
      toast.error("Your browser did not allow copying. Select the text and copy it by hand.");
    }
  };
}

export function CopyButton({ text, what }: { text: string; what: string }) {
  const copy = useCopy();
  return (
    <button type="button" className="btn-quiet" onClick={() => void copy(text, what)}>
      <Copy className="h-3.5 w-3.5" aria-hidden /> Copy<span className="sr-only"> {what.toLowerCase()}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Card                                                                 */
/* ------------------------------------------------------------------ */

export function RecipeCard({ recipe, stats }: { recipe: Recipe; stats?: RecipeStats }) {
  const tags = recipe.structure_tags ?? [];
  return (
    <article className="card card-hover flex h-full flex-col p-5">
      <h3 className="text-base font-semibold leading-snug">
        <Link to={`/recipes/${recipe.id}`} className="underline decoration-fg-subtle/40 underline-offset-4 hover:decoration-fg">
          {recipe.title}
        </Link>
      </h3>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">
        <Avatar profile={recipe.author} size="xs" />
        <span className="truncate">
          {displayName(recipe.author)} · {timeAgo(recipe.created_at)}
        </span>
      </p>
      {recipe.parent_recipe_id && (
        <p className="mt-2 inline-flex items-center gap-1 text-xs text-fg-subtle">
          <GitFork className="h-3.5 w-3.5" aria-hidden /> A fork of another recipe
        </p>
      )}
      <p className="mt-3 line-clamp-3 break-words text-sm text-fg-soft">{recipe.style_prompt}</p>
      {tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {tags.slice(0, 5).map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
          {tags.length > 5 && <span className="text-xs text-fg-subtle">and {tags.length - 5} more</span>}
        </div>
      )}
      <p className="mt-auto pt-4 text-xs text-fg-muted">
        {stats ? `${plural(stats.yield_count, "song")} made · ${plural(stats.fork_count, "fork")}` : "\u00a0"}
      </p>
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Form                                                                 */
/* ------------------------------------------------------------------ */

export interface RecipeFormValue {
  title: string;
  stylePrompt: string;
  structureTags: string[];
  notes: string;
  sourceSongId: string;
  shareLyrics: boolean;
  lyrics: string;
}

export const EMPTY_RECIPE: RecipeFormValue = { title: "", stylePrompt: "", structureTags: [], notes: "", sourceSongId: "", shareLyrics: false, lyrics: "" };

export function recipeToForm(r: Recipe): RecipeFormValue {
  return {
    title: r.title,
    stylePrompt: r.style_prompt,
    structureTags: r.structure_tags ?? [],
    notes: r.notes ?? "",
    sourceSongId: r.source_song_id ?? "",
    shareLyrics: r.share_lyrics,
    lyrics: r.lyrics ?? "",
  };
}

/**
 * New recipe or edit. draftName keeps what you type on this device (null when editing).
 * onSubmit returns an error sentence, or null when it worked.
 */
export function RecipeForm({
  initial,
  draftName,
  submitLabel,
  onSubmit,
  onCancel,
  intro,
}: {
  initial: RecipeFormValue;
  draftName: string | null;
  submitLabel: string;
  onSubmit: (v: RecipeFormValue, clearDraft: () => void) => Promise<string | null>;
  onCancel: () => void;
  intro?: string;
}) {
  const [v, setV, draft] = useDraft<RecipeFormValue>(draftName, initial);
  const set = <K extends keyof RecipeFormValue>(k: K, x: RecipeFormValue[K]) => setV((p) => ({ ...p, [k]: x }));
  const [errors, setErrors] = useState<Partial<Record<"title" | "stylePrompt" | "notes" | "lyrics", string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const next: typeof errors = {};
    if (v.title.trim().length < 3) next.title = "Give the recipe a name of at least 3 characters.";
    if (!v.stylePrompt.trim()) next.stylePrompt = "Paste the style prompt you typed into Suno.";
    if (v.stylePrompt.length > RECIPE_LIMITS.style) next.stylePrompt = `Keep the style prompt to ${RECIPE_LIMITS.style} characters.`;
    if (v.notes.length > RECIPE_LIMITS.notes) next.notes = `Keep the notes to ${RECIPE_LIMITS.notes} characters.`;
    if (v.shareLyrics && !v.lyrics.trim()) next.lyrics = "Paste the lyrics, or turn off sharing lyrics.";
    if (v.lyrics.length > RECIPE_LIMITS.lyrics) next.lyrics = `Keep the lyrics to ${RECIPE_LIMITS.lyrics} characters.`;
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(form);
      return;
    }
    setBusy(true);
    setServerError(null);
    const err = await onSubmit(v, () => draft.clear());
    setBusy(false);
    if (err) setServerError(err);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-7">
      <div className="space-y-3">
        {intro && <p className="text-sm text-fg-muted">{intro}</p>}
        <RequiredNote />
        {draftName && <DraftNote draft={draft} />}
      </div>
      <TextField
        label="Recipe name"
        value={v.title}
        onChange={(e) => set("title", e.target.value)}
        maxLength={RECIPE_LIMITS.title}
        showCount
        placeholder="Dusty porch soul"
        error={errors.title}
      />
      <TextArea
        label="Style prompt"
        value={v.stylePrompt}
        onChange={(e) => set("stylePrompt", e.target.value)}
        maxLength={RECIPE_LIMITS.style}
        showCount
        rows={4}
        placeholder="warm tape soul, brushed drums, upright bass, close female vocal, slow, 70s"
        hint="The words you typed in Suno's style box. Others can copy this."
        error={errors.stylePrompt}
      />
      <ChipInput
        label="Structure tags"
        optional
        value={v.structureTags}
        onChange={(x) => set("structureTags", x)}
        presets={STRUCTURE_PRESETS}
        max={RECIPE_LIMITS.tags}
        maxLength={RECIPE_LIMITS.tagLength}
        hint="The section tags you used, in order. Type your own, like [Bridge: whispered], and press Add."
      />
      <TextArea
        label="Notes"
        optional
        value={v.notes}
        onChange={(e) => set("notes", e.target.value)}
        maxLength={RECIPE_LIMITS.notes}
        showCount
        rows={4}
        placeholder="What worked, what to try, which take you kept."
        error={errors.notes}
      />
      <SongPicker value={v.sourceSongId} onChange={(x) => set("sourceSongId", x)} label="The song this recipe made" />
      <div className="rounded-card border border-ink-600 bg-ink-900 p-4">
        <Toggle
          checked={v.shareLyrics}
          onChange={(x) => set("shareLyrics", x)}
          label="Share the lyrics too"
          description="Off means your lyrics stay yours. Recipes share the style and structure only. Forks never copy lyrics."
        />
        {v.shareLyrics && (
          <div className="mt-4">
            <TextArea
              label="Lyrics"
              value={v.lyrics}
              onChange={(e) => set("lyrics", e.target.value)}
              maxLength={RECIPE_LIMITS.lyrics}
              showCount
              rows={8}
              error={errors.lyrics}
            />
          </div>
        )}
      </div>
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 border-t border-ink-600 pt-6 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="lg" loading={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* What a fork changed                                                  */
/* ------------------------------------------------------------------ */

function TagList({ tags, sign }: { tags: string[]; sign: "added" | "removed" }) {
  const Icon = sign === "added" ? Plus : Minus;
  return (
    <ul className="mt-1 flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <li
          key={t}
          className={cx(
            "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium",
            sign === "added" ? "border-success/40 bg-success/10 text-success" : "border-danger/40 bg-danger/10 text-danger",
          )}
        >
          <Icon className="h-3 w-3" aria-hidden />
          <span className="sr-only">{sign === "added" ? "Added" : "Removed"}: </span>
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Plain list of what a fork changed: style prompt, tags added and removed, notes. */
export function ForkDiffView({ diff }: { diff: RecipeForkDiff }) {
  const sameTags = diff.tags_added.length === 0 && diff.tags_removed.length === 0;
  // The view compares tags lowercased; show them as their author typed them.
  const asTyped = (list: string[], source: string[]) => list.map((t) => source.find((x) => x.trim().toLowerCase() === t) ?? t);
  const added = asTyped(diff.tags_added, diff.fork_structure_tags ?? []);
  const removed = asTyped(diff.tags_removed, diff.parent_structure_tags ?? []);
  const nothing = !diff.style_changed && sameTags && !diff.notes_changed;
  if (nothing) return <p className="text-sm text-fg-muted">Nothing changed yet. It is still the same as the original.</p>;
  return (
    <ul className="space-y-3 text-sm text-fg-soft">
      <li>
        {diff.style_changed ? (
          <>
            <span className="font-medium text-fg">Changed the style prompt.</span>
            <details className="mt-1">
              <summary className="btn-quiet -ml-2.5 cursor-pointer">Show both prompts</summary>
              <dl className="mt-2 space-y-2">
                <div>
                  <dt className="text-xs font-semibold text-fg-subtle">Before</dt>
                  <dd className="whitespace-pre-line break-words rounded-md border border-ink-600 bg-ink-900 px-3 py-2">{diff.parent_style_prompt}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-fg-subtle">After</dt>
                  <dd className="whitespace-pre-line break-words rounded-md border border-ink-600 bg-ink-900 px-3 py-2">{diff.fork_style_prompt}</dd>
                </div>
              </dl>
            </details>
          </>
        ) : (
          "Kept the same style prompt."
        )}
      </li>
      <li>
        {sameTags ? (
          "Kept the same structure tags."
        ) : (
          <>
            {added.length > 0 && (
              <div>
                <span className="font-medium text-fg">Added {plural(added.length, "tag")}:</span>
                <TagList tags={added} sign="added" />
              </div>
            )}
            {removed.length > 0 && (
              <div className={added.length ? "mt-2" : undefined}>
                <span className="font-medium text-fg">Removed {plural(removed.length, "tag")}:</span>
                <TagList tags={removed} sign="removed" />
              </div>
            )}
          </>
        )}
      </li>
      <li>{diff.notes_changed ? <span className="font-medium text-fg">Changed the notes.</span> : "Kept the same notes."}</li>
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Song page box                                                        */
/* ------------------------------------------------------------------ */

/** On a song page: the recipe it was made from, or the recipe it is the source of. */
export function SongRecipes({ song }: { song: Song }) {
  const { user } = useAuth();
  const isOwner = user?.id === song.owner_id;
  const q = useQuery({ queryKey: recipeKeys.forSong(song.id), queryFn: () => listRecipesForSong(song.id) });
  if (q.isLoading || q.isError) return null;
  const madeFrom = q.data?.madeFrom ?? [];
  const sourceOf = q.data?.sourceOf ?? [];
  if (madeFrom.length + sourceOf.length === 0 && !isOwner) return null;

  const line = (r: Recipe) => (
    <li key={r.id} className="text-sm">
      <Link to={`/recipes/${r.id}`} className="link font-medium">
        {r.title}
      </Link>
      <span className="text-fg-muted"> by {displayName(r.author)}</span>
    </li>
  );

  return (
    <section aria-labelledby="song-recipes-h" className="card p-5">
      <h2 id="song-recipes-h" className="flex items-center gap-2 text-sm font-semibold">
        <BookOpen className="h-4 w-4 text-fg-subtle" aria-hidden /> Prompt recipe
      </h2>
      {madeFrom.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-fg-subtle">Made from</p>
          <ul className="mt-1 space-y-1">{madeFrom.map(line)}</ul>
        </div>
      )}
      {sourceOf.length > 0 && (
        <div className="mt-3">
          <p className="text-xs text-fg-subtle">The recipe behind this song</p>
          <ul className="mt-1 space-y-1">{sourceOf.map(line)}</ul>
        </div>
      )}
      {isOwner && sourceOf.length === 0 && (
        <>
          <p className="mt-2 text-sm text-fg-muted">Share the style prompt and tags you used, so others can try it and credit you.</p>
          <ButtonLink to={`/recipes/new?song=${song.id}`} size="sm" variant="secondary" className="mt-3">
            <Sprout className="h-4 w-4" aria-hidden /> Share the recipe
          </ButtonLink>
        </>
      )}
    </section>
  );
}
