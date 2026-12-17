import { useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { GitBranch, Music2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { SONG_SELECT } from "../lib/selects";
import type { Song } from "../lib/types";
import { displayName } from "../lib/format";
import { useTitle } from "../hooks/useDocumentTitle";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { FamilyTreeView, NameParentForm, WaitingLinks, useSongFamily } from "../components/FamilyTree";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { Button, ButtonLink } from "../components/ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEPTH = 6;

export default function SongFamily() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const adding = params.get("add") === "1";
  const valid = UUID.test(id);

  // Same cache key as the song page, so going back and forth does not load the song twice.
  const songQ = useQuery({
    queryKey: ["song", id],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Song | null;
    },
  });
  const song = songQ.data;
  useTitle(song ? `Family tree of ${song.title}` : null);
  const family = useSongFamily(valid ? id : "", DEPTH);

  const setAdding = (on: boolean) => {
    const next = new URLSearchParams(params);
    if (on) next.set("add", "1");
    else next.delete("add");
    setParams(next, { replace: true });
  };

  if (!valid) return <Missing />;
  if (songQ.isLoading) return <PageLoading />;
  if (songQ.isError)
    return (
      <div className="container-onus py-16">
        <Breadcrumbs trail={[{ to: "/explore", label: "Explore" }]} current="Family tree" />
        <ErrorState className="mt-6" error={songQ.error} onRetry={() => songQ.refetch()} />
      </div>
    );
  if (!song) return <Missing />;
  const isOwner = user?.id === song.owner_id;

  return (
    <div className="container-onus py-10 sm:py-14">
      <Breadcrumbs
        trail={[
          ...(song.owner ? [{ to: `/u/${song.owner.handle}?tab=songs`, label: `${displayName(song.owner)}'s songs` }] : []),
          { to: `/songs/${song.id}`, label: song.title },
        ]}
        current="Family tree"
      />
      <div className="mx-auto mt-6 max-w-3xl">
        <p className="eyebrow mb-2">Family tree</p>
        <h1 className="normal-case break-words text-3xl font-extrabold sm:text-4xl">{song.title}</h1>
        <p className="mt-3 text-base leading-relaxed text-fg-soft">
          A family tree shows where a song came from and what came after it. Older songs are at the top. Newer songs are at the bottom. A link counts
          once the older song's creator confirms it.
        </p>

        {isOwner && (
          <section aria-labelledby="name-parent-h" className="card mt-8 p-5 sm:p-6">
            <h2 id="name-parent-h" className="text-lg font-[750]">
              Name a parent song
            </h2>
            <p className="mt-1 text-sm text-fg-muted">
              Did this song come from another song? Name it here, so both creators get credit. If someone else made it, they are asked to confirm.
            </p>
            {adding ? (
              <div className="mt-5">
                <NameParentForm child={song} onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
              </div>
            ) : (
              <Button className="mt-4" variant="secondary" onClick={() => setAdding(true)}>
                <GitBranch className="h-4 w-4" aria-hidden /> Name a parent song
              </Button>
            )}
          </section>
        )}

        {isOwner && <WaitingLinks songId={song.id} className="mt-8" />}

        <div className="mt-10">
          {family.isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading the family tree">
              <div className="skeleton h-20 w-full" />
              <div className="skeleton h-16 w-full" />
              <div className="skeleton h-20 w-full" />
            </div>
          ) : family.isError ? (
            <ErrorState error={family.error} onRetry={() => family.refetch()} />
          ) : family.data && family.data.edges.length > 0 ? (
            <FamilyTreeView song={song} family={family.data} />
          ) : (
            <EmptyState
              icon={<GitBranch className="h-5 w-5" aria-hidden />}
              title="No family yet"
              body={
                isOwner
                  ? "Name a parent song above if this song came from another one. When others remix or build on it, their songs show here too."
                  : "When someone remixes, covers or builds on this song, it shows here."
              }
              action={
                <ButtonLink to={`/songs/${song.id}`} variant="secondary">
                  Back to the song
                </ButtonLink>
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <Breadcrumbs trail={[{ to: "/explore", label: "Explore" }]} current="Family tree" />
      <EmptyState
        className="mt-6"
        icon={<Music2 className="h-5 w-5" aria-hidden />}
        title="Song not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/explore">Explore songs</ButtonLink>}
      />
    </div>
  );
}
