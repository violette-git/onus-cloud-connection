import { Fragment, type ReactNode } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight, Compass, Flame, Music2, Plus, Rss, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { REQUEST_LIST_SELECT } from "../lib/selects";
import type { SongRequest } from "../lib/types";
import { displayName, formatDate } from "../lib/format";
import { isFreshAccount } from "../lib/socialAuthCore";
import { fetchFeed } from "../lib/features/feed";
import { useChart, useTrendingSongs, useWhoToFollow } from "../hooks/useDiscovery";
import { HOME_TOP, NEXT_TITLE } from "../lib/trending";
import { PersonRow } from "../components/People";
import { FeedCard } from "../components/feed/FeedCard";
import { PostComposer } from "../components/Posts";
import { SecondLook, TrendingMiniList, TrendingStrip } from "../components/Trending";
import { EmptyState, ErrorState } from "../components/States";
import { Button, ButtonLink } from "../components/ui";
import { ChallengeFlyer } from "../components/growth/ChallengeHome";
import { HomeWinners } from "../components/growth/Badges";
import { DaysCard } from "../components/DaysCard";
import { MyTokensCard } from "../components/tokens/Token";
import { IfUsed } from "../components/MyOnus";
import { PaidSpot } from "../components/PaidSpot";

function useHomeFeed() {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: ["home-feed", user?.id],
    enabled: Boolean(user),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchFeed(pageParam),
    getNextPageParam: (last) => last.next,
  });
}

function RailCard({ title, icon, children, link }: { title: string; icon: ReactNode; children: ReactNode; link?: { to: string; label: string } }) {
  return (
    <section className="card p-3">
      <h2 className="flex items-center gap-2 px-2 pb-1 pt-1.5 text-sm font-[750]">
        <span className="text-accent-text">{icon}</span>
        {title}
      </h2>
      {children}
      {link && (
        <Link to={link.to} className="mt-1 flex items-center gap-1 rounded-md px-2 py-2 text-sm font-medium text-accent-text hover:underline">
          {link.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      )}
    </section>
  );
}

function RailSkeleton() {
  return (
    <div className="space-y-2 p-2" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-8 w-full" />
      <div className="skeleton h-8 w-full" />
      <div className="skeleton h-8 w-2/3" />
    </div>
  );
}

function RailNote({ children }: { children: ReactNode }) {
  return <p className="px-2 pb-2 pt-1 text-sm text-fg-muted">{children}</p>;
}

function WhoToFollow() {
  const q = useWhoToFollow(5);
  return (
    <RailCard title="Who to follow" icon={<UserPlus className="h-4 w-4" aria-hidden />} link={{ to: "/explore?tab=musicians", label: "Find more musicians" }}>
      {q.isLoading ? (
        <RailSkeleton />
      ) : q.isError ? (
        <RailNote>Suggestions are not available right now.</RailNote>
      ) : (q.data ?? []).length === 0 ? (
        <RailNote>You follow everyone we know about. Nice.</RailNote>
      ) : (
        <div className="flex flex-col">
          {q.data!.map((p) => (
            <PersonRow key={p.id} person={p} following={false} />
          ))}
        </div>
      )}
    </RailCard>
  );
}

function TrendingRail({ className }: { className?: string }) {
  const q = useTrendingSongs(HOME_TOP);
  const ranked = Boolean(q.data?.items.length);
  return (
    <div className={className}>
      <RailCard title={ranked || !q.data ? "Trending now" : NEXT_TITLE} icon={<Flame className="h-4 w-4" aria-hidden />} link={{ to: "/explore", label: "See the top 100" }}>
        {q.isLoading ? (
          <RailSkeleton />
        ) : q.isError ? (
          <RailNote>Songs are not available right now.</RailNote>
        ) : !ranked && !q.data?.next.length ? (
          <RailNote>No songs on ONUS yet. Add the first one.</RailNote>
        ) : (
          <TrendingMiniList items={q.data!.items} next={q.data!.next} />
        )}
      </RailCard>
    </div>
  );
}

/** Phones: the side rail sits below an endless feed, so the top 20 show as a strip up top instead. */
function TrendingNowStrip({ className }: { className?: string }) {
  const q = useTrendingSongs(HOME_TOP);
  if (!q.data) return null;
  return <TrendingStrip items={q.data.items} next={q.data.next} className={className} />;
}

function OpenRequestsRail() {
  const q = useQuery({
    queryKey: ["home", "open-requests"],
    queryFn: async () => {
      const { data, error } = await supabase.from("song_requests").select(REQUEST_LIST_SELECT).eq("status", "open").order("created_at", { ascending: false }).limit(3);
      if (error) throw error;
      return (data ?? []) as SongRequest[];
    },
  });
  return (
    <RailCard title="Open requests" icon={<Music2 className="h-4 w-4" aria-hidden />} link={{ to: "/requests", label: "All requests" }}>
      {q.isLoading ? (
        <RailSkeleton />
      ) : q.isError ? (
        <RailNote>Requests are not available right now.</RailNote>
      ) : (q.data ?? []).length === 0 ? (
        <RailNote>No open requests right now.</RailNote>
      ) : (
        <div className="flex flex-col">
          {q.data!.map((r) => (
            <Link key={r.id} to={`/requests/${r.id}`} className="rounded-lg px-2 py-2 transition-colors hover:bg-ink-800">
              <span className="block truncate text-sm font-medium text-fg">{r.title}</span>
              <span className="block truncate text-xs text-fg-subtle">
                {r.deadline ? `Due ${formatDate(r.deadline)}` : "No rush"} · {displayName(r.requester)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </RailCard>
  );
}

function Feed() {
  const feed = useHomeFeed();
  // A new song can move a day's entry up while someone reads on: the newer one stays.
  const seen = new Set<string>();
  const items = (feed.data?.pages.flatMap((p) => p.items) ?? []).filter((i) => !seen.has(i.key) && seen.add(i.key));

  if (feed.isLoading)
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading feed">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card p-5">
            <div className="flex items-center gap-3">
              <div className="skeleton h-10 w-10 rounded-full" />
              <div className="skeleton h-4 w-40" />
            </div>
            <div className="skeleton mt-4 h-4 w-full" />
            <div className="skeleton mt-2 h-4 w-3/4" />
          </div>
        ))}
      </div>
    );
  if (feed.isError) return <ErrorState error={feed.error} onRetry={() => feed.refetch()} />;
  if (items.length === 0)
    return (
      <EmptyState
        icon={<Rss className="h-5 w-5" aria-hidden />}
        title="Your feed is quiet"
        body="New songs, posts, likes and playlists from people you follow show up here. Follow a few musicians to fill it up."
        action={
          <ButtonLink to="/explore?tab=musicians">
            <Compass className="h-4 w-4" aria-hidden /> Find people to follow
          </ButtonLink>
        }
      />
    );
  return (
    <div>
      <ul className="space-y-4">
        {items.map((i, n) => (
          <Fragment key={i.key}>
            <li>
              <FeedCard item={i} />
            </li>
            {/* On a computer it stands at the side instead. */}
            {n === Math.min(2, items.length - 1) && <PaidSpot wrap={(card) => <li className="lg:hidden">{card}</li>} />}
          </Fragment>
        ))}
      </ul>
      <div className="mt-8 flex justify-center">
        {feed.hasNextPage ? (
          <Button variant="secondary" onClick={() => void feed.fetchNextPage()} loading={feed.isFetchingNextPage}>
            Load more
          </Button>
        ) : (
          <p className="text-sm text-fg-subtle">You are all caught up.</p>
        )}
      </div>
    </div>
  );
}

function SecondLookRow({ className }: { className?: string }) {
  const q = useChart("second_look", "", { limit: 12 });
  return <SecondLook songs={q.data?.next ?? []} className={className} />;
}

export default function Home() {
  const { user, profile } = useAuth();
  // "Back" only for someone who has been here before.
  const hello = isFreshAccount(user?.created_at, Date.now()) ? "Welcome" : "Welcome back";
  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-2">Home</p>
              <h1 className="normal-case text-2xl font-extrabold sm:text-3xl">{profile ? `${hello}, ${displayName(profile)}` : hello}</h1>
            </div>
            <span data-tour="add">
              <ButtonLink to="/songs/new" variant="secondary" size="sm">
                <Plus className="h-4 w-4" aria-hidden /> Add songs
              </ButtonLink>
            </span>
          </div>
          <ChallengeFlyer className="mt-6" />
          <TrendingNowStrip className="mt-6 lg:hidden" />
          <SecondLookRow className="mt-6" />
          <IfUsed to="/challenges">
            <HomeWinners className="mt-6" />
          </IfUsed>
          <div className="mt-6">
            <PostComposer />
          </div>
          <div className="mt-8">
            <Feed />
          </div>
        </div>
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Suggestions">
          <DaysCard />
          <MyTokensCard />
          <WhoToFollow />
          <TrendingRail className="hidden lg:block" />
          <PaidSpot className="hidden lg:block" />
          <IfUsed to="/requests">
            <OpenRequestsRail />
          </IfUsed>
        </aside>
      </div>
    </div>
  );
}
