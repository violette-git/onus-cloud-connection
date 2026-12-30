import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Hash, Music2, Plus, Sparkles, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { track } from "../lib/track";
import { PROFILE_CARD, SONG_SELECT } from "../lib/selects";
import type { Song } from "../lib/types";
import { TOOLS, toolInfo, type ToolId } from "../lib/tools";
import { GENRE_FILTERS } from "../lib/constants";
import { modelRank, modelTag, normalizeModel } from "../lib/models";
import { friendlyError } from "../lib/errors";
import { useDebounced } from "../hooks/useDebounced";
import { useChart, useChartsMenu, useTrendingSongs } from "../hooks/useDiscovery";
import { useGenreFollows, useToggleGenre } from "../hooks/useGenreFollows";
import { useSignInRedirect } from "../hooks/useSocial";
import { PageHeader } from "../components/Cards";
import { ChipRow, SearchInput } from "../components/Filters";
import { PeopleGrid, type PersonCardData } from "../components/People";
import { SongList } from "../components/Songs";
import { PaidSpot } from "../components/PaidSpot";
import { HowTrendingWorks, NextHeading, TrendingList } from "../components/Trending";
import { CHART_CHIPS, chartChoices, chartWords, type ChartKind } from "../lib/charts";
import { EXPLORE_TOP } from "../lib/trending";
import { EmptyState, ErrorState } from "../components/States";
import { Tabs } from "../components/Tabs";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, Chip, cx } from "../components/ui";

type TabKey = "trending" | "new" | "musicians" | "genres";
const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "trending", label: "Trending songs" },
  { key: "new", label: "New songs" },
  { key: "musicians", label: "Musicians" },
  { key: "genres", label: "Genres" },
];
const PAGE = 20;

function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-[68px] w-full" />
      ))}
    </div>
  );
}

function NoSongs() {
  return (
    <EmptyState
      icon={<Music2 className="h-5 w-5" aria-hidden />}
      title="No songs on ONUS yet"
      body="Musicians add songs they made with AI tools here so people can listen, like and comment. Be the first."
      variant="flyer"
      kicker="Dead air"
      tabs={[{ label: "Post the first song", to: "/songs/new", icon: <Plus className="h-4 w-4" aria-hidden /> }]}
    />
  );
}

function TopChart() {
  const q = useTrendingSongs(EXPLORE_TOP);
  if (q.isLoading) return <ListSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const items = q.data?.items ?? [];
  const next = q.data?.next ?? [];
  if (!items.length && !next.length) return <NoSongs />;
  return (
    <div className="space-y-4">
      <HowTrendingWorks source={q.data?.source} />
      {items.length > 0 ? (
        <TrendingList items={items} label="Top 100" />
      ) : (
        <p className="flex items-center gap-2 text-sm text-fg-muted">
          <Sparkles className="h-4 w-4 shrink-0 text-accent-text" aria-hidden /> Nothing is trending yet. Play, like or comment on a song, or give it your heat, to get it moving.
        </p>
      )}
      <PaidSpot className="max-w-xl" />
      {next.length > 0 && (
        <section className="pt-4">
          <NextHeading className="mb-2" />
          <SongList songs={next} long />
        </section>
      )}
    </div>
  );
}

/** Any chart but the Top 100. */
function OtherChart({ kind, of, label }: { kind: ChartKind; of: string; label: string }) {
  const { user } = useAuth();
  const mine = kind === "following";
  const q = useChart(kind, of, { enabled: !mine || Boolean(user) });
  const w = chartWords(kind, label);
  if (mine && !user)
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" aria-hidden />}
        title="Sign in to see this one"
        body="It shows what the people you follow like, talk about and keep."
        action={<ButtonLink to={`/auth?next=${encodeURIComponent("/explore?chart=following")}`}>Sign in</ButtonLink>}
      />
    );
  return (
    <section className="space-y-4" aria-labelledby="chart-h">
      <div>
        <h2 id="chart-h" className="font-display text-xl font-extrabold stretch-87 text-fg sm:text-2xl">{w.title}</h2>
        <p className="mt-1 max-w-prose text-sm text-fg-muted">{w.line}</p>
      </div>
      {q.isLoading ? (
        <ListSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          {q.data!.items.length > 0 && <TrendingList items={q.data!.items} label={w.title} now={false} />}
          {!q.data!.items.length && !q.data!.next.length && (
            <div className="space-y-3">
              <p className="text-sm text-fg-muted">{w.empty}</p>
              {mine && (
                <ButtonLink to="/explore?tab=musicians" variant="secondary" size="sm">
                  Find people to follow
                </ButtonLink>
              )}
            </div>
          )}
          {q.data!.next.length > 0 && (
            <div className={q.data!.items.length ? "pt-4" : ""}>
              <h3 className="mb-2 font-display text-lg font-extrabold stretch-87 text-fg">{w.more}</h3>
              <SongList songs={q.data!.next} long />
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** The Top 100 and the other charts, one at a time. The address keeps which: ?chart=genre&of=heavy. */
function TrendingTab() {
  const [params, setParams] = useSearchParams();
  const menu = useChartsMenu();
  const chips = CHART_CHIPS.filter((c) => (c.key === "genre" || c.key === "month" || c.key === "week" ? chartChoices(c.key, menu.data).length > 0 : true));
  const kind = chips.find((c) => c.key === params.get("chart"))?.key ?? "top";
  const choices = chartChoices(kind, menu.data);
  const of = choices.find((c) => c.key === params.get("of")) ?? choices[0];
  // On a phone the chosen chart is in sight when the page opens from a link.
  const rows = useRef<HTMLDivElement>(null);
  useEffect(() => {
    rows.current?.querySelectorAll<HTMLElement>("[role=group]").forEach((row) => {
      const on = row.querySelector<HTMLElement>("[aria-pressed=true]");
      if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
    });
  }, [menu.data]);
  const go = (chart: string, next?: string) =>
    setParams(chart === "top" ? new URLSearchParams() : new URLSearchParams({ chart, ...(next ? { of: next } : {}) }), { replace: true });
  return (
    <div className="space-y-5">
      {/* An older database has no other charts: then this is the Top 100 alone. */}
      {!menu.isError && (
        <div ref={rows} className="space-y-3">
          <ChipRow label="Charts">
            {chips.map((c) => (
              <Chip key={c.key} selected={c.key === kind} onClick={() => go(c.key)}>
                {c.label}
              </Chip>
            ))}
          </ChipRow>
          {choices.length > 0 && (
            <ChipRow label={kind === "genre" ? "Channels" : kind === "month" ? "Months" : "Weeks"}>
              {choices.map((c) => (
                <Chip key={c.key} selected={c.key === of?.key} onClick={() => go(kind, c.key)}>
                  {c.label}
                </Chip>
              ))}
            </ChipRow>
          )}
        </div>
      )}
      {kind === "top" ? menu.isLoading && params.get("chart") ? <ListSkeleton /> : <TopChart /> : <OtherChart key={`${kind} ${of?.key ?? ""}`} kind={kind} of={of?.key ?? ""} label={of?.label ?? ""} />}
    </div>
  );
}

type ModelCount = { tool: ToolId; model: string; count: number };

/** Models that songs on ONUS were made with, with how many songs each. Only songs that have a model. */
function useModelCounts() {
  return useQuery({
    queryKey: ["explore", "model-counts"],
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<ModelCount[]> => {
      const { data, error } = await supabase.from("songs").select("made_with, model_version").not("model_version", "is", null).limit(5000);
      if (error) throw error;
      const counts = new Map<string, ModelCount>();
      for (const row of (data ?? []) as Array<{ made_with: string | null; model_version: string | null }>) {
        if (!row.model_version) continue;
        const tool = toolInfo(row.made_with).id;
        const key = `${tool}|${row.model_version}`;
        const hit = counts.get(key);
        if (hit) hit.count += 1;
        else counts.set(key, { tool, model: row.model_version, count: 1 });
      }
      const order = new Map(TOOLS.map((t, i) => [t.id, i]));
      return [...counts.values()].sort(
        (a, b) =>
          (order.get(a.tool) ?? 99) - (order.get(b.tool) ?? 99) ||
          modelRank(a.tool, a.model) - modelRank(b.tool, b.model) ||
          a.model.localeCompare(b.model),
      );
    },
  });
}

type MadeFilter = "ai" | "mixed" | "human";
/** The artist's own AI label (never set by ONUS). Human-made songs get the same place as AI ones. */
const MADE_FILTERS: { id: MadeFilter; label: string; levels: string[] }[] = [
  { id: "ai", label: "AI", levels: ["ai_generated"] },
  { id: "mixed", label: "AI+Human, Human+AI", levels: ["ai_core", "ai_production"] },
  { id: "human", label: "Human", levels: ["no_ai"] },
];

function NewSongsTab() {
  const [limit, setLimit] = useState(PAGE);
  const [params, setParams] = useSearchParams();
  const raw = params.get("made_with");
  const madeWith: ToolId | null = raw && TOOLS.some((t) => t.id === raw) ? (raw as ToolId) : null;
  const rawModel = params.get("model");
  const model = rawModel ? normalizeModel(madeWith, rawModel) : null;
  const counts = useModelCounts();
  const models = (counts.data ?? []).filter((m) => !madeWith || m.tool === madeWith);
  const setFilter = (tool: ToolId | null, nextModel: string | null) => {
    const next = new URLSearchParams(params);
    if (tool) next.set("made_with", tool);
    else next.delete("made_with");
    if (nextModel) next.set("model", nextModel);
    else next.delete("model");
    setParams(next, { replace: true });
    setLimit(PAGE);
  };
  // How it was made, from the artist's own AI label: ?made=ai|mixed|human.
  const madeRaw = params.get("made");
  const made: MadeFilter | null = madeRaw && MADE_FILTERS.some((m) => m.id === madeRaw) ? (madeRaw as MadeFilter) : null;
  const setMade = (v: MadeFilter | null) => {
    const next = new URLSearchParams(params);
    if (v) next.set("made", v);
    else next.delete("made");
    setParams(next, { replace: true });
    setLimit(PAGE);
  };
  // Picking another tool drops a model that belongs to the old one.
  const setMadeWith = (v: ToolId | null) => setFilter(v, v && v === madeWith ? model : null);
  const q = useQuery({
    queryKey: ["explore", "new", limit, madeWith, model, made],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from("songs").select(SONG_SELECT);
      if (madeWith) query = query.eq("made_with", madeWith);
      if (model) query = query.eq("model_version", model);
      if (made) query = query.in("ai_level", MADE_FILTERS.find((m) => m.id === made)!.levels);
      const { data, error } = await query.order("created_at", { ascending: false }).limit(limit + 1);
      if (error) throw error;
      return (data ?? []) as Song[];
    },
  });
  const songs = q.data?.slice(0, limit) ?? [];
  const modelName = model ? (modelTag(madeWith, model) ?? model) : null;
  const toolName = madeWith ? toolInfo(madeWith).label : null;
  const madeName = made ? MADE_FILTERS.find((m) => m.id === made)!.label.toLowerCase() : null;
  const emptyTitle = modelName
    ? `No ${modelName} songs${madeName ? " with that label" : ""} yet`
    : toolName
      ? `No ${toolName} songs${madeName ? " with that label" : ""} yet`
      : madeName
        ? `No ${madeName} songs yet`
        : null;
  return (
    <div className="space-y-3">
      <ChipRow label="Filter new songs by the tool they were made with">
        <Chip selected={!madeWith} onClick={() => setMadeWith(null)}>
          Any tool
        </Chip>
        {TOOLS.map((t) => (
          <Chip key={t.id} selected={madeWith === t.id} onClick={() => setMadeWith(madeWith === t.id ? null : t.id)}>
            {t.label}
          </Chip>
        ))}
      </ChipRow>
      <ChipRow label="Filter new songs by the artist's own label">
        <Chip selected={!made} onClick={() => setMade(null)}>
          Any label
        </Chip>
        {MADE_FILTERS.map((m) => (
          <Chip key={m.id} selected={made === m.id} onClick={() => setMade(made === m.id ? null : m.id)}>
            {m.label}
          </Chip>
        ))}
      </ChipRow>
      {models.length > 0 || model ? (
        <ChipRow label="Filter new songs by the AI model version that made them">
          <Chip selected={!model} onClick={() => setFilter(madeWith, null)}>
            Any model
          </Chip>
          {models.map((m) => {
            const on = model === m.model && (!madeWith || madeWith === m.tool);
            return (
              <Chip key={`${m.tool}|${m.model}`} selected={on} onClick={() => (on ? setFilter(madeWith, null) : setFilter(m.tool, m.model))}>
                {madeWith ? m.model : (modelTag(m.tool, m.model) ?? m.model)}
                <span className="ml-1 text-fg-subtle">{m.count}</span>
                <span className="sr-only">{m.count === 1 ? " song" : " songs"}</span>
              </Chip>
            );
          })}
        </ChipRow>
      ) : null}
      {models.length > 0 ? <p className="text-xs text-fg-subtle">Only songs with a known model show under a model. The model comes from the song file or the artist.</p> : null}
      <div className="mt-6">
        {q.isLoading ? (
          <ListSkeleton />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !songs.length ? (
          emptyTitle ? (
            <EmptyState
              icon={<Music2 className="h-5 w-5" aria-hidden />}
              title={emptyTitle}
              body={model ? "Try another model, or see every new song." : "Try another filter, or see every new song."}
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    const next = new URLSearchParams(params);
                    ["made_with", "model", "made"].forEach((k) => next.delete(k));
                    setParams(next, { replace: true });
                    setLimit(PAGE);
                  }}
                >
                  Show every song
                </Button>
              }
            />
          ) : (
            <NoSongs />
          )
        ) : (
          <>
            <SongList songs={songs} />
            {(q.data?.length ?? 0) > limit && (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)} loading={q.isFetching}>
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

/** Keep search text safe inside a PostgREST or() filter. */
function cleanSearch(v: string): string {
  return v.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 40);
}

function MusiciansTab() {
  const [params, setParams] = useSearchParams();
  const genre = params.get("genre");
  const openCollabs = params.get("open") === "collabs";
  const [search, setSearch] = useState(params.get("q") ?? "");
  const term = cleanSearch(useDebounced(search, 300));
  const [limit, setLimit] = useState(24);
  // Count that a search happened (never what was typed).
  useEffect(() => {
    if (term) track("search", { props: { where: "explore" } });
  }, [term]);

  const q = useQuery({
    queryKey: ["explore", "musicians", term, genre, openCollabs, limit],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let req = supabase.from("profiles").select(PROFILE_CARD).order("created_at", { ascending: false }).limit(limit + 1);
      if (term) req = req.or(`handle.ilike.*${term}*,display_name.ilike.*${term}*`);
      if (genre) req = req.contains("genres", [genre]);
      if (openCollabs) req = req.eq("open_to_collabs", true);
      const { data, error } = await req;
      if (error) throw error;
      return (data ?? []) as PersonCardData[];
    },
  });

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
    setLimit(24);
  };

  const people = q.data?.slice(0, limit) ?? [];
  const filtered = Boolean(term || genre || openCollabs);
  return (
    <div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput
            value={search}
            onChange={(v) => {
              setSearch(v);
              setParam("q", v.trim() || null);
            }}
            placeholder="Search by name or handle"
          />
          <p className="text-sm text-fg-subtle">
            Newest members first.{" "}
            {/* Finding collaborators */}
            <Link to="/find" className="link">
              Find collaborators by role, tool and city
            </Link>
          </p>
        </div>
        <ChipRow label="Filter musicians by availability">
          <Chip selected={openCollabs} onClick={() => setParam("open", openCollabs ? null : "collabs")}>
            Open to collabs
          </Chip>
        </ChipRow>
        <ChipRow label="Filter musicians by genre">
          <Chip selected={!genre} onClick={() => setParam("genre", null)}>
            All genres
          </Chip>
          {GENRE_FILTERS.map((g) => (
            <Chip key={g} selected={genre === g} onClick={() => setParam("genre", genre === g ? null : g)}>
              {g}
            </Chip>
          ))}
        </ChipRow>
      </div>
      <div className="mt-6">
        {q.isLoading ? (
          <ListSkeleton />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : people.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden />}
            title={filtered ? "No one matches that" : "No musicians yet"}
            body={filtered ? (openCollabs ? "No one open to collabs matches that. Try another name or genre." : "Try another name or genre.") : "When people join ONUS they show up here."}
            variant="flyer"
            kicker={filtered ? "No signal" : "Empty room"}
            tabs={filtered ? undefined : [{ label: "Set up your profile", to: "/settings" }]}
          />
        ) : (
          <>
            <PeopleGrid people={people} />
            {(q.data?.length ?? 0) > limit && (
              <div className="mt-8 flex justify-center">
                <Button variant="secondary" onClick={() => setLimit((l) => l + 24)} loading={q.isFetching}>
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

function GenreFollowToggle({ genre }: { genre: string }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const toast = useToast();
  const follows = useGenreFollows();
  const toggle = useToggleGenre();
  const following = Boolean(follows.data?.includes(genre));
  return (
    <Button
      variant={following ? "secondary" : "primary"}
      size="sm"
      aria-pressed={following}
      onClick={async () => {
        if (!user) return toSignIn();
        const err = await toggle(genre, !following);
        if (err) toast.error(`Could not ${following ? "unfollow" : "follow"} ${genre}. ${friendlyError(err)}`);
      }}
    >
      {following ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
      {following ? "Following genre" : "Follow genre"}
    </Button>
  );
}

function GenreDetail({ genre }: { genre: string }) {
  const songs = useQuery({
    queryKey: ["explore", "genre-songs", genre],
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).contains("genres", [genre]).order("created_at", { ascending: false }).limit(20);
      if (error) throw error;
      return (data ?? []) as Song[];
    },
  });
  const people = useQuery({
    queryKey: ["explore", "genre-people", genre],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_CARD).contains("genres", [genre]).order("created_at", { ascending: false }).limit(12);
      if (error) throw error;
      return (data ?? []) as PersonCardData[];
    },
  });
  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-ink-600 bg-ink-850 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center border-[1.5px] border-line text-fg-soft">
            <Hash className="h-5 w-5" aria-hidden />
          </span>
          <h2 className="normal-case text-xl font-[750]">{genre}</h2>
        </div>
        <GenreFollowToggle genre={genre} />
      </div>
      <section>
        <h3 className="mb-4 text-lg font-semibold">Songs</h3>
        {songs.isLoading ? (
          <ListSkeleton rows={3} />
        ) : songs.isError ? (
          <ErrorState compact error={songs.error} onRetry={() => songs.refetch()} />
        ) : (songs.data ?? []).length === 0 ? (
          <EmptyState
            icon={<Music2 className="h-5 w-5" aria-hidden />}
            title={`No ${genre} songs yet`}
            body="Songs tagged with this genre show up here. Share one of yours to be the first."
            action={
              <ButtonLink to="/songs/new" variant="secondary">
                Share a song
              </ButtonLink>
            }
          />
        ) : (
          <SongList songs={songs.data!} />
        )}
      </section>
      <section>
        <h3 className="mb-4 text-lg font-semibold">Musicians</h3>
        {people.isLoading ? (
          <ListSkeleton rows={2} />
        ) : people.isError ? (
          <ErrorState compact error={people.error} onRetry={() => people.refetch()} />
        ) : (people.data ?? []).length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" aria-hidden />} title={`No one lists ${genre} yet`} body="Musicians who add this genre to their profile show up here. You can add genres in Settings." />
        ) : (
          <PeopleGrid people={people.data!} />
        )}
      </section>
    </div>
  );
}

function GenresTab() {
  const [params, setParams] = useSearchParams();
  const selected = params.get("genre");
  const follows = useGenreFollows();
  const q = useQuery({
    queryKey: ["explore", "genres"],
    queryFn: async () => {
      const [songs, profiles] = await Promise.all([
        supabase.from("songs").select("genres").order("created_at", { ascending: false }).limit(1000),
        supabase.from("profiles").select("genres").order("created_at", { ascending: false }).limit(1000),
      ]);
      if (songs.error) throw songs.error;
      if (profiles.error) throw profiles.error;
      const counts = new Map<string, { label: string; n: number }>();
      for (const row of [...(songs.data ?? []), ...(profiles.data ?? [])] as Array<{ genres: string[] | null }>) {
        for (const g of row.genres ?? []) {
          const k = g.trim().toLowerCase();
          if (!k) continue;
          const cur = counts.get(k);
          if (cur) cur.n += 1;
          else counts.set(k, { label: g.trim(), n: 1 });
        }
      }
      return [...counts.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
    },
  });
  const followed = useMemo(() => new Set((follows.data ?? []).map((g) => g.toLowerCase())), [follows.data]);

  const pick = (g: string | null) => {
    const next = new URLSearchParams(params);
    if (g) next.set("genre", g);
    else next.delete("genre");
    setParams(next, { replace: true });
  };

  return (
    <div className="space-y-8">
      {q.isLoading ? (
        <div className="flex flex-wrap gap-2" aria-busy="true" aria-label="Loading genres">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="skeleton h-8 w-20 rounded-full" />
          ))}
        </div>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (q.data ?? []).length === 0 ? (
        <EmptyState
          icon={<Hash className="h-5 w-5" aria-hidden />}
          title="No genres yet"
          body="Genres come from the songs people add and the genres on their profiles."
          action={<ButtonLink to="/songs/new">Add a song</ButtonLink>}
        />
      ) : (
        <>
        <p className="text-sm text-fg-muted">
          The number is how many songs and musicians use the genre.
          {followed.size > 0 && (
            <>
              {" "}
              <Check className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden /> means you follow it.
            </>
          )}
        </p>
        <div role="group" aria-label="Genres" className="flex flex-wrap gap-2">
          {q.data!.map((g) => {
            const isSelected = selected?.toLowerCase() === g.label.toLowerCase();
            return (
              <Chip key={g.label} selected={isSelected} check={false} onClick={() => pick(isSelected ? null : g.label)}>
                {followed.has(g.label.toLowerCase()) && (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden />
                    <span className="sr-only">Following:</span>
                  </>
                )}
                {g.label}
                <span className={cx("text-xs tabular-nums", isSelected ? "text-accent-text" : "text-fg-subtle")}>
                  {g.n}
                  <span className="sr-only"> uses</span>
                </span>
              </Chip>
            );
          })}
        </div>
        </>
      )}
      {selected ? (
        <GenreDetail genre={selected} />
      ) : (
        (q.data ?? []).length > 0 && <p className="text-sm text-fg-muted">Pick a genre to see its songs and musicians, and follow the ones you love.</p>
      )}
    </div>
  );
}

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === raw) ? (raw as TabKey) : "trending";
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Explore"
        title="Songs and musicians on ONUS"
        description="Listen to what people are making with any AI music tool, find musicians to follow and dig into genres."
        actions={
          <ButtonLink to="/songs/new">
            <Plus className="h-4 w-4" aria-hidden /> Add a song
          </ButtonLink>
        }
      />
      <div className="mt-10">
        <div data-tour="explore">
        <Tabs<TabKey>
          label="Explore sections"
          panelId="explore-panel"
          value={tab}
          onChange={(k) => setParams(k === "trending" ? new URLSearchParams() : new URLSearchParams({ tab: k }), { replace: true })}
          tabs={TABS}
        />
        </div>
        <div className="mt-6" role="tabpanel" id="explore-panel" aria-labelledby={`explore-panel-tab-${tab}`}>
          {tab === "trending" && <TrendingTab />}
          {tab === "new" && <NewSongsTab />}
          {tab === "musicians" && <MusiciansTab />}
          {tab === "genres" && <GenresTab />}
        </div>
      </div>
    </div>
  );
}
