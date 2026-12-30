import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Bookmark, Search, Trash2, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { GENRE_PRESETS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import type { ArtistCard } from "../lib/types";
import {
  ARTIST_PAGE,
  ARTIST_SORTS,
  COLLAB_LIMITS,
  COLLAB_ROLES,
  collabFindKeys,
  deleteSavedSearch,
  filtersCanAlert,
  filtersFromSearch,
  filtersName,
  filtersToSearch,
  listSavedSearches,
  saveSearch,
  searchArtists,
  updateSavedSearch,
  type CleanFilters,
} from "../lib/features/collabFinding";
import { PageHeader } from "../components/Cards";
import { ArtistCardView, COLLAB_TOOLS, PlainSelect } from "../components/CollabFinding";
import { TextField, Toggle } from "../components/Field";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink, Chip } from "../components/ui";
import { track } from "../lib/track";
import { IfUsed } from "../components/MyOnus";

/** /find: search artists by role, genre, tool, city, availability and songs; save a search with alerts. */
export default function FindPage() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = filtersFromSearch(params);
  const [cityDraft, setCityDraft] = useState(filters.city ?? "");

  const setFilters = (next: CleanFilters) => setParams(filtersToSearch(next), { replace: true });
  const update = <K extends keyof CleanFilters>(k: K, v: CleanFilters[K] | "" | false) => setFilters({ ...filters, [k]: v || undefined });

  const q = useQuery({
    queryKey: ["collab-find", "artists-pages", filters],
    placeholderData: keepPreviousData,
    queryFn: () => searchArtists(filters, 0),
  });
  const [extra, setExtra] = useState<{ key: string; pages: ArtistCard[][] }>({ key: "", pages: [] });
  const key = JSON.stringify(filters);
  const pages = extra.key === key ? extra.pages : [];
  const more = useMutation({
    mutationFn: () => searchArtists(filters, pages.length + 1),
    onSuccess: (rows) => setExtra({ key, pages: [...pages, rows] }),
  });
  const list = [...(q.data ?? []), ...pages.flat()];
  const lastPage = pages.length ? pages[pages.length - 1]! : (q.data ?? []);
  const hasMore = lastPage.length === ARTIST_PAGE;
  const filtered = Object.keys(filters).length > 0;
  const now = Date.now();
  // Count that a search happened (never the filters or words used).
  useEffect(() => {
    if (filtered) track("search", { props: { where: "find" } });
  }, [key, filtered]);

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Find people"
        title="Find collaborators"
        description="Search musicians by what they do, the tools they use and where they are. People who turned on Available now are up for a project right now."
        actions={
          <>
            <IfUsed to="/collabs">
              <ButtonLink to="/collabs" variant="secondary">
                <Users className="h-4 w-4" aria-hidden /> Looking-for posts
              </ButtonLink>
            </IfUsed>
            <ButtonLink to="/settings" variant="secondary">
              Your collab profile
            </ButtonLink>
          </>
        }
      />

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <PlainSelect label="Role" value={filters.role ?? ""} onChange={(v) => update("role", v)} options={COLLAB_ROLES} />
            <PlainSelect label="Genre" value={filters.genre ?? ""} onChange={(v) => update("genre", v)} options={GENRE_PRESETS.map((g) => ({ id: g, label: g }))} />
            <PlainSelect label="AI tool" value={filters.tool ?? ""} onChange={(v) => update("tool", v)} options={COLLAB_TOOLS} />
            <TextField label="City" value={cityDraft} onChange={(e) => setCityDraft(e.target.value)} onBlur={() => update("city", cityDraft.trim())} placeholder="Any city" />
          </div>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="More filters">
              <Chip selected={Boolean(filters.available)} onClick={() => update("available", !filters.available)}>
                Available now
              </Chip>
              <Chip selected={Boolean(filters.has_audio)} onClick={() => update("has_audio", !filters.has_audio)}>
                Has songs
              </Chip>
            </div>
            <PlainSelect label="Sort" value={filters.sort ?? "last_active"} onChange={(v) => update("sort", v === "last_active" ? "" : v)} options={ARTIST_SORTS} anyLabel={null} className="w-48" />
          </div>

          <div className="mt-8">
            {q.isLoading ? (
              <SkeletonCards count={6} />
            ) : q.isError ? (
              <ErrorState error={q.error} onRetry={() => q.refetch()} />
            ) : list.length === 0 ? (
              <EmptyState
                icon={<Search className="h-5 w-5" aria-hidden />}
                title={filtered ? "No one matches yet" : "No musicians to show yet"}
                body={filtered ? "Try fewer filters, or save this search to get an alert when a matching collab is posted." : "When people fill in their collab profile, they show up here."}
                tabs={filtered ? [{ label: "Clear filters", onClick: () => { setCityDraft(""); setFilters({}); } }] : undefined}
              />
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {list.map((a) => (
                    <ArtistCardView key={a.id} artist={a} now={now} />
                  ))}
                </div>
                {hasMore && (
                  <div className="mt-8 flex justify-center">
                    <Button variant="secondary" onClick={() => more.mutate()} loading={more.isPending}>
                      Load more
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">{user ? <SavedSearches userId={user.id} filters={filters} onUse={(f) => { setCityDraft(f.city ?? ""); setFilters(f); }} /> : <SignedOutSaved />}</aside>
      </div>
    </div>
  );
}

function SignedOutSaved() {
  return (
    <section className="card p-5">
      <h2 className="font-semibold">Saved searches</h2>
      <p className="mt-2 text-sm text-fg-muted">Sign in to save a search and get an alert when someone posts a matching collab.</p>
      <ButtonLink to={`/auth?next=${encodeURIComponent("/find")}`} size="sm" className="mt-4">
        Sign in
      </ButtonLink>
    </section>
  );
}

function SavedSearches({ userId, filters, onUse }: { userId: string; filters: CleanFilters; onUse: (f: CleanFilters) => void }) {
  const qc = useQueryClient();
  const saved = useQuery({ queryKey: collabFindKeys.saved(userId), queryFn: () => listSavedSearches(userId) });
  const [name, setName] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: collabFindKeys.saved(userId) });
  const add = useMutation({
    mutationFn: () => saveSearch(userId, name.trim() || filtersName(filters), filters, filtersCanAlert(filters)),
    onSuccess: () => {
      setName("");
      void refresh();
    },
  });
  const toggle = useMutation({ mutationFn: (v: { id: string; alerts: boolean }) => updateSavedSearch(v.id, { alerts: v.alerts }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => deleteSavedSearch(id), onSuccess: refresh });
  const list = saved.data ?? [];
  const full = list.length >= COLLAB_LIMITS.savedSearches;
  const canAlert = filtersCanAlert(filters);

  return (
    <section className="card p-5" aria-labelledby="saved-h">
      <h2 id="saved-h" className="flex items-center gap-2 font-semibold">
        <Bookmark className="h-4 w-4" aria-hidden /> Saved searches
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        With alerts on, ONUS tells you when someone posts a collab that matches. You can keep {COLLAB_LIMITS.savedSearches}.
      </p>
      <div className="mt-4 space-y-2">
        <TextField label="Name" optional value={name} onChange={(e) => setName(e.target.value)} maxLength={COLLAB_LIMITS.savedSearchName} placeholder={filtersName(filters)} />
        <Button size="sm" className="w-full" onClick={() => add.mutate()} loading={add.isPending} disabled={full}>
          Save this search
        </Button>
        <p className="text-xs text-fg-subtle" role="status">
          {add.isError
            ? friendlyError(add.error)
            : full
              ? "You have 10 saved searches. Remove one to save another."
              : !canAlert
                ? "Add a role, genre, tool or city to get alerts."
                : null}
        </p>
      </div>
      {list.length > 0 && (
        <ul className="mt-4 divide-y divide-ink-600 border-t border-ink-600">
          {list.map((s) => (
            <li key={s.id} className="py-3">
              <button type="button" className="text-left text-sm font-medium hover:underline" onClick={() => onUse(s.filters as CleanFilters)}>
                {s.name}
              </button>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs text-fg-muted">
                  {s.alerts ? <Bell className="h-3.5 w-3.5" aria-hidden /> : <BellOff className="h-3.5 w-3.5" aria-hidden />}
                  <Toggle
                    checked={s.alerts}
                    onChange={(v) => toggle.mutate({ id: s.id, alerts: v })}
                    label="Alerts"
                    disabled={!filtersCanAlert(s.filters as CleanFilters)}
                  />
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 rounded-md p-1 text-xs text-fg-subtle hover:text-danger"
                  onClick={() => remove.mutate(s.id)}
                  aria-label={`Remove saved search ${s.name}`}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
