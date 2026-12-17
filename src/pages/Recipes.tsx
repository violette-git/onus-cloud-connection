import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BookOpen, Plus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDebounced } from "../hooks/useDebounced";
import { getRecipeStats, listMostUsedRecipes, listRecipes, recipeKeys } from "../lib/features/recipes";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { SearchInput, Segmented } from "../components/Filters";
import { RecipeCard } from "../components/Recipes";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink } from "../components/ui";

const PAGE = 24;
type Sort = "new" | "used" | "mine";

export default function RecipesPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const raw = params.get("sort");
  const sort: Sort = raw === "used" ? "used" : raw === "mine" && user ? "mine" : "new";
  const [text, setText] = useState(params.get("q") ?? "");
  const term = useDebounced(text.trim(), 300);
  const [limit, setLimit] = useState(PAGE);

  // Keep the search in the address, so Back and shared links keep it.
  useEffect(() => {
    const next = new URLSearchParams(params);
    if (term) next.set("q", term);
    else next.delete("q");
    if (next.toString() !== params.toString()) setParams(next, { replace: true });
    setLimit(PAGE);
  }, [term]);

  const setSort = (s: Sort) => {
    const next = new URLSearchParams(params);
    if (s === "new") next.delete("sort");
    else next.set("sort", s);
    setParams(next, { replace: true });
    setLimit(PAGE);
  };

  const q = useQuery({
    queryKey: [...recipeKeys.all, "browse", sort, term, limit, user?.id],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let list =
        sort === "used" && !term
          ? await listMostUsedRecipes(limit + 1)
          : await listRecipes({ search: term, limit: sort === "used" ? 100 : limit + 1, authorId: sort === "mine" ? user?.id : undefined });
      const stats = await getRecipeStats(list.map((r) => r.id));
      if (sort === "used" && term) {
        list = [...list].sort(
          (a, b) =>
            (stats.get(b.id)?.yield_count ?? 0) - (stats.get(a.id)?.yield_count ?? 0) ||
            (stats.get(b.id)?.fork_count ?? 0) - (stats.get(a.id)?.fork_count ?? 0),
        );
      }
      return { list, stats };
    },
  });

  const all = q.data?.list ?? [];
  const items = all.slice(0, limit);
  const hasMore = all.length > limit;
  const options: Array<{ key: Sort; label: string }> = [
    { key: "new", label: "Newest" },
    { key: "used", label: "Most used" },
    ...(user ? [{ key: "mine" as const, label: "Yours" }] : []),
  ];

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }]} current="Prompt recipes" />
      <div className="mt-6">
        <PageHeader
          eyebrow="Prompt recipes"
          title="Prompt recipes"
          description="A recipe is the style prompt and section tags behind a song. Copy one into Suno, or fork it to make your own version. Every song made from a recipe credits its author."
          actions={
            <ButtonLink to="/recipes/new">
              <Plus className="h-4 w-4" aria-hidden /> Share a recipe
            </ButtonLink>
          }
        />
      </div>
      <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <SearchInput value={text} onChange={setText} placeholder="Search recipes by name or style" />
        <Segmented label="Sort recipes" options={options} value={sort} onChange={setSort} />
      </div>
      <div className="mt-8">
        {q.isLoading ? (
          <SkeletonCards count={6} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" aria-hidden />}
            title={term ? "No recipes match that search" : sort === "mine" ? "You have not shared a recipe yet" : "No recipes yet"}
            body={
              term
                ? "Try fewer or different words."
                : "Share the style prompt and tags behind one of your songs. Others can try it, and their songs credit you."
            }
            action={
              term ? (
                <Button variant="secondary" onClick={() => setText("")}>
                  Clear the search
                </Button>
              ) : (
                <ButtonLink to="/recipes/new">Share a recipe</ButtonLink>
              )
            }
          />
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((r) => (
                <li key={r.id}>
                  <RecipeCard recipe={r} stats={q.data?.stats.get(r.id)} />
                </li>
              ))}
            </ul>
            {hasMore && (
              <div className="mt-10 flex justify-center">
                <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)} loading={q.isFetching}>
                  Show more recipes
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
