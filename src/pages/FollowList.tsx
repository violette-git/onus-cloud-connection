import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, UserX, Users } from "lucide-react";
import { supabase } from "../lib/supabase";
import { FOLLOWEE_SELECT, FOLLOWER_SELECT } from "../lib/selects";
import type { ProfileMini } from "../lib/types";
import { displayName } from "../lib/format";
import { useTitle } from "../hooks/useDocumentTitle";
import { useProfileStats } from "../hooks/useSocial";
import { PeopleGrid, type PersonCardData } from "../components/People";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { ButtonLink, cx } from "../components/ui";

export default function FollowList({ mode }: { mode: "followers" | "following" }) {
  const { handle = "" } = useParams();
  const validHandle = /^[A-Za-z0-9_]{1,40}$/.test(handle);

  const profileQ = useQuery({
    queryKey: ["profile", handle.toLowerCase()],
    enabled: validHandle,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("handle", handle).maybeSingle();
      if (error) throw error;
      return data as (ProfileMini & { id: string }) | null;
    },
  });
  const profile = profileQ.data;
  useTitle(profile ? `${mode === "followers" ? "Followers of" : "Followed by"} ${displayName(profile)}` : null);
  const stats = useProfileStats(profile?.id);

  const listQ = useQuery({
    queryKey: ["follow-list", mode, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const req =
        mode === "followers"
          ? supabase.from("follows").select(FOLLOWER_SELECT).eq("followee_id", profile!.id).limit(500)
          : supabase.from("follows").select(FOLLOWEE_SELECT).eq("follower_id", profile!.id).limit(500);
      const { data, error } = await req;
      if (error) throw error;
      const rows = (data ?? []) as unknown as Array<{ follower?: PersonCardData | null; followee?: PersonCardData | null }>;
      return rows.map((r) => (mode === "followers" ? r.follower : r.followee)).filter((p): p is PersonCardData => Boolean(p));
    },
  });

  if (!validHandle) return <Missing handle={handle} />;
  if (profileQ.isLoading) return <PageLoading />;
  if (profileQ.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={profileQ.error} onRetry={() => profileQ.refetch()} />
      </div>
    );
  if (!profile) return <Missing handle={handle} />;

  const people = listQ.data ?? [];
  const tab = (key: "followers" | "following", label: string, count: number | undefined) => (
    <Link
      to={`/u/${profile.handle}/${key}`}
      aria-current={mode === key ? "page" : undefined}
      className={cx(
        "relative -mb-px border-b-2 px-3 pb-3 pt-1 text-sm font-medium transition-colors",
        mode === key ? "border-accent text-fg" : "border-transparent text-fg-muted hover:text-fg",
      )}
    >
      {label}
      {typeof count === "number" && <span className="ml-1.5 text-xs text-fg-subtle">{count}</span>}
    </Link>
  );

  return (
    <div className="container-onus py-12 sm:py-16">
      <Link to={`/u/${profile.handle}`} className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
        <ArrowLeft className="h-4 w-4" aria-hidden /> {displayName(profile)}
      </Link>
      <h1 className="mt-6 text-3xl font-semibold">{mode === "followers" ? "Followers" : "Following"}</h1>
      <p className="mt-1 text-fg-subtle">@{profile.handle}</p>
      <nav aria-label="Follow lists" className="mt-8 flex gap-1 border-b border-ink-600">
        {tab("followers", "Followers", stats.data?.follower_count)}
        {tab("following", "Following", stats.data?.following_count)}
      </nav>
      <div className="mt-6">
        {listQ.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-28 w-full" />
            ))}
          </div>
        ) : listQ.isError ? (
          <ErrorState error={listQ.error} onRetry={() => listQ.refetch()} />
        ) : people.length === 0 ? (
          <EmptyState
            icon={<Users className="h-5 w-5" aria-hidden />}
            title={mode === "followers" ? "No followers yet" : "Not following anyone yet"}
            body={mode === "followers" ? "People who follow this page show up here." : "Following someone puts their songs and posts in your feed."}
            action={
              <ButtonLink to="/explore?tab=musicians" variant="secondary">
                Find musicians
              </ButtonLink>
            }
          />
        ) : (
          <PeopleGrid people={people} />
        )}
      </div>
    </div>
  );
}

function Missing({ handle }: { handle: string }) {
  return (
    <div className="container-onus py-16">
      <EmptyState icon={<UserX className="h-5 w-5" aria-hidden />} title="No one goes by that handle" body={`We could not find @${handle}.`} action={<ButtonLink to="/explore?tab=musicians">Find musicians</ButtonLink>} />
    </div>
  );
}
