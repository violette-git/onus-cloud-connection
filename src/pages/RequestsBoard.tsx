import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { Music2, Plus } from "lucide-react";
import { supabase } from "../lib/supabase";
import { REQUEST_LIST_SELECT } from "../lib/selects";
import type { RequestStatus, SongRequest } from "../lib/types";
import { GENRE_PRESETS } from "../lib/constants";
import { useDebounced } from "../hooks/useDebounced";
import { PageHeader, RequestCard } from "../components/Cards";
import { ChipRow, SearchInput, Segmented } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink, Chip } from "../components/ui";
import { useChipInIds } from "../components/ChipIn";
import { ThisWeeksChallenge } from "../components/growth/ChallengeCards";

type StatusFilter = RequestStatus | "all";
const STATUS_OPTIONS: Array<{ key: StatusFilter; label: string }> = [
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "delivered", label: "Delivered" },
  { key: "completed", label: "Completed" },
  { key: "all", label: "All" },
];
const PAGE = 24;
const GENRE_FILTERS = GENRE_PRESETS.slice(0, 14);

function escapeLike(v: string) {
  return v.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export default function RequestsBoard() {
  const [params, setParams] = useSearchParams();
  const status = (STATUS_OPTIONS.some((o) => o.key === params.get("status")) ? params.get("status") : "open") as StatusFilter;
  const genre = params.get("genre");
  const [search, setSearch] = useState(params.get("q") ?? "");
  const q = useDebounced(search.trim(), 300);
  const [limit, setLimit] = useState(PAGE);

  const update = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
    setLimit(PAGE);
  };

  const query = useQuery({
    queryKey: ["requests", status, genre, q, limit],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let req = supabase.from("song_requests").select(REQUEST_LIST_SELECT).order("created_at", { ascending: false }).limit(limit + 1);
      if (status !== "all") req = req.eq("status", status);
      else req = req.neq("status", "cancelled");
      if (genre) req = req.contains("genres", [genre]);
      if (q) req = req.ilike("title", `%${escapeLike(q)}%`);
      const { data, error } = await req;
      if (error) throw error;
      return (data ?? []) as SongRequest[];
    },
  });

  const items = query.data?.slice(0, limit) ?? [];
  const chipIn = useChipInIds(items.map((r) => r.id));
  const hasMore = (query.data?.length ?? 0) > limit;
  const filtered = Boolean(genre || q || status !== "open");

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Request board"
        title="Songs people want made"
        description="Fans post the songs they would love to hear. Artists claim a request with a short note and a sample, and the requester picks one. Requests marked Backing open let anyone back them by promising to stream or share the song. Nobody pays, and no Suno credits change hands."
        actions={
          <>
            {/* Finding collaborators: looking-for posts live on the collab board */}
            <ButtonLink to="/collabs" variant="secondary">
              Looking for collaborators?
            </ButtonLink>
            <ButtonLink to="/requests/new">
              <Plus className="h-4 w-4" aria-hidden /> Request a song
            </ButtonLink>
          </>
        }
      />

      <ThisWeeksChallenge className="mt-8" />

      <div className="mt-10 flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Segmented label="Status" options={STATUS_OPTIONS} value={status} onChange={(v) => update("status", v === "open" ? null : v)} />
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              const next = new URLSearchParams(params);
              if (v.trim()) next.set("q", v);
              else next.delete("q");
              setParams(next, { replace: true });
              setLimit(PAGE);
            }}
            placeholder="Search titles"
          />
        </div>
        <ChipRow label="Filter by genre">
          <Chip selected={!genre} onClick={() => update("genre", null)}>
            All genres
          </Chip>
          {GENRE_FILTERS.map((g) => (
            <Chip key={g} selected={genre === g} onClick={() => update("genre", genre === g ? null : g)}>
              {g}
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
            icon={<Music2 className="h-5 w-5" aria-hidden />}
            title={filtered ? "Nothing matches these filters" : "No open requests yet"}
            body={filtered ? "Try another genre or status, or clear the search." : "When someone asks for a song it shows up here. Want one made? Post the first request."}
            variant="flyer"
            kicker={filtered ? "No signal" : "Dead air"}
            tabs={
              filtered
                ? [
                    {
                      label: "Clear filters",
                      onClick: () => {
                        setSearch("");
                        setParams(new URLSearchParams(), { replace: true });
                      },
                    },
                  ]
                : [{ label: "Post the first request", to: "/requests/new" }]
            }
          />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((r) => (
                <RequestCard key={r.id} request={r} showStatus={status !== "open"} chipIn={Boolean(chipIn.data?.has(r.id))} />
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
