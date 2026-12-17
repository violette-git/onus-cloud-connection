import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Plus, Search, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT } from "../lib/selects";
import type { CollabPost } from "../lib/types";
import { LOOKING_FOR } from "../lib/constants";
import { CollabCard, PageHeader } from "../components/Cards";
import { ChipRow, Segmented } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink, Chip } from "../components/ui";

const PAGE = 24;
type StatusFilter = "open" | "closed";

export default function CollabsBoard() {
  const [params, setParams] = useSearchParams();
  const lookingFor = LOOKING_FOR.find((l) => l === params.get("for")) ?? null;
  const status: StatusFilter = params.get("status") === "closed" ? "closed" : "open";
  const [limit, setLimit] = useState(PAGE);

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
    setLimit(PAGE);
  };

  const query = useQuery({
    queryKey: ["collabs", status, lookingFor, limit],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let q = supabase.from("collab_posts").select(COLLAB_SELECT).eq("status", status).order("created_at", { ascending: false }).limit(limit + 1);
      if (lookingFor) q = q.contains("looking_for", [lookingFor]);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as CollabPost[];
    },
  });

  const items = query.data?.slice(0, limit) ?? [];
  const hasMore = (query.data?.length ?? 0) > limit;
  const filtered = Boolean(lookingFor) || status === "closed";

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Collabs"
        title="Find collaborators"
        description="A collab is a song you make together. Creators here are looking for vocals, lyrics, beats, cover art and more. Reply with a Suno link to your work."
        actions={
          <>
            <ButtonLink to="/explore?tab=musicians&open=collabs" variant="secondary">
              <Search className="h-4 w-4" aria-hidden /> Find people open to collabs
            </ButtonLink>
            <ButtonLink to="/collabs/new">
              <Plus className="h-4 w-4" aria-hidden /> Start a collab
            </ButtonLink>
          </>
        }
      />

      <div className="mt-10 flex flex-col gap-4">
        <Segmented
          label="Status"
          options={[
            { key: "open", label: "Open" },
            { key: "closed", label: "Closed" },
          ]}
          value={status}
          onChange={(v) => update("status", v === "open" ? null : v)}
        />
        <ChipRow label="Looking for">
          <Chip selected={!lookingFor} onClick={() => update("for", null)}>
            Anything
          </Chip>
          {LOOKING_FOR.map((l) => (
            <Chip key={l} selected={lookingFor === l} onClick={() => update("for", lookingFor === l ? null : l)}>
              {l}
            </Chip>
          ))}
        </ChipRow>
      </div>

      <div className="mt-8">
        {query.isLoading ? (
          <SkeletonCards count={6} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden />}
            title={filtered ? "Nothing matches this filter" : "No open collabs yet"}
            body={filtered ? "Try another role, or check back soon." : "Post what your track needs and let other creators find you."}
            variant="flyer"
            kicker={filtered ? "No signal" : "Dead air"}
            tabs={
              filtered
                ? [{ label: "Clear filters", onClick: () => setParams(new URLSearchParams(), { replace: true }) }]
                : [{ label: "Start a collab", to: "/collabs/new" }]
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((c) => (
                <CollabCard key={c.id} post={c} />
              ))}
            </div>
            {hasMore && (
              <div className="mt-10 flex justify-center">
                <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)} loading={query.isFetching}>
                  Load more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
