/** 2. Prompt Recipes: fork with credit. */
import { supabase } from "../supabase";
import { RECIPE_SELECT, RECIPE_SONG_SELECT } from "../selects";
import type { Recipe, RecipeForkDiff, RecipeSong, RecipeStats } from "../types";
import { check, one, rows, uniqueIds } from "./shared";

export const recipeKeys = {
  all: ["recipes"] as const,
  list: (filter: { authorId?: string; parentId?: string } = {}) => ["recipes", "list", filter] as const,
  detail: (id: string) => ["recipes", "detail", id] as const,
  stats: (ids: string[]) => ["recipes", "stats", uniqueIds(ids).join(",")] as const,
  songs: (id: string) => ["recipes", "songs", id] as const,
  forkDiffs: (parentId: string) => ["recipes", "fork-diffs", parentId] as const,
  forkDiff: (forkId: string) => ["recipes", "fork-diff", forkId] as const,
  forSong: (songId: string) => ["recipes", "for-song", songId] as const,
};

/** Search words safe to put inside a PostgREST or() filter. */
function searchTerm(text: string | undefined): string {
  return (text ?? "").replace(/[,()*%\\:."']/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
}

export async function listRecipes(
  filter: { authorId?: string; parentId?: string; limit?: number; before?: string; search?: string } = {},
): Promise<Recipe[]> {
  let q = supabase.from("recipes").select(RECIPE_SELECT).order("created_at", { ascending: false }).limit(filter.limit ?? 30);
  if (filter.authorId) q = q.eq("author_id", filter.authorId);
  if (filter.parentId) q = q.eq("parent_recipe_id", filter.parentId);
  if (filter.before) q = q.lt("created_at", filter.before);
  const term = searchTerm(filter.search);
  if (term) q = q.or(`title.ilike.*${term}*,style_prompt.ilike.*${term}*`);
  return rows<Recipe>(await q);
}

/** The recipes with the most songs made from them (then the most forks). */
export async function listMostUsedRecipes(limit = 30): Promise<Recipe[]> {
  const stats = rows<RecipeStats>(
    await supabase
      .from("recipe_stats")
      .select("*")
      .order("yield_count", { ascending: false })
      .order("fork_count", { ascending: false })
      .limit(limit),
  );
  const ids = stats.map((s) => s.recipe_id);
  if (ids.length === 0) return [];
  const list = rows<Recipe>(await supabase.from("recipes").select(RECIPE_SELECT).in("id", ids));
  const rank = new Map(ids.map((id, i) => [id, i]));
  return list.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
}

/** Recipes tied to one song: the ones it was made from, and the one it is the source of. */
export async function listRecipesForSong(songId: string): Promise<{ madeFrom: Recipe[]; sourceOf: Recipe[] }> {
  const links = rows<{ recipe_id: string }>(await supabase.from("recipe_songs").select("recipe_id").eq("song_id", songId));
  const ids = uniqueIds(links.map((l) => l.recipe_id));
  const [madeFrom, sourceOf] = await Promise.all([
    ids.length ? supabase.from("recipes").select(RECIPE_SELECT).in("id", ids) : Promise.resolve({ data: [] as Recipe[], error: null }),
    supabase.from("recipes").select(RECIPE_SELECT).eq("source_song_id", songId).order("created_at", { ascending: false }).limit(5),
  ]);
  return { madeFrom: rows<Recipe>(madeFrom as { data: Recipe[] | null; error: unknown }), sourceOf: rows<Recipe>(sourceOf as { data: Recipe[] | null; error: unknown }) };
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  return check<Recipe>(await supabase.from("recipes").select(RECIPE_SELECT).eq("id", id).maybeSingle());
}

/** Yield (songs made) and fork counts, keyed by recipe id. */
export async function getRecipeStats(ids: string[]): Promise<Map<string, RecipeStats>> {
  const list = uniqueIds(ids);
  if (list.length === 0) return new Map();
  const data = rows<RecipeStats>(await supabase.from("recipe_stats").select("*").in("recipe_id", list));
  return new Map(data.map((s) => [s.recipe_id, s]));
}

/** Songs made from this recipe (each one credits the recipe author). */
export async function listRecipeSongs(recipeId: string): Promise<RecipeSong[]> {
  return rows<RecipeSong>(
    await supabase.from("recipe_songs").select(RECIPE_SONG_SELECT).eq("recipe_id", recipeId).order("created_at", { ascending: false }),
  );
}

/** What each fork changed compared with this recipe. */
export async function listForkDiffs(parentId: string): Promise<RecipeForkDiff[]> {
  return rows<RecipeForkDiff>(
    await supabase.from("recipe_fork_diffs").select("*").eq("parent_id", parentId).order("forked_at", { ascending: false }),
  );
}

/** What this fork changed compared with its parent (null when it is not a fork). */
export async function getForkDiff(forkId: string): Promise<RecipeForkDiff | null> {
  return check<RecipeForkDiff>(await supabase.from("recipe_fork_diffs").select("*").eq("fork_id", forkId).maybeSingle());
}

export interface RecipeInput {
  title: string;
  stylePrompt: string;
  structureTags?: string[];
  notes?: string | null;
  sourceSongId?: string | null;
  /** Lyrics stay the author's unless this is on. */
  shareLyrics?: boolean;
  lyrics?: string | null;
}

function recipeRow(input: Partial<RecipeInput>) {
  const row: Record<string, unknown> = {};
  if (input.title !== undefined) row.title = input.title.trim();
  if (input.stylePrompt !== undefined) row.style_prompt = input.stylePrompt.trim();
  if (input.structureTags !== undefined) row.structure_tags = input.structureTags.map((t) => t.trim()).filter(Boolean);
  if (input.notes !== undefined) row.notes = input.notes?.trim() || null;
  if (input.sourceSongId !== undefined) row.source_song_id = input.sourceSongId;
  if (input.shareLyrics !== undefined) row.share_lyrics = input.shareLyrics;
  if (input.lyrics !== undefined || input.shareLyrics === false) row.lyrics = input.shareLyrics === false ? null : input.lyrics?.trim() || null;
  return row;
}

export async function createRecipe(userId: string, input: RecipeInput): Promise<Recipe> {
  return one<Recipe>(
    await supabase.from("recipes").insert({ ...recipeRow(input), author_id: userId }).select(RECIPE_SELECT).single(),
    "recipe",
  );
}

export async function updateRecipe(id: string, patch: Partial<RecipeInput>): Promise<Recipe> {
  return one<Recipe>(await supabase.from("recipes").update(recipeRow(patch)).eq("id", id).select(RECIPE_SELECT).single(), "recipe");
}

export async function deleteRecipe(id: string): Promise<void> {
  const { error } = await supabase.from("recipes").delete().eq("id", id);
  if (error) throw error;
}

/** Copy a recipe's style, tags and notes (never lyrics) into a new recipe of mine that credits the parent. Returns the new id. */
export async function forkRecipe(recipeId: string, title?: string): Promise<string> {
  const { data, error } = await supabase.rpc("fork_recipe", { p_recipe: recipeId, p_title: title?.trim() || null });
  if (error) throw error;
  return data as string;
}

/** Say that one of my songs was made from this recipe. */
export async function addSongToRecipe(userId: string, recipeId: string, songId: string): Promise<void> {
  const { error } = await supabase.from("recipe_songs").insert({ recipe_id: recipeId, song_id: songId, added_by: userId });
  if (error) throw error;
}

export async function removeSongFromRecipe(recipeId: string, songId: string): Promise<void> {
  const { error } = await supabase.from("recipe_songs").delete().eq("recipe_id", recipeId).eq("song_id", songId);
  if (error) throw error;
}
