import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { DoorOpen, Plus, Search, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { GENRE_PRESETS } from "../lib/constants";
import { useDebounced } from "../hooks/useDebounced";
import { COLLAB_CREDITS, COLLAB_ROLES, COLLAB_SCOPES, filtersFromSearch, listLookingForPosts } from "../lib/features/collabFinding";
import { PageHeader } from "../components/Cards";
import { COLLAB_TOOLS, LookingForCard, PlainSelect, SaveSearchButton } from "../components/CollabFinding";
import { Segmented } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { TextField } from "../components/Field";
import { Button, ButtonLink } from "../components/ui";

const PAGE = 24;
type StatusFilter = "open" | "closed";
type Where = "any" | "remote";

export default function CollabsBoard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const status: StatusFilter = params.get("status") === "closed" ? "closed" : "open";
  const where: Where = params.get("where") === "remote" ? "remote" : "any";
  const filters = filtersFromSearch(params);
  const [cityDraft, setCityDraft] = useState(filters.city ?? "");
  const city = useDebounced(cityDraft, 400).trim();
  const [limit, setLimit] = useState(PAGE);

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (!value) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
    setLimit(PAGE);
  };
  const f = { ...filters, city: city || undefined };
  const postFilters = { role: f.role, genre: f.genre, tool: f.tool, scope: f.scope, credit: f.credit, city: f.city };

  const query = useQuery({
    queryKey: ["collabs", "looking-for", status, where, postFilters, limit],
    placeholderData: keepPreviousData,
    queryFn: () => listLookingForPosts({ ...postFilters, status, remoteOnly: where === "remote", limit: limit + 1 }),
  });

  const items = query.data?.slice(0, limit) ?? [];
  const hasMore = (query.data?.length ?? 0) > limit;
  const filtered = Object.values(postFilters).some(Boolean) || status === "closed" || where === "remote";

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Collabs"
        title="Find collaborators"
        description="Looking-for posts: people say which roles their song needs. Filter by role, genre or tool, or post your own. Prefer to browse people? Find people open to collabs by role, tool and city."
        actions={
          <>
            <ButtonLink to="/find" variant="secondary">
              <Search className="h-4 w-4" aria-hidden /> Find people
            </ButtonLink>
            <ButtonLink to="/rooms" variant="secondary">
              <DoorOpen className="h-4 w-4" aria-hidden /> Rooms
            </ButtonLink>
            <ButtonLink to="/collabs/new">
              <Plus className="h-4 w-4" aria-hidden /> Start a collab
            </ButtonLink>
          </>
        }
      />

      <div className="mt-10 flex flex-col gap-5">
        <div className="flex flex-wrap gap-4">
          <Segmented
            label="Status"
            options={[
              { key: "open", label: "Open" },
              { key: "closed", label: "Closed" },
            ]}
            value={status}
            onChange={(v) => update("status", v === "open" ? null : v)}
          />
          <Segmented
            label="Where"
            options={[
              { key: "any", label: "Anywhere" },
              { key: "remote", label: "Remote only" },
            ]}
            value={where}
            onChange={(v) => update("where", v === "any" ? null : v)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <PlainSelect label="Role" value={filters.role ?? ""} onChange={(v) => update("role", v || null)} options={COLLAB_ROLES} />
          <PlainSelect label="Genre" value={filters.genre ?? ""} onChange={(v) => update("genre", v || null)} options={GENRE_PRESETS.map((g) => ({ id: g, label: g }))} />
          <PlainSelect label="Tool" value={filters.tool ?? ""} onChange={(v) => update("tool", v || null)} options={COLLAB_TOOLS} />
          <PlainSelect label="Size" value={filters.scope ?? ""} onChange={(v) => update("scope", v || null)} options={COLLAB_SCOPES} />
          <PlainSelect label="Thanks" value={filters.credit ?? ""} onChange={(v) => update("credit", v || null)} options={COLLAB_CREDITS} />
          <TextField
            label="City"
            value={cityDraft}
            onChange={(e) => setCityDraft(e.target.value)}
            onBlur={() => update("city", cityDraft.trim() || null)}
            placeholder="Any city"
            hint="Remote posts always show."
          />
        </div>
        {user && filtered && <SaveSearchButton userId={user.id} filters={postFilters} />}
      </div>

      <div className="mt-8">
        {query.isLoading ? (
          <SkeletonCards count={6} />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden />}
            title={filtered ? "Nothing matches these filters" : "No open collabs yet"}
            body={filtered ? "Try another role, or save this search to hear when one comes in." : "Post what your track needs and let other creators find you."}
            variant="flyer"
            kicker={filtered ? "No signal" : "Dead air"}
            tabs={
              filtered
                ? [
                    {
                      label: "Clear filters",
                      onClick: () => {
                        setCityDraft("");
                        setParams(new URLSearchParams(), { replace: true });
                      },
                    },
                  ]
                : [{ label: "Start a collab", to: "/collabs/new" }]
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((c) => (
                <LookingForCard key={c.id} post={c} />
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
