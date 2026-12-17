import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { friendlyError } from "../lib/errors";
import { createRecipe, recipeKeys } from "../lib/features/recipes";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { EMPTY_RECIPE, RecipeForm } from "../components/Recipes";
import { useToast } from "../components/Toast";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function RecipeNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [params] = useSearchParams();
  const song = params.get("song");
  const initial = { ...EMPTY_RECIPE, sourceSongId: song && UUID.test(song) ? song : "" };

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/recipes", label: "Prompt recipes" }]} current="Share a recipe" />
      <div className="mx-auto mt-6 max-w-2xl">
        <PageHeader
          eyebrow="New recipe"
          title="Share a prompt recipe"
          description="Write down the style prompt and section tags you used in Suno. Others can copy it or fork it, and every song they make from it credits you."
        />
        <div className="card mt-10 p-6 sm:p-8">
          <RecipeForm
            initial={initial}
            draftName={song ? `recipe:${song}` : "recipe"}
            submitLabel="Share recipe"
            onCancel={() => navigate(-1)}
            onSubmit={async (v, clearDraft) => {
              try {
                const r = await createRecipe(user!.id, {
                  title: v.title,
                  stylePrompt: v.stylePrompt,
                  structureTags: v.structureTags,
                  notes: v.notes,
                  sourceSongId: v.sourceSongId || null,
                  shareLyrics: v.shareLyrics,
                  lyrics: v.shareLyrics ? v.lyrics : null,
                });
                clearDraft();
                await qc.invalidateQueries({ queryKey: recipeKeys.all });
                toast.success("Recipe shared.");
                navigate(`/recipes/${r.id}`);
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
